from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction

from api.exceptions import TransicionNoPermitida
from catalogo.models import OfertaVideojuego

from .models import DetallePedido, HistorialEstadoPedido, Pedido
from .transiciones import (
    MANUAL,
    codigos_permitidos_desde,
    matriz_como_datos,
    transicion_para,
)


@transaction.atomic
def get_or_create_carrito(usuario) -> Pedido:
    carts = Pedido.objects.select_for_update()
    existing = carts.filter(cliente=usuario, estado_id="pendiente").first()
    if existing is not None:
        return existing
    # Serialize first-cart creation even when there is no order row to lock.
    get_user_model().objects.select_for_update().only("pk").get(pk=usuario.pk)
    pedido, creado = carts.get_or_create(
        cliente=usuario, estado_id="pendiente"
    )
    if creado:
        # La fila inicial es parte del contrato del historial (AZ-S2-BE-13).
        HistorialEstadoPedido.objects.create(
            pedido=pedido,
            estado_id="pendiente",
            actor=None,
            observacion="Estado inicial del pedido.",
        )
    return pedido


def limite_cantidad_por_linea() -> int:
    """Tope configurable de unidades por línea del carrito."""
    return max(1, settings.CARRITO_MAX_CANTIDAD_POR_LINEA)


def motivo_indisponibilidad(detalle: DetallePedido) -> str | None:
    """Devuelve ``sin_stock``, ``titulo_inactivo``, ``oferta_retirada`` o ``None``."""
    oferta = detalle.oferta
    if not oferta.videojuego.activo:
        return "titulo_inactivo"
    if not oferta.esta_publicada:
        return "oferta_retirada"
    if oferta.stock < detalle.cantidad:
        return "sin_stock"
    return None


def _datos_linea(detalle: DetallePedido) -> dict:
    return {
        "detalle_id": detalle.pk,
        "titulo": detalle.titulo_snapshot,
        "plataforma": detalle.plataforma_snapshot,
        "cantidad": detalle.cantidad,
    }


@transaction.atomic
def revalidar_carrito(pedido: Pedido, sincronizar: bool = True) -> list[dict]:
    """Revisa cada línea del carrito frente al catálogo vigente.

    Con ``sincronizar=True`` (uso de ``GET /carrito/``) actualiza el precio
    congelado de las líneas pendientes para que el cliente vea el total real.
    Con ``sincronizar=False`` (checkout/pago) solo informa: cualquier cambio
    pendiente de confirmación debe bloquear la operación.
    """
    ajustes = []
    a_actualizar = []
    detalles = pedido.detalles.select_related(
        "oferta__videojuego", "oferta__plataforma"
    ).all()

    for detalle in detalles:
        oferta = detalle.oferta
        motivo = motivo_indisponibilidad(detalle)

        if motivo == "sin_stock":
            ajustes.append(
                {
                    "codigo": "sin_stock",
                    **_datos_linea(detalle),
                    "stock": oferta.stock,
                    "mensaje": (
                        f'"{detalle.titulo_snapshot}": stock insuficiente '
                        f"(tienes {detalle.cantidad} en el carrito, quedan {oferta.stock})."
                    ),
                }
            )
        elif motivo is not None:
            etiqueta = (
                "el título está dado de baja"
                if motivo == "titulo_inactivo"
                else "la oferta ya no está publicada"
            )
            ajustes.append(
                {
                    "codigo": "no_disponible",
                    **_datos_linea(detalle),
                    "motivo": motivo,
                    "mensaje": (
                        f'"{detalle.titulo_snapshot}" ya no está disponible: '
                        f"{etiqueta}."
                    ),
                }
            )

        if detalle.precio_unitario != oferta.precio_vigente:
            anterior = str(detalle.precio_unitario)
            nuevo = str(oferta.precio_vigente)
            ajustes.append(
                {
                    "codigo": "precio_cambiado",
                    **_datos_linea(detalle),
                    "precio_anterior": anterior,
                    "precio_nuevo": nuevo,
                    "mensaje": (
                        f'"{detalle.titulo_snapshot}": el precio cambió '
                        f"de {anterior} a {nuevo}."
                    ),
                }
            )
            if sincronizar and pedido.estado_id == "pendiente":
                detalle.precio_unitario = oferta.precio_vigente
                a_actualizar.append(detalle)

    if a_actualizar:
        DetallePedido.objects.bulk_update(a_actualizar, ["precio_unitario"])
    return ajustes


def lock_order_inventory(order):
    """Lock offers in primary-key order before reading checkout prices and stock."""
    offer_ids = order.detalles.values_list("oferta_id", flat=True)
    return {
        offer.pk: offer
        for offer in OfertaVideojuego.objects.select_for_update()
        .filter(pk__in=offer_ids).order_by("pk")
    }


def validar_para_checkout(pedido: Pedido) -> list[str]:
    """Errores legibles para el checkout HTML; vacía = todo OK."""
    if not pedido.detalles.exists():
        return ["El carrito está vacío."]
    return [
        ajuste["mensaje"]
        for ajuste in revalidar_carrito(pedido, sincronizar=False)
    ]


@transaction.atomic
def confirmar_pedido(usuario, pedido_id: int | None = None, *, clave_idempotencia: str = "") -> Pedido:
    """Confirma el carrito del usuario como pedido (sin pasarela externa).

    Valida propiedad, contenido, disponibilidad y stock; descuenta inventario,
    registra la venta y transiciona a ``confirmado`` de forma atómica. Las
    solicitudes repetidas no generan pedidos duplicados: solo el carrito pendiente
    vigente puede confirmarse.
    """
    from api.exceptions import ErrorDeNegocio, PedidoNoPagable, PedidoYaPagado
    from pagos.models import IntentoPago, Venta

    filtros = {"cliente": usuario, "estado_id": "pendiente"}
    if pedido_id is not None:
        filtros["pk"] = pedido_id

    bloqueado = (
        Pedido.objects.select_for_update()
        .select_related("cliente")
        .filter(**filtros)
        .first()
    )
    if bloqueado is None:
        # Si ya existe como confirmado/pagado para este usuario, es una repetición.
        if pedido_id is not None:
            existente = Pedido.objects.filter(pk=pedido_id, cliente=usuario).first()
            if existente is not None and existente.estado_id in {"confirmado", "pagado"}:
                return existente
        raise PedidoNoPagable("No hay un carrito pendiente para confirmar.")

    if not bloqueado.detalles.exists():
        raise ErrorDeNegocio("El carrito está vacío.")

    # Revalidación bajo bloqueo: sincroniza precios al valor vigente y detecta problemas.
    ofertas = lock_order_inventory(bloqueado)
    ajustes = revalidar_carrito(bloqueado, sincronizar=True)
    bloqueantes = [
        a["mensaje"]
        for a in ajustes
        if a.get("codigo") in {"sin_stock", "no_disponible"}
    ]
    if bloqueantes:
        raise ErrorDeNegocio(
            "El carrito tiene problemas que impiden confirmar el pedido.",
            extra={"ajustes": ajustes, "errores": bloqueantes},
        )

    detalles = list(
        bloqueado.detalles.select_related("oferta__videojuego", "oferta__plataforma").all()
    )
    # Idempotencia por pedido: si ya se generó venta/confirmación, no duplicar.
    if Venta.objects.filter(pedido_id=bloqueado.pk).exists():
        bloqueado.refresh_from_db()
        return bloqueado

    _descontar_stock_confirmacion(bloqueado, detalles, ofertas, usuario)

    # Registro interno de confirmación (sin pasarela externa) para mantener
    # trazabilidad y compatibilidad con el modelo de Venta.
    ref = f"CONF-{bloqueado.pk}"
    intento, _ = IntentoPago.objects.get_or_create(
        clave_idempotencia=f"confirmacion-pedido-{bloqueado.pk}",
        defaults={
            "pedido": bloqueado,
            "importe": bloqueado.total,
            "estado_id": "aprobado",
            "referencia": ref,
        },
    )
    # Si existía por clave pero con otro pedido (no debería), proteger.
    if intento.pedido_id != bloqueado.pk:
        from api.exceptions import ClaveIdempotenciaEnUso

        raise ClaveIdempotenciaEnUso()

    Venta.objects.get_or_create(
        pedido=bloqueado,
        defaults={"intento_aprobado": intento, "total": bloqueado.total},
    )

    cambiar_estado_pedido(
        bloqueado.pk,
        "confirmado",
        actor=usuario,
        observacion="Pedido confirmado por el cliente.",
        origen=MANUAL,
        solo_desde=("pendiente",),
    )
    bloqueado.refresh_from_db()
    return bloqueado


@transaction.atomic
def agregar_o_incrementar(usuario, oferta_id: int, cantidad: int = 1) -> tuple[bool, str]:
    """Agrega una oferta al carrito o incrementa su cantidad. Valida límites y stock."""
    if type(cantidad) is not int or cantidad < 1:
        return False, "Quantity must be a positive integer."
    pedido = get_or_create_carrito(usuario)
    try:
        oferta = (
            OfertaVideojuego.objects.select_for_update(of=("self",))
            .select_related("videojuego", "plataforma")
            .get(pk=oferta_id)
        )
    except OfertaVideojuego.DoesNotExist:
        return False, "Oferta no encontrada."

    limite = limite_cantidad_por_linea()
    if cantidad > limite:
        return False, f"La cantidad máxima por línea es {limite}."
    if not oferta.videojuego.activo:
        return False, f'"{oferta.videojuego.titulo}" no está disponible.'
    if not oferta.esta_publicada:
        return False, f'"{oferta.videojuego.titulo}" ya no está publicada.'
    detalle = (
        DetallePedido.objects.select_for_update()
        .filter(pedido=pedido, oferta=oferta)
        .first()
    )
    cantidad_actual = detalle.cantidad if detalle is not None else 0
    nueva_cantidad = cantidad_actual + cantidad
    if nueva_cantidad > limite:
        return False, f"La cantidad máxima por línea es {limite}."
    if nueva_cantidad > oferta.stock:
        remaining = max(0, oferta.stock - cantidad_actual)
        return False, f"Insufficient stock. Available to add: {remaining}. Current stock: {oferta.stock}."

    if detalle is None:
        # La línea nueva nace con la cantidad solicitada: nunca con 0.
        DetallePedido.objects.create(
            pedido=pedido,
            oferta=oferta,
            precio_unitario=oferta.precio_vigente,
            cantidad=cantidad,
        )
    else:
        detalle.cantidad = nueva_cantidad
        detalle.save(update_fields=["cantidad"])
    return True, (
        f'"{oferta.videojuego.titulo}" ({oferta.plataforma.nombre}) '
        "agregado al carrito."
    )


@transaction.atomic
def actualizar_cantidad(usuario, detalle_id: int, cantidad: int) -> tuple[bool, str]:
    """Replace a pending cart line's quantity while holding its order lock."""
    if type(cantidad) is not int or cantidad < 1:
        return False, "Quantity must be a positive integer."
    if not lock_pending_line_order(usuario, detalle_id):
        return False, "Cart item not found."
    try:
        detalle = (
            DetallePedido.objects.select_for_update(of=("self", "oferta"))
            .select_related("oferta__videojuego")
            .get(
                pk=detalle_id,
                pedido__cliente=usuario,
                pedido__estado_id="pendiente",
            )
        )
    except DetallePedido.DoesNotExist:
        return False, "Ítem no encontrado."

    limite = limite_cantidad_por_linea()
    if cantidad > limite:
        return False, f"La cantidad máxima por línea es {limite}."
    oferta = detalle.oferta
    if not oferta.videojuego.activo or not oferta.esta_publicada:
        return False, f'"{detalle.titulo_snapshot}" ya no está disponible.'

    stock = oferta.stock
    if cantidad > stock:
        return False, f"Insufficient stock. Current stock: {stock}."

    detalle.cantidad = cantidad
    detalle.save(update_fields=["cantidad"])
    return True, "Cantidad actualizada."


def lock_pending_line_order(customer, line_id):
    return Pedido.objects.select_for_update(of=("self",)).filter(
        cliente=customer, estado_id="pendiente", detalles__pk=line_id,
    ).first()


@transaction.atomic
def quitar_item(usuario, detalle_id: int) -> tuple[bool, str]:
    if not lock_pending_line_order(usuario, detalle_id):
        return False, "Cart item not found."
    try:
        detalle = DetallePedido.objects.get(
            pk=detalle_id, pedido__cliente=usuario, pedido__estado_id="pendiente"
        )
        detalle.delete()
        return True, "Ítem eliminado."
    except DetallePedido.DoesNotExist:
        return False, "Ítem no encontrado."


def _descontar_stock_confirmacion(pedido: Pedido, detalles, ofertas, actor) -> None:
    """Descuenta stock por confirmación de pedido (ledger, idempotente por detalle)."""
    from api.inventario_service import StockInsuficiente, registrar_movimiento

    try:
        for detalle in detalles:
            registrar_movimiento(
                oferta=ofertas[detalle.oferta_id],
                cantidad=detalle.cantidad,
                tipo_codigo="SALIDA",
                motivo_codigo="VENTA",
                usuario=actor,
                detalle_pedido=detalle,
                clave_idempotencia=f"venta-detalle-{detalle.pk}",
                observacion=f"Confirmación del pedido #{pedido.pk}",
            )
    except StockInsuficiente as exc:
        from api.exceptions import ErrorDeNegocio

        raise ErrorDeNegocio(str(exc)) from exc


def _reembolsar_y_reponer(pedido: Pedido, actor, observacion: str) -> None:
    """Efectos de ``pagado/confirmado -> cancelado``: reposición y reembolso/ajuste simulado.

    Cada detalle se repone con una ENTRADA compensatoria: ``detalle_pedido=None``
    y ``movimiento_compensado`` apuntando a la SALIDA original, porque el libro
    mayor permite un solo movimiento por detalle. La clave determinista y el
    bloqueo de la fila del pedido evitan reponer dos veces. La ``Venta`` no se
    toca: sigue siendo el registro contable de la confirmación original.
    """
    from api.inventario_service import registrar_movimiento
    from inventario.models import MovimientoInventarioOfertaVideojuego
    from pagos.models import IntentoPago, Venta

    detalles = list(pedido.detalles.select_related("oferta").order_by("pk"))
    ofertas_ids = sorted({detalle.oferta_id for detalle in detalles})
    # Pedido ya bloqueado por el servicio; ahora las ofertas, siempre por pk.
    ofertas = {
        oferta.pk: oferta
        for oferta in OfertaVideojuego.objects.select_for_update()
        .filter(pk__in=ofertas_ids)
        .order_by("pk")
    }
    salidas = {
        movimiento.detalle_pedido_id: movimiento
        for movimiento in MovimientoInventarioOfertaVideojuego.objects.filter(
            detalle_pedido_id__in=[detalle.pk for detalle in detalles],
            tipo_movimiento__codigo="SALIDA",
        )
    }
    nota = observacion or f"Reposición por cancelación del pedido #{pedido.pk}"
    for detalle in detalles:
        registrar_movimiento(
            oferta=ofertas[detalle.oferta_id],
            cantidad=detalle.cantidad,
            tipo_codigo="ENTRADA",
            motivo_codigo="DEVOLUCION",
            usuario=actor,
            detalle_pedido=None,
            clave_idempotencia=f"devolucion-detalle-{detalle.pk}",
            observacion=nota,
            movimiento_compensado=salidas.get(detalle.pk),
        )

    if hasattr(pedido, "checkout_details") and not pedido.pago:
        return

    venta = Venta.objects.filter(pedido_id=pedido.pk).first()
    importe = venta.total if venta is not None else pedido.total
    # Nunca se modifica el intento aprobado: el reembolso es una fila nueva.
    IntentoPago.objects.get_or_create(
        pedido=pedido,
        importe=importe,
        estado_id="reembolsado",
        referencia=f"RMB-{pedido.pk}",
        clave_idempotencia=f"reembolso-pedido-{pedido.pk}",
    )


def _mensaje_transicion(actual, solicitado, transicion, origen, solo_desde) -> str:
    if transicion is None:
        return (
            f'La transición de "{actual}" a "{solicitado}" no está en la matriz '
            "documentada."
        )
    if transicion.tipo != origen:
        return (
            f'La transición de "{actual}" a "{solicitado}" está reservada al sistema.'
        )
    if solo_desde is not None and actual not in solo_desde:
        return (
            "La operación solo está permitida desde: "
            + ", ".join(solo_desde)
            + "."
        )
    return f'La transición de "{actual}" a "{solicitado}" no está permitida.'


@transaction.atomic
def cambiar_estado_pedido(
    pedido_id,
    estado_nuevo,
    *,
    actor=None,
    observacion="",
    origen=MANUAL,
    solo_desde=None,
) -> Pedido:
    """Único punto de cambio de estado del pedido.

    Bloquea el pedido, revalida el estado leído, comprueba la matriz, aplica los
    efectos de la transición, actualiza la fila y escribe el historial. Toda la
    secuencia comparte la transacción; el correo, si está activo, se agenda con
    ``on_commit`` y nunca hace fallar la transición.
    """
    if not estado_nuevo:
        raise TransicionNoPermitida(
            estado_solicitado=estado_nuevo,
            detail="El estado solicitado no puede estar vacío.",
        )
    bloqueado = (
        Pedido.objects.select_for_update().select_related("cliente").get(pk=pedido_id)
    )
    actual = bloqueado.estado_id
    transicion = transicion_para(actual, estado_nuevo)
    permitido = (
        transicion is not None
        and transicion.tipo == origen
        and (solo_desde is None or actual in solo_desde)
    )
    if not permitido:
        raise TransicionNoPermitida(
            estado_actual=actual,
            estado_solicitado=estado_nuevo,
            transiciones_permitidas=codigos_permitidos_desde(actual),
            matriz=matriz_como_datos(),
            detail=_mensaje_transicion(actual, estado_nuevo, transicion, origen, solo_desde),
        )

    if transicion.reembolsar_y_reponer:
        _reembolsar_y_reponer(bloqueado, actor, observacion)

    bloqueado.estado_id = estado_nuevo
    bloqueado.save(update_fields=["estado"])
    HistorialEstadoPedido.objects.create(
        pedido=bloqueado,
        estado_id=estado_nuevo,
        actor=actor,
        observacion=observacion or "",
    )
    if estado_nuevo == "confirmado":
        from .invoices import get_or_issue_invoice

        get_or_issue_invoice(bloqueado.pk)

    from .notificaciones import notificar_cambio_estado

    transaction.on_commit(
        lambda: notificar_cambio_estado(bloqueado.pk, estado_nuevo)
    )
    return bloqueado


@transaction.atomic
def cancelar_pedido(pedido: Pedido) -> tuple[bool, str]:
    """Contrato histórico de la cancelación del cliente: solo pedidos pendientes."""
    if Pedido.objects.filter(pk=pedido.pk, estado_id="pendiente").exists():
        try:
            cambiar_estado_pedido(
                pedido.pk,
                "cancelado",
                actor=pedido.cliente,
                observacion="Cancelación del cliente.",
                origen=MANUAL,
                solo_desde=("pendiente",),
            )
        except TransicionNoPermitida:
            # Otra transacción ganó la carrera; se conserva el contrato histórico.
            pass
        else:
            pedido.estado_id = "cancelado"
            return True, f"Pedido #{pedido.pk} cancelado correctamente."
    return False, "Solo se pueden cancelar pedidos en estado pendiente."
