"""Interfaz, proveedor simulado determinista y registro (AZ-S2-BE-12)."""
import hashlib
import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.core.exceptions import ImproperlyConfigured
from django.test import override_settings

from pagos.checks import verificar_pasarela
from pagos.models import IntentoPago, Venta
from pagos.pasarelas import (
    REGISTRO_PASARELAS,
    PasarelaPago,
    PasarelaSimulada,
    ResultadoCobro,
    obtener_pasarela,
)
from pagos.services import procesar_pago

BASE_DIR = Path(__file__).resolve().parents[1]
SECRET_KEY_PRUEBA = (
    "produccion-clave-de-prueba-con-mas-de-cincuenta-caracteres-y-unica-1234567890"
)

pytestmark = pytest.mark.django_db


def _check_con(**variables):
    entorno = os.environ.copy()
    entorno.update(
        {
            "DJANGO_SETTINGS_MODULE": "arkane_zone.settings",
            "DEBUG": "False",
            "DATABASE_URL": "sqlite:///db.sqlite3",
            "ALLOWED_HOSTS": "localhost,127.0.0.1",
            "SECRET_KEY": SECRET_KEY_PRUEBA,
        }
    )
    entorno.update(variables)
    resultado = subprocess.run(
        [sys.executable, "manage.py", "check"],
        cwd=BASE_DIR,
        env=entorno,
        capture_output=True,
        text=True,
        check=False,
    )
    return resultado.stdout + resultado.stderr, resultado.returncode


def test_la_interfaz_no_se_puede_instanciar():
    with pytest.raises(TypeError):
        PasarelaPago()


def test_el_resultado_expone_los_tres_estados():
    for estado in ("aprobado", "rechazado", "pendiente"):
        cobro = ResultadoCobro(estado, "REF-1")
        assert getattr(cobro, estado) is True
        assert [cobro.aprobado, cobro.rechazado, cobro.pendiente].count(True) == 1


def test_el_proveedor_simulado_es_determinista():
    with override_settings(PAGOS_SIMULADO_SEMILLA="semilla-demo"):
        primero = PasarelaSimulada().crear_cobro(
            pedido_id=7, numero_intento=1, importe=100
        )
        segundo = PasarelaSimulada().crear_cobro(
            pedido_id=7, numero_intento=1, importe=100
        )
        digest = hashlib.sha256(b"semilla-demo|7|1").hexdigest()[:16].upper()

    assert primero == segundo
    assert primero.referencia_externa == f"SIM-{digest}"


def test_cambiar_la_semilla_cambia_el_resultado():
    with override_settings(PAGOS_SIMULADO_SEMILLA="semilla-a"):
        primero = PasarelaSimulada().crear_cobro(pedido_id=7, numero_intento=1)
    with override_settings(PAGOS_SIMULADO_SEMILLA="semilla-b"):
        segundo = PasarelaSimulada().crear_cobro(pedido_id=7, numero_intento=1)

    assert primero.referencia_externa != segundo.referencia_externa


@pytest.mark.parametrize(
    ("modo", "tasa", "estado"),
    [
        ("aprobar", 0.0, "aprobado"),
        ("rechazar", 1.0, "rechazado"),
    ],
)
def test_los_modos_fuerzan_el_resultado_incluso_con_la_tasa_contraria(
    modo, tasa, estado
):
    with override_settings(PAGOS_SIMULADO_MODO=modo, PAGOS_TASA_APROBACION=tasa):
        pasarela = PasarelaSimulada()
        resultados = [
            pasarela.crear_cobro(pedido_id=pedido, numero_intento=1)
            for pedido in range(5)
        ]

    assert {resultado.estado for resultado in resultados} == {estado}


@pytest.mark.parametrize(
    ("tasa", "estado"), [(0.0, "rechazado"), (1.0, "aprobado")]
)
def test_la_tasa_en_los_extremos_es_determinista(tasa, estado):
    with override_settings(
        PAGOS_SIMULADO_MODO="tasa", PAGOS_TASA_APROBACION=tasa
    ):
        pasarela = PasarelaSimulada()
        resultados = [
            pasarela.crear_cobro(pedido_id=pedido, numero_intento=2)
            for pedido in range(5)
        ]

    assert {resultado.estado for resultado in resultados} == {estado}


def test_modo_diferido_siempre_devuelve_pendiente():
    with override_settings(
        PAGOS_SIMULADO_DIFERIDO=True, PAGOS_SIMULADO_MODO="aprobar"
    ):
        cobro = PasarelaSimulada().crear_cobro(pedido_id=1, numero_intento=1)

    assert cobro.pendiente is True


def test_consultar_lee_el_estado_guardado(pedido_con_item):
    intento = IntentoPago.objects.create(
        pedido=pedido_con_item,
        importe=pedido_con_item.total,
        estado_id="aprobado",
        referencia="SIM-CONSULTA",
    )

    cobro = PasarelaSimulada().consultar(intento.referencia)

    assert cobro.estado == "aprobado"
    assert cobro.referencia_externa == "SIM-CONSULTA"
    assert PasarelaSimulada().consultar("NO-EXISTE").pendiente is True


@pytest.mark.parametrize(
    ("variable", "valor", "mensaje"),
    [
        ("PAGOS_SIMULADO_MODO", "invalido", "PAGOS_SIMULADO_MODO"),
        ("PAGOS_TASA_APROBACION", "1.5", "PAGOS_TASA_APROBACION"),
        ("PAGOS_SIMULADO_SEMILLA", "", "PAGOS_SIMULADO_SEMILLA"),
        ("PAGOS_PROVEEDOR", "desconocido", "pagos.E001"),
    ],
)
def test_configuracion_invalida_falla_al_arrancar(variable, valor, mensaje):
    salida, codigo = _check_con(**{variable: valor})

    assert codigo != 0
    assert mensaje in salida


def test_seleccion_de_proveedor_por_configuracion():
    with override_settings(PAGOS_PROVEEDOR="simulado"):
        assert isinstance(obtener_pasarela(), PasarelaSimulada)


def test_proveedor_desconocido_falla_con_mensaje_claro_y_check():
    with override_settings(PAGOS_PROVEEDOR="inexistente"):
        with pytest.raises(ImproperlyConfigured, match="PAGOS_PROVEEDOR"):
            obtener_pasarela()
        errores = verificar_pasarela(None)

    assert len(errores) == 1
    assert errores[0].id == "pagos.E001"


class PasarelaDePrueba(PasarelaPago):
    """Proveedor ajeno al módulo: comprueba que el servicio no cambia."""

    def __init__(self):
        self.llamadas = []

    def crear_cobro(self, *, pedido_id, numero_intento, importe=None):
        self.llamadas.append((pedido_id, numero_intento, importe))
        return ResultadoCobro("aprobado", f"EXT-{pedido_id}")

    def consultar(self, referencia):
        return ResultadoCobro("aprobado", referencia)


def test_cambiar_de_proveedor_no_requiere_tocar_el_servicio(
    monkeypatch, pedido_con_item
):
    pasarela = PasarelaDePrueba()
    monkeypatch.setitem(REGISTRO_PASARELAS, "prueba", lambda: pasarela)

    with override_settings(PAGOS_PROVEEDOR="prueba"):
        resultado = procesar_pago(pedido_con_item)

    assert resultado.exito is True
    assert pasarela.llamadas == [(pedido_con_item.pk, 1, pedido_con_item.total)]
    intento = IntentoPago.objects.get(pedido=pedido_con_item)
    assert intento.referencia == f"EXT-{pedido_con_item.pk}"
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
