from concurrent.futures import ThreadPoolExecutor
import time

import pytest
from django.db import OperationalError, close_old_connections, transaction
from django.test import RequestFactory
from rest_framework.test import APIClient

from api.audit import activar_peticion_auditoria, restaurar_peticion_auditoria
from api.models import AuditoriaAdministrativa
from catalogo.models import Categoria
from cuentas.models import AuditoriaCuenta
from inventario.models import MovimientoInventarioOfertaVideojuego
from pedidos.models import HistorialEstadoPedido


RUTA = "/api/v1/auditoria/administrativa/"


@pytest.mark.django_db
def test_consulta_solo_administrador_y_paginada(usuario_admin, usuario_cliente):
    for indice in range(3):
        AuditoriaAdministrativa.objects.create(
            actor=usuario_admin,
            accion="catalogo.categoria.creado",
            tipo_recurso="catalogo.categoria",
            recurso_id=str(indice + 1),
        )

    cliente = APIClient()
    cliente.force_authenticate(usuario_cliente)
    assert cliente.get(RUTA).status_code == 403

    cliente.force_authenticate(usuario_admin)
    respuesta = cliente.get(RUTA, {"accion": "catalogo.categoria.creado", "page_size": 2})
    assert respuesta.status_code == 200
    assert respuesta.data["success"] is True
    assert len(respuesta.data["data"]) == 2
    assert respuesta.data["pagination"]["count"] == 3
    assert respuesta.data["pagination"]["total_pages"] == 2


@pytest.mark.django_db
def test_filtros_y_validacion_de_fechas(usuario_admin):
    AuditoriaAdministrativa.objects.create(
        actor=usuario_admin,
        accion="cuentas.usuario_desactivado",
        tipo_recurso="cuentas.usuario",
        recurso_id="42",
        resultado="exito",
    )
    cliente = APIClient()
    cliente.force_authenticate(usuario_admin)
    filtrada = cliente.get(RUTA, {"actor": usuario_admin.pk, "resultado": "exito"})
    assert filtrada.status_code == 200
    assert filtrada.data["pagination"]["count"] == 1
    assert cliente.get(RUTA, {"fecha_inicio": "ayer"}).status_code == 400
    assert cliente.get(RUTA, {"resultado": "invalido"}).status_code == 400


@pytest.mark.django_db
def test_api_es_solo_lectura(usuario_admin):
    cliente = APIClient()
    cliente.force_authenticate(usuario_admin)
    assert cliente.post(RUTA, {}, format="json").status_code == 405
    assert cliente.delete(RUTA).status_code == 405


@pytest.mark.django_db
def test_evento_de_cuenta_se_relaciona_sin_reemplazar_auditoria(usuario_admin):
    especializada = AuditoriaCuenta.objects.create(
        actor=usuario_admin,
        accion="rol_creado",
        detalles={"codigo": "auditor_prueba"},
    )
    transversal = AuditoriaAdministrativa.objects.get(auditoria_cuenta_ref=str(especializada.pk))
    assert transversal.actor_id == usuario_admin.pk
    assert transversal.tipo_recurso == "cuentas.rol"
    assert transversal.recurso_id == "auditor_prueba"
    assert transversal.accion == "cuentas.rol_creado"
    assert AuditoriaCuenta.objects.filter(pk=especializada.pk).exists()


@pytest.mark.django_db
def test_historial_pedido_y_ledger_se_enlazan_a_la_bitacora(usuario_admin, pedido_con_item, oferta, tipo_entrada):
    historial = HistorialEstadoPedido.objects.create(
        pedido=pedido_con_item, estado_id="pagado", actor=usuario_admin
    )
    movimiento = MovimientoInventarioOfertaVideojuego.objects.create(
        oferta=oferta,
        tipo_movimiento=tipo_entrada,
        cantidad=1,
        saldo_anterior=oferta.stock,
        saldo_posterior=oferta.stock + 1,
        usuario_responsable=usuario_admin,
        clave_idempotencia="auditoria-issue-114-inventario",
    )
    evento_pedido = AuditoriaAdministrativa.objects.get(historial_pedido_ref=str(historial.pk))
    evento_stock = AuditoriaAdministrativa.objects.get(movimiento_inventario_ref=str(movimiento.pk))
    assert evento_pedido.recurso_id == str(pedido_con_item.pk)
    assert evento_stock.recurso_id == str(oferta.pk)


@pytest.mark.django_db
def test_escritura_catalogo_registra_actor_request_id_y_sin_datos_privados(usuario_admin):
    cliente = APIClient()
    cliente.force_authenticate(usuario_admin)
    respuesta = cliente.post(
        "/api/v1/catalogo/categorias/",
        {"nombre": "AuditorÃ­a", "descripcion": "Visible"},
        format="json",
        HTTP_X_REQUEST_ID="audit-request-123",
    )
    assert respuesta.status_code == 201
    evento = AuditoriaAdministrativa.objects.get(tipo_recurso="catalogo.categoria")
    assert evento.actor_id == usuario_admin.pk
    assert evento.request_id == "audit-request-123"
    assert evento.direccion_ip
    assert evento.metadatos == {}


@pytest.mark.django_db
def test_fallo_admin_registra_resultado_sin_payload(usuario_admin):
    cliente = APIClient()
    cliente.force_authenticate(usuario_admin)
    respuesta = cliente.post(
        "/api/v1/catalogo/categorias/",
        {"nombre": ""},
        format="json",
        HTTP_X_REQUEST_ID="audit-failed-write",
    )
    assert respuesta.status_code == 400
    evento = AuditoriaAdministrativa.objects.get(request_id="audit-failed-write")
    assert evento.resultado == AuditoriaAdministrativa.Resultado.FALLO
    assert evento.accion == "administracion.operacion_rechazada"
    assert evento.metadatos == {"status_code": 400}


@pytest.mark.django_db
def test_evento_se_revierte_con_la_operacion(usuario_admin):
    request = RequestFactory().post("/api/v1/catalogo/categorias/")
    request.user = usuario_admin
    request.META["REMOTE_ADDR"] = "127.0.0.1"
    token = activar_peticion_auditoria(request)
    try:
        with pytest.raises(RuntimeError):
            with transaction.atomic():
                Categoria.objects.create(nombre="Revertida")
                raise RuntimeError("rollback solicitado por la prueba")
    finally:
        restaurar_peticion_auditoria(token)
    assert not AuditoriaAdministrativa.objects.filter(
        tipo_recurso="catalogo.categoria", actor=usuario_admin
    ).exists()
    assert not Categoria.objects.filter(nombre="Revertida").exists()


@pytest.mark.django_db
def test_modelo_rechaza_edicion_y_borrado(usuario_admin):
    evento = AuditoriaAdministrativa.objects.create(
        actor=usuario_admin,
        accion="prueba",
        tipo_recurso="prueba.recurso",
        recurso_id="1",
    )
    evento.accion = "alterada"
    with pytest.raises(TypeError):
        evento.save()
    with pytest.raises(TypeError):
        evento.delete()
    with pytest.raises(TypeError):
        AuditoriaAdministrativa.objects.filter(pk=evento.pk).update(accion="alterada")
    with pytest.raises(TypeError):
        AuditoriaAdministrativa.objects.filter(pk=evento.pk).delete()


@pytest.mark.django_db
def test_evento_se_conserva_si_se_elimina_el_actor(usuario_admin):
    evento = AuditoriaAdministrativa.objects.create(
        actor=usuario_admin,
        accion="cuentas.usuario_actualizado",
        tipo_recurso="cuentas.usuario",
        recurso_id="99",
    )
    usuario_admin.delete()
    evento.refresh_from_db()
    assert evento.actor_id is None
    assert evento.recurso_id == "99"


@pytest.mark.django_db(transaction=True)
def test_concurrencia_admite_eventos_append_only(usuario_admin):
    def escribir(indice):
        for intento in range(8):
            close_old_connections()
            try:
                AuditoriaAdministrativa.objects.create(
                    actor_id=usuario_admin.pk,
                    accion="prueba.concurrente",
                    tipo_recurso="prueba.recurso",
                    recurso_id=str(indice),
                )
                return
            except OperationalError as exc:
                if "locked" not in str(exc).lower() or intento == 7:
                    raise
                time.sleep(0.02 * (intento + 1))
            finally:
                close_old_connections()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futuros = [pool.submit(escribir, indice) for indice in range(2)]
        for futuro in futuros:
            futuro.result()
    assert AuditoriaAdministrativa.objects.filter(accion="prueba.concurrente").count() == 2

