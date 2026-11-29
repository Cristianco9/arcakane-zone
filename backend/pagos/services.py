from dataclasses import dataclass

from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError

from api.exceptions import (
    ClaveIdempotenciaEnUso,
    ErrorDeNegocio,
    EventoConflictivo,
    IntentoNoEncontrado,
    PedidoNoPagable,
    PedidoYaPagado,
)
from api.inventario_service import StockInsuficiente, registrar_movimiento
from catalogo.models import OfertaVideojuego
from pedidos.models import Pedido
from pedidos.services import cambiar_estado_pedido, revalidar_carrito
from pedidos.transiciones import SISTEMA

from .models import IntentoPago, Venta
from .pasarelas import obtener_pasarela


@dataclass(frozen=True)
class ResultadoPago:
    """Resultado del cobro: el intento guardado es la fuente de la respuesta."""

    intento: IntentoPago
    mensaje: str
    repetido: bool = False

    @property
    def exito(self) -> bool:
        return self.intento.estado_id == "aprobado"

    @property
    def pendiente(self) -> bool:
        return self.intento.estado_id == "pendiente"


def clave_idempotencia_para(usuario_id: int, clave: str | None) -> str:
    """Prefija la clave con el usuario y valida el máximo del modelo."""
    if clave is None:
        return ""
    valor = clave.strip()
    if not valor:
        raise ValidationError({"Idempotency-Key": "La clave no puede estar vacía."})
    prefijo = f"u{usuario_id}:"
    maximo = IntentoPago._meta.get_field("clave_idempotencia").max_length
    if len(prefijo) + len(valor) > maximo:
        raise ValidationError(
            {
                "Idempotency-Key": (
                    f"La clave es demasiado larga (máximo {maximo - len(prefijo)} caracteres)."
                )
            }
        )
    return f"{prefijo}{valor}"


def mensaje_para(intento: IntentoPago) -> str:
    """Reconstruye el mensaje original sin leer estado fuera del intento."""
    if intento.estado_id == "aprobado":
        return f"¡Pago aprobado! Referencia: {intento.referencia}"
    if intento.estado_id == "pendiente":
        return f"Pago pendiente de confirmación. Referencia: {intento.referencia}"
    return f"Pago rechazado (ref: {intento.referencia}). Intenta de nuevo."


def _preparar_pedido_para_cobro(pedido_id):
    """Bloquea primero el pedido y luego las ofertas; revalida bajo bloqueo."""
    bloqueado = (
        Pedido.objects.select_for_update()
        .select_related("cliente")
        .get(pk=pedido_id)
    )

    if bloqueado.estado_id == "pagado":
        raise PedidoYaPagado()
    if bloqueado.estado_id != "pendiente":
        raise PedidoNoPagable()

    ajustes = revalidar_carrito(bloqueado, sincronizar=False)
    if ajustes:
        raise ErrorDeNegocio(
            "El carrito cambió desde la última consulta. "
            "Vuelve a GET /carrito/ para confirmar los ajustes antes de pagar.",
            extra={
                "ajustes": ajustes,
                "errores": [ajuste["mensaje"] for ajuste in ajustes],
            },
        )

    # Orden fijo de bloqueo de ofertas para no interbloquear con otros pagos.
    detalles = list(bloqueado.detalles.select_related("oferta__videojuego").all())
    ofertas_ids = sorted({detalle.oferta_id for detalle in detalles})
    ofertas = {
        oferta.pk: oferta
        for oferta in OfertaVideojuego.objects.select_for_update()
        .filter(pk__in=ofertas_ids)
        .order_by("pk")
    }
    for detalle in detalles:
        oferta = ofertas.get(detalle.oferta_id)
        if oferta is None or oferta.stock < detalle.cantidad:
            raise ErrorDeNegocio(
                f"Sin stock suficiente para '{detalle.titulo_snapshot}'."
            )
    return bloqueado, detalles, ofertas


def _descontar_stock(bloqueado, detalles, ofertas):
    """Escribe las salidas del libro mayor (única forma válida de descontar)."""
    try:
        for detalle in detalles:
            registrar_movimiento(
                oferta=ofertas[detalle.oferta_id],
                cantidad=detalle.cantidad,
                tipo_codigo="SALIDA",
                motivo_codigo="VENTA",
                usuario=bloqueado.cliente,
                detalle_pedido=detalle,
                clave_idempotencia=f"venta-detalle-{detalle.pk}",
                observacion=f"Venta del pedido #{bloqueado.pk}",
            )
    except StockInsuficiente as exc:
        raise ErrorDeNegocio(str(exc)) from exc


def finalizar_intento(
    intento: IntentoPago,
    *,
    aprobado: bool,
    preparado=None,
    estado_ya_actualizado: bool = False,
) -> None:
    """Cierra el intento: estado, stock del ledger, venta y pedido.

    La reutiliza el webhook para los cobros pendientes. ``preparado`` evita
    volver a tomar los bloqueos cuando ya vienen del mismo ``procesar_pago``.
    El cambio ``pendiente -> pagado`` pasa por el servicio único de transición,
    que escribe el historial (AZ-S2-BE-13).
    """
    if preparado is None:
        preparado = _preparar_pedido_para_cobro(intento.pedido_id)
    bloqueado, detalles, ofertas = preparado
    estado = "aprobado" if aprobado else "rechazado"

    if not estado_ya_actualizado:
        actualizados = IntentoPago.objects.filter(
            pk=intento.pk, estado_id="pendiente"
        ).update(estado_id=estado)
        if actualizados != 1:
            raise EventoConflictivo()
        intento.estado_id = estado

    if aprobado:
        _descontar_stock(bloqueado, detalles, ofertas)
        cambiar_estado_pedido(
            bloqueado.pk,
            "pagado",
            actor=None,
            observacion=f"Pago aprobado (intento #{intento.pk}).",
            origen=SISTEMA,
        )
        bloqueado.estado_id = "pagado"
        Venta.objects.create(
            pedido=bloqueado,
            intento_aprobado=intento,
            total=bloqueado.total,
        )


@transaction.atomic
def procesar_pago(pedido: Pedido, *, clave_idempotencia: str = "") -> ResultadoPago:
    """Pide el cobro a la pasarela y finaliza el intento si no es diferido."""
    # 1) La fila del pedido se bloquea primero y es la única fuente de verdad.
    bloqueado = (
        Pedido.objects.select_for_update()
        .select_related("cliente")
        .get(pk=pedido.pk)
    )

    # 2) Con clave, una repetición se resuelve antes de cualquier reproceso.
    if clave_idempotencia:
        repetido = (
            IntentoPago.objects.select_related("pedido", "pedido__cliente")
            .filter(clave_idempotencia=clave_idempotencia)
            .first()
        )
        if repetido is not None:
            if repetido.pedido_id != bloqueado.pk:
                raise ClaveIdempotenciaEnUso()
            return ResultadoPago(repetido, mensaje_para(repetido), repetido=True)

    preparado = _preparar_pedido_para_cobro(bloqueado.pk)
    bloqueado, detalles, ofertas = preparado
    numero_intento = IntentoPago.objects.filter(pedido_id=bloqueado.pk).count() + 1

    # 3) La pasarela decide; este servicio no sabe cómo se calcula el resultado.
    cobro = obtener_pasarela().crear_cobro(
        pedido_id=bloqueado.pk,
        numero_intento=numero_intento,
        importe=bloqueado.total,
    )
    if cobro.estado not in ("aprobado", "rechazado", "pendiente"):
        raise ErrorDeNegocio("La pasarela devolvió un estado de cobro desconocido.")
    estado = "pendiente" if cobro.pendiente else cobro.estado

    try:
        # Punto de salvaguarda: si la única condicional o la 1:1 de Venta
        # colisionan, se lee la fila ganadora sin romper la transacción exterior.
        with transaction.atomic():
            intento = IntentoPago.objects.create(
                pedido=bloqueado,
                importe=bloqueado.total,
                estado_id=estado,
                referencia=cobro.referencia_externa,
                clave_idempotencia=clave_idempotencia,
            )
            if not cobro.pendiente:
                finalizar_intento(
                    intento,
                    aprobado=cobro.aprobado,
                    preparado=preparado,
                    estado_ya_actualizado=True,
                )
    except IntegrityError as exc:
        if not clave_idempotencia:
            raise
        ganador = (
            IntentoPago.objects.select_related("pedido", "pedido__cliente")
            .filter(clave_idempotencia=clave_idempotencia)
            .first()
        )
        if ganador is None:
            raise
        if ganador.pedido_id != bloqueado.pk:
            raise ClaveIdempotenciaEnUso() from exc
        return ResultadoPago(ganador, mensaje_para(ganador), repetido=True)

    return ResultadoPago(intento, mensaje_para(intento))


@transaction.atomic
def procesar_evento_pago(*, tipo: str, referencia: str) -> bool:
    """Aplica un evento del webhook; devuelve True si ya estaba procesado.

    Solo un intento ``pendiente`` cambia de estado. El bloqueo del pedido se
    toma antes de releer el intento para que dos webhooks iguales no dupliquen
    venta, movimiento ni descuento de stock.
    """
    destino = "aprobado" if tipo == "pago.aprobado" else "rechazado"
    actual = IntentoPago.objects.filter(referencia=referencia).first()
    if actual is None:
        raise IntentoNoEncontrado()
    if actual.estado_id == destino:
        return True
    if actual.estado_id != "pendiente":
        raise EventoConflictivo()

    preparado = _preparar_pedido_para_cobro(actual.pedido_id)
    intento = IntentoPago.objects.select_for_update().get(pk=actual.pk)
    if intento.estado_id == destino:
        return True
    if intento.estado_id != "pendiente":
        raise EventoConflictivo()

    finalizar_intento(
        intento, aprobado=(destino == "aprobado"), preparado=preparado
    )
    return False


def procesar_pago_simulado(pedido: Pedido) -> tuple[bool, str]:
    """Firma histórica usada por el checkout HTML y las pruebas existentes."""
    try:
        resultado = procesar_pago(pedido)
    except ErrorDeNegocio as exc:
        return False, str(exc.detail)
    return resultado.exito, resultado.mensaje
