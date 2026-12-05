"""Motor de merchandising dinámico y promociones inteligentes (AZ-S3-BE-01).

El módulo es la única fuente de verdad del algoritmo comercial: las vistas
HTTP solo lo invocan y serializan su resultado. Trabaja con datos reales de
``Venta``/``DetallePedido`` y con el stock vigente de ``OfertaVideojuego``.

Flujo
-----
1. Se agregan unidades e ingresos vendidos en un periodo configurable, por
   oferta y por videojuego.
2. Se puntúan los títulos con una combinación ponderada de unidades, ingresos,
   disponibilidad y rendimiento (ventas / (ventas + stock)).
3. Los mejores títulos se ofrecen como ``destacados``; los de menor puntuación
   como ``ofertas``. Ambos grupos se muestrean de forma ponderada dentro de un
   pool acotado para rotar sin perder relevancia.
4. Las ofertas reciben un descuento calculado desde el precio base, respetando
   el porcentaje máximo y el precio mínimo. El precio de la oferta jamás se
   modifica: la promoción es una decisión calculada y auditada.
5. Cada selección queda registrada en ``DecisionMerchandising`` cuando la
   configuración lo permite.

Los pesos, el periodo, los límites de descuento y los tamaños de selección se
leen de ``settings.MERCHANDISING_*`` y se documentan en ``docs/api/API.md``.
"""
from __future__ import annotations

import random
import zlib
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Iterable, Sequence

from django.conf import settings
from django.core.cache import cache
from django.db.models import F, Sum
from django.utils import timezone

from catalogo.models import (
    DecisionMerchandising,
    OfertaVideojuego,
    TipoDecisionMerchandising,
    Videojuego,
)
from pagos.models import Venta

PESOS_POR_DEFECTO = {
    "unidades": 0.35,
    "ingresos": 0.30,
    "disponibilidad": 0.15,
    "rendimiento": 0.20,
}

_CLAVE_ROTACION = "merchandising:rotacion"
_CENTAVO = Decimal("0.01")
_CIEN = Decimal("100")


# ── Configuración ────────────────────────────────────────────────────────────


def _decimal(valor, defecto) -> Decimal:
    try:
        return Decimal(str(valor))
    except (InvalidOperation, TypeError, ValueError):
        return Decimal(str(defecto))


def _entero(valor, defecto: int) -> int:
    try:
        return int(valor)
    except (TypeError, ValueError):
        return defecto


@dataclass(frozen=True)
class ConfiguracionMerchandising:
    """Parámetros efectivos del motor, normalizados y acotados."""

    periodo_dias: int
    periodo_dias_max: int
    pesos: dict[str, float]
    max_destacados: int
    max_ofertas: int
    tope_seleccion: int
    factor_pool: int
    descuento_base: Decimal
    descuento_maximo: Decimal
    precio_minimo: Decimal
    precio_minimo_porcentaje: Decimal
    rotacion_segundos: int
    registrar_decisiones: bool

    @classmethod
    def desde_settings(cls) -> "ConfiguracionMerchandising":
        crudos = getattr(settings, "MERCHANDISING_PESOS", PESOS_POR_DEFECTO)
        if not isinstance(crudos, dict):
            crudos = PESOS_POR_DEFECTO

        pesos: dict[str, float] = {}
        for clave, defecto in PESOS_POR_DEFECTO.items():
            try:
                valor = float(crudos.get(clave, defecto))
            except (TypeError, ValueError):
                valor = defecto
            pesos[clave] = max(0.0, valor)
        total = sum(pesos.values())
        if total <= 0:
            pesos = {clave: 1.0 / len(PESOS_POR_DEFECTO) for clave in PESOS_POR_DEFECTO}
        else:
            pesos = {clave: valor / total for clave, valor in pesos.items()}

        periodo_dias = max(1, _entero(getattr(settings, "MERCHANDISING_PERIODO_DIAS", 30), 30))
        periodo_dias_max = max(
            periodo_dias,
            _entero(getattr(settings, "MERCHANDISING_PERIODO_DIAS_MAX", 365), 365),
        )
        max_destacados = max(
            0, _entero(getattr(settings, "MERCHANDISING_MAX_DESTACADOS", 8), 8)
        )
        max_ofertas = max(
            0, _entero(getattr(settings, "MERCHANDISING_MAX_OFERTAS", 8), 8)
        )
        tope_seleccion = max(
            1,
            _entero(
                getattr(settings, "MERCHANDISING_TOPE_SELECCION", 50), 50
            ),
        )
        factor_pool = max(
            1, _entero(getattr(settings, "MERCHANDISING_FACTOR_POOL", 3), 3)
        )

        descuento_maximo = min(
            max(Decimal("0"), _decimal(getattr(settings, "MERCHANDISING_DESCUENTO_MAXIMO", 40), 40)),
            _CIEN,
        )
        descuento_base = min(
            max(Decimal("0"), _decimal(getattr(settings, "MERCHANDISING_DESCUENTO_BASE", 10), 10)),
            descuento_maximo,
        )
        precio_minimo = max(
            Decimal("0"),
            _decimal(getattr(settings, "MERCHANDISING_PRECIO_MINIMO", 10000), 10000),
        )
        precio_minimo_porcentaje = min(
            max(
                Decimal("0"),
                _decimal(
                    getattr(settings, "MERCHANDISING_PRECIO_MINIMO_PORCENTAJE", 0.5),
                    0.5,
                ),
            ),
            Decimal("1"),
        )
        rotacion_segundos = max(
            1,
            _entero(getattr(settings, "MERCHANDISING_ROTACION_SEGUNDOS", 300), 300),
        )
        registrar_decisiones = bool(
            getattr(settings, "MERCHANDISING_REGISTRAR_DECISIONES", True)
        )

        return cls(
            periodo_dias=periodo_dias,
            periodo_dias_max=periodo_dias_max,
            pesos=pesos,
            max_destacados=max_destacados,
            max_ofertas=max_ofertas,
            tope_seleccion=tope_seleccion,
            factor_pool=factor_pool,
            descuento_base=descuento_base,
            descuento_maximo=descuento_maximo,
            precio_minimo=precio_minimo,
            precio_minimo_porcentaje=precio_minimo_porcentaje,
            rotacion_segundos=rotacion_segundos,
            registrar_decisiones=registrar_decisiones,
        )


# ── Modelo de resultado ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class Componentes:
    """Componentes normalizados de la puntuación comercial (0.0 a 1.0)."""

    unidades: float
    ingresos: float
    disponibilidad: float
    rendimiento: float

    def como_dict(self) -> dict[str, float]:
        return {
            "unidades": round(self.unidades, 4),
            "ingresos": round(self.ingresos, 4),
            "disponibilidad": round(self.disponibilidad, 4),
            "rendimiento": round(self.rendimiento, 4),
        }


@dataclass(frozen=True)
class MetricasOferta:
    oferta: OfertaVideojuego
    unidades_vendidas: int
    ingresos: Decimal
    stock: int
    componentes: Componentes
    puntuacion: float


@dataclass(frozen=True)
class MetricasVideojuego:
    videojuego: Videojuego
    unidades_vendidas: int
    ingresos: Decimal
    stock_total: int
    componentes: Componentes
    puntuacion: float
    ofertas: tuple[MetricasOferta, ...]

    @property
    def oferta_representativa(self) -> MetricasOferta:
        """Oferta que se muestra/promociona para el título.

        Se prefiere la de mayor puntuación propia; los desempates son
        deterministas (stock, precio y pk) para que la respuesta no cambie de
        forma arbitraria entre ejecuciones.
        """
        return max(
            self.ofertas,
            key=lambda metrica: (
                metrica.puntuacion,
                metrica.stock,
                -float(metrica.oferta.precio_vigente),
                -metrica.oferta.pk,
            ),
        )


@dataclass(frozen=True)
class Promocion:
    precio_base: Decimal
    descuento_porcentaje: Decimal
    precio_promocional: Decimal

    def como_dict(self) -> dict[str, str]:
        return {
            "precio_base": _dinero(self.precio_base),
            "descuento_porcentaje": f"{self.descuento_porcentaje:.2f}",
            "precio_promocional": _dinero(self.precio_promocional),
        }


@dataclass(frozen=True)
class ItemMerchandising:
    tipo: str
    metricas: MetricasVideojuego
    promocion: Promocion | None
    motivo: str

    @property
    def oferta(self) -> OfertaVideojuego:
        return self.metricas.oferta_representativa.oferta

    def como_dict(self) -> dict:
        videojuego = self.metricas.videojuego
        oferta = self.oferta
        return {
            "tipo": self.tipo,
            "videojuego": {
                "id": videojuego.pk,
                "titulo": videojuego.titulo,
                "imagen_url": videojuego.imagen_url,
                "portada": videojuego.portada.url if videojuego.portada else None,
            },
            "oferta": {
                "id": oferta.pk,
                "plataforma": oferta.plataforma_id,
                "plataforma_nombre": oferta.plataforma.nombre,
                "sku": oferta.sku,
                "precio_base": _dinero(oferta.precio_vigente),
                "stock": oferta.stock,
            },
            "puntuacion": round(self.metricas.puntuacion, 4),
            "componentes": self.metricas.componentes.como_dict(),
            "metricas": {
                "unidades_vendidas": self.metricas.unidades_vendidas,
                "ingresos": _dinero(self.metricas.ingresos),
                "stock_total": self.metricas.stock_total,
                "ofertas_disponibles": len(self.metricas.ofertas),
                "ofertas": [
                    {
                        "id": metrica.oferta.pk,
                        "plataforma": metrica.oferta.plataforma_id,
                        "plataforma_nombre": metrica.oferta.plataforma.nombre,
                        "unidades_vendidas": metrica.unidades_vendidas,
                        "ingresos": _dinero(metrica.ingresos),
                        "stock": metrica.stock,
                    }
                    for metrica in self.metricas.ofertas
                ],
            },
            "promocion": self.promocion.como_dict() if self.promocion else None,
            "motivo": self.motivo,
        }


@dataclass(frozen=True)
class SeleccionMerchandising:
    destacados: tuple[ItemMerchandising, ...]
    ofertas: tuple[ItemMerchandising, ...]
    periodo_dias: int
    desde: date
    hasta: date
    pesos: dict[str, float]
    semilla: int
    rotacion_segundos: int
    total_candidatos: int

    def como_dict(self) -> dict:
        return {
            "periodo": {
                "dias": self.periodo_dias,
                "desde": self.desde.isoformat(),
                "hasta": self.hasta.isoformat(),
            },
            "pesos": {clave: round(valor, 4) for clave, valor in self.pesos.items()},
            "rotacion": {
                "semilla": self.semilla,
                "ventana_segundos": self.rotacion_segundos,
            },
            "total_candidatos": self.total_candidatos,
            "destacados": [item.como_dict() for item in self.destacados],
            "ofertas": [item.como_dict() for item in self.ofertas],
        }


# ── Helpers ──────────────────────────────────────────────────────────────────


def _dinero(valor: Decimal) -> str:
    return f"{valor:.2f}"


def _normalizar(valor, maximo) -> float:
    if maximo is None or maximo <= 0:
        return 0.0
    return float(valor) / float(maximo)


def _puntuar(componentes: Componentes, pesos: dict[str, float]) -> float:
    return (
        pesos["unidades"] * componentes.unidades
        + pesos["ingresos"] * componentes.ingresos
        + pesos["disponibilidad"] * componentes.disponibilidad
        + pesos["rendimiento"] * componentes.rendimiento
    )


def _acotar(valor: int, minimo: int, maximo: int) -> int:
    return min(max(valor, minimo), maximo)


def _semilla_desde_rotacion(rotacion) -> int:
    texto = str(rotacion).strip()
    if texto.lstrip("-").isdigit():
        return int(texto)
    return zlib.crc32(texto.encode("utf-8"))


def _resolver_semilla(
    rotacion, ahora: datetime, config: ConfiguracionMerchandising
) -> int:
    """Semilla reproducible por solicitud.

    Con ``rotacion`` explícita el cliente puede repetir una selección. Sin ella
    se usa un contador atómico de caché para que consultas consecutivas roten.
    Si la caché no está disponible se cae a una ventana temporal.
    """
    if rotacion is not None and str(rotacion).strip() != "":
        return _semilla_desde_rotacion(rotacion)

    try:
        if cache.add(_CLAVE_ROTACION, 1, timeout=None):
            return 1
        return int(cache.incr(_CLAVE_ROTACION))
    except Exception:
        return int(ahora.timestamp()) // config.rotacion_segundos


def _ventas_por_oferta(desde: datetime, hasta: datetime) -> dict[int, tuple[int, Decimal]]:
    """Unidades e ingresos vendidos por oferta en el periodo.

    Solo cuentan ventas consolidadas (``Venta``) no canceladas. Un pedido
    pendiente o un carrito no contaminan el análisis comercial.
    """
    filas = (
        Venta.objects.filter(registrada_en__gte=desde, registrada_en__lte=hasta)
        .exclude(pedido__estado_id="cancelado")
        .values("pedido__detalles__oferta_id")
        .annotate(
            unidades=Sum("pedido__detalles__cantidad"),
            ingresos=Sum(
                F("pedido__detalles__precio_unitario")
                * F("pedido__detalles__cantidad")
            ),
        )
    )
    resultado: dict[int, tuple[int, Decimal]] = {}
    for fila in filas:
        oferta_id = fila["pedido__detalles__oferta_id"]
        if oferta_id is None:
            continue
        resultado[oferta_id] = (
            int(fila["unidades"] or 0),
            fila["ingresos"] or Decimal("0"),
        )
    return resultado


def _ofertas_vendibles() -> list[OfertaVideojuego]:
    return list(
        OfertaVideojuego.objects.select_related("videojuego", "plataforma")
        .filter(
            estado_publicacion_id="publicado",
            stock__gt=0,
            videojuego__activo=True,
        )
        .order_by("pk")
    )


def _metricas_ofertas(
    ofertas: Iterable[OfertaVideojuego],
    ventas: dict[int, tuple[int, Decimal]],
    pesos: dict[str, float],
) -> list[MetricasOferta]:
    crudas = []
    for oferta in ofertas:
        unidades, ingresos = ventas.get(oferta.pk, (0, Decimal("0")))
        stock = int(oferta.stock)
        rendimiento = unidades / (unidades + stock) if unidades + stock > 0 else 0.0
        crudas.append(
            {
                "oferta": oferta,
                "unidades": unidades,
                "ingresos": ingresos,
                "stock": stock,
                "rendimiento": rendimiento,
            }
        )

    if not crudas:
        return []

    max_unidades = max(item["unidades"] for item in crudas)
    max_ingresos = max(item["ingresos"] for item in crudas)
    max_stock = max(item["stock"] for item in crudas)
    max_rendimiento = max(item["rendimiento"] for item in crudas)

    resultado = []
    for item in crudas:
        componentes = Componentes(
            unidades=_normalizar(item["unidades"], max_unidades),
            ingresos=_normalizar(item["ingresos"], max_ingresos),
            disponibilidad=_normalizar(item["stock"], max_stock),
            rendimiento=_normalizar(item["rendimiento"], max_rendimiento),
        )
        resultado.append(
            MetricasOferta(
                oferta=item["oferta"],
                unidades_vendidas=item["unidades"],
                ingresos=item["ingresos"],
                stock=item["stock"],
                componentes=componentes,
                puntuacion=_puntuar(componentes, pesos),
            )
        )
    return resultado


def _metricas_videojuegos(
    metricas_ofertas: Sequence[MetricasOferta],
    pesos: dict[str, float],
) -> list[MetricasVideojuego]:
    grupos: dict[int, list[MetricasOferta]] = defaultdict(list)
    for metrica in metricas_ofertas:
        grupos[metrica.oferta.videojuego_id].append(metrica)

    crudas = []
    for ofertas_titulo in grupos.values():
        videojuego = ofertas_titulo[0].oferta.videojuego
        unidades = sum(metrica.unidades_vendidas for metrica in ofertas_titulo)
        ingresos = sum(
            (metrica.ingresos for metrica in ofertas_titulo), Decimal("0")
        )
        stock = sum(metrica.stock for metrica in ofertas_titulo)
        rendimiento = unidades / (unidades + stock) if unidades + stock > 0 else 0.0
        crudas.append(
            {
                "videojuego": videojuego,
                "unidades": unidades,
                "ingresos": ingresos,
                "stock": stock,
                "rendimiento": rendimiento,
                "ofertas": tuple(
                    sorted(ofertas_titulo, key=lambda metrica: metrica.oferta.pk)
                ),
            }
        )

    if not crudas:
        return []

    max_unidades = max(item["unidades"] for item in crudas)
    max_ingresos = max(item["ingresos"] for item in crudas)
    max_stock = max(item["stock"] for item in crudas)
    max_rendimiento = max(item["rendimiento"] for item in crudas)

    resultado = []
    for item in crudas:
        componentes = Componentes(
            unidades=_normalizar(item["unidades"], max_unidades),
            ingresos=_normalizar(item["ingresos"], max_ingresos),
            disponibilidad=_normalizar(item["stock"], max_stock),
            rendimiento=_normalizar(item["rendimiento"], max_rendimiento),
        )
        resultado.append(
            MetricasVideojuego(
                videojuego=item["videojuego"],
                unidades_vendidas=item["unidades"],
                ingresos=item["ingresos"],
                stock_total=item["stock"],
                componentes=componentes,
                puntuacion=_puntuar(componentes, pesos),
                ofertas=item["ofertas"],
            )
        )
    return resultado


def _orden_destacado(metrica: MetricasVideojuego):
    return (
        -metrica.puntuacion,
        -metrica.unidades_vendidas,
        -float(metrica.ingresos),
        metrica.videojuego.titulo.lower(),
        metrica.videojuego.pk,
    )


def _orden_oferta(metrica: MetricasVideojuego):
    return (
        metrica.puntuacion,
        metrica.unidades_vendidas,
        float(metrica.ingresos),
        metrica.videojuego.titulo.lower(),
        metrica.videojuego.pk,
    )


def _muestreo_ponderado(
    items: Sequence[MetricasVideojuego],
    pesos: Sequence[float],
    cantidad: int,
    rng: random.Random,
) -> list[MetricasVideojuego]:
    """Selección aleatoria ponderada sin reemplazo (Fisher-Yates ponderado)."""
    disponibles = list(items)
    pesos_disponibles = list(pesos)
    elegidos: list[MetricasVideojuego] = []
    cantidad = min(cantidad, len(disponibles))

    for _ in range(cantidad):
        total = sum(pesos_disponibles)
        if total <= 0:
            indice = rng.randrange(len(disponibles))
        else:
            objetivo = rng.random() * total
            acumulado = 0.0
            indice = len(disponibles) - 1
            for posicion, peso in enumerate(pesos_disponibles):
                acumulado += peso
                if objetivo <= acumulado:
                    indice = posicion
                    break
        elegidos.append(disponibles.pop(indice))
        pesos_disponibles.pop(indice)

    return elegidos


def _seleccionar(
    candidatos: Sequence[MetricasVideojuego],
    limite: int,
    semilla: int,
    config: ConfiguracionMerchandising,
    modo: str,
) -> list[MetricasVideojuego]:
    if limite <= 0 or not candidatos:
        return []

    orden = _orden_destacado if modo == "destacado" else _orden_oferta
    ordenados = sorted(candidatos, key=orden)
    tamano_pool = min(len(ordenados), max(limite * config.factor_pool, limite))
    pool = ordenados[:tamano_pool]

    if modo == "destacado":
        pesos = [max(0.0, metrica.puntuacion) ** 2 + 0.0001 for metrica in pool]
        rng = random.Random(semilla)
    else:
        pesos = [
            max(0.0, 1.0 - metrica.puntuacion) ** 2 + 0.0001
            for metrica in pool
        ]
        rng = random.Random(semilla + 1)

    elegidos = _muestreo_ponderado(pool, pesos, limite, rng)
    return sorted(elegidos, key=orden)


def _calcular_promocion(
    oferta: OfertaVideojuego,
    puntuacion: float,
    config: ConfiguracionMerchandising,
) -> Promocion | None:
    """Calcula una promoción desde el precio base, nunca acumulativa."""
    precio_base = oferta.precio_vigente
    if precio_base <= 0:
        return None

    precio_minimo = max(
        config.precio_minimo,
        (precio_base * config.precio_minimo_porcentaje).quantize(
            _CENTAVO, rounding=ROUND_HALF_UP
        ),
    )
    if precio_minimo >= precio_base:
        return None

    descuento = config.descuento_base + (
        config.descuento_maximo - config.descuento_base
    ) * Decimal(str(1.0 - puntuacion))
    descuento = min(descuento, config.descuento_maximo)
    descuento_por_precio = (
        (Decimal("1") - (precio_minimo / precio_base)) * _CIEN
    )
    descuento = min(descuento, descuento_por_precio).quantize(
        _CENTAVO, rounding=ROUND_HALF_UP
    )
    if descuento <= 0:
        return None

    precio_promocional = (
        precio_base * (_CIEN - descuento) / _CIEN
    ).quantize(_CENTAVO, rounding=ROUND_HALF_UP)
    if precio_promocional < precio_minimo:
        precio_promocional = precio_minimo
        descuento = (
            (precio_base - precio_promocional) / precio_base * _CIEN
        ).quantize(_CENTAVO, rounding=ROUND_HALF_UP)

    return Promocion(
        precio_base=precio_base,
        descuento_porcentaje=descuento,
        precio_promocional=precio_promocional,
    )


def _crear_item(
    metricas: MetricasVideojuego,
    config: ConfiguracionMerchandising,
    tipo: str,
) -> ItemMerchandising:
    promocion = None
    if tipo == TipoDecisionMerchandising.OFERTA:
        promocion = _calcular_promocion(
            metricas.oferta_representativa.oferta,
            metricas.puntuacion,
            config,
        )
    motivo = (
        "Mayor rendimiento comercial en el periodo analizado"
        if tipo == TipoDecisionMerchandising.DESTACADO
        else "Bajo rendimiento comercial en el periodo analizado"
    )
    return ItemMerchandising(
        tipo=tipo,
        metricas=metricas,
        promocion=promocion,
        motivo=motivo,
    )


def _registrar_decisiones(seleccion: SeleccionMerchandising) -> None:
    registros = []
    grupos = (
        (TipoDecisionMerchandising.DESTACADO, seleccion.destacados),
        (TipoDecisionMerchandising.OFERTA, seleccion.ofertas),
    )
    for tipo, items in grupos:
        for item in items:
            oferta = item.oferta
            promocion = item.promocion
            registros.append(
                DecisionMerchandising(
                    tipo=tipo,
                    videojuego=item.metricas.videojuego,
                    oferta=oferta,
                    puntuacion=Decimal(
                        str(round(item.metricas.puntuacion, 4))
                    ),
                    componentes=item.metricas.componentes.como_dict(),
                    unidades_vendidas=item.metricas.unidades_vendidas,
                    ingresos=item.metricas.ingresos,
                    stock_total=item.metricas.stock_total,
                    precio_base=oferta.precio_vigente,
                    descuento_porcentaje=(
                        promocion.descuento_porcentaje
                        if promocion
                        else Decimal("0")
                    ),
                    precio_promocional=(
                        promocion.precio_promocional if promocion else None
                    ),
                    periodo_dias=seleccion.periodo_dias,
                    periodo_desde=seleccion.desde,
                    periodo_hasta=seleccion.hasta,
                    pesos=seleccion.pesos,
                    semilla=seleccion.semilla,
                    motivo=item.motivo,
                )
            )
    if registros:
        DecisionMerchandising.objects.bulk_create(registros)


# ── API pública del motor ────────────────────────────────────────────────────


def seleccionar_merchandising(
    *,
    periodo_dias: int | None = None,
    limite_destacados: int | None = None,
    limite_ofertas: int | None = None,
    rotacion=None,
    registrar_decisiones: bool | None = None,
    ahora: datetime | None = None,
) -> SeleccionMerchandising:
    """Calcula destacados y ofertas con rotación ponderada.

    ``rotacion`` permite reproducir una selección (entero o texto). Si se
    omite, el contador de caché hace que cada consulta rote sin perder el
    ranking comercial. ``limite_*`` y ``periodo_dias`` se acotan a la
    configuración vigente para que la API no pueda saltarse los topes.
    """
    config = ConfiguracionMerchandising.desde_settings()
    ahora = ahora or timezone.now()

    dias = _acotar(
        _entero(periodo_dias if periodo_dias is not None else config.periodo_dias, config.periodo_dias),
        1,
        config.periodo_dias_max,
    )
    max_destacados = _acotar(
        _entero(
            limite_destacados
            if limite_destacados is not None
            else config.max_destacados,
            config.max_destacados,
        ),
        0,
        config.tope_seleccion,
    )
    max_ofertas = _acotar(
        _entero(
            limite_ofertas
            if limite_ofertas is not None
            else config.max_ofertas,
            config.max_ofertas,
        ),
        0,
        config.tope_seleccion,
    )

    desde_dt = ahora - timedelta(days=dias)
    ventas = _ventas_por_oferta(desde_dt, ahora)
    ofertas = _ofertas_vendibles()
    metricas_ofertas = _metricas_ofertas(ofertas, ventas, config.pesos)
    metricas_titulos = _metricas_videojuegos(metricas_ofertas, config.pesos)
    semilla = _resolver_semilla(rotacion, ahora, config)

    seleccion_destacados = _seleccionar(
        metricas_titulos, max_destacados, semilla, config, "destacado"
    )
    ids_destacados = {metrica.videojuego.pk for metrica in seleccion_destacados}
    restantes = [
        metrica
        for metrica in metricas_titulos
        if metrica.videojuego.pk not in ids_destacados
    ]
    seleccion_ofertas = _seleccionar(
        restantes, max_ofertas, semilla, config, "oferta"
    )

    seleccion = SeleccionMerchandising(
        destacados=tuple(
            _crear_item(metrica, config, TipoDecisionMerchandising.DESTACADO)
            for metrica in seleccion_destacados
        ),
        ofertas=tuple(
            _crear_item(metrica, config, TipoDecisionMerchandising.OFERTA)
            for metrica in seleccion_ofertas
        ),
        periodo_dias=dias,
        desde=timezone.localdate(desde_dt),
        hasta=timezone.localdate(ahora),
        pesos=config.pesos,
        semilla=semilla,
        rotacion_segundos=config.rotacion_segundos,
        total_candidatos=len(metricas_titulos),
    )

    if registrar_decisiones is None:
        registrar_decisiones = config.registrar_decisiones
    if registrar_decisiones:
        _registrar_decisiones(seleccion)

    return seleccion
