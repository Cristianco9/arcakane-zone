from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.shortcuts import get_object_or_404, redirect, render

from pedidos.models import Pedido
from pedidos.services import confirmar_pedido, validar_para_checkout


@login_required
def checkout(request, pedido_id):
    pedido = get_object_or_404(
        Pedido, pk=pedido_id, cliente=request.user, estado_id="pendiente"
    )
    errores = validar_para_checkout(pedido)
    if errores:
        for error in errores:
            messages.error(request, error)
        return redirect("pedidos:carrito")

    detalles = pedido.detalles.select_related("oferta__videojuego", "oferta__plataforma").all()
    return render(request, "pagos/checkout.html", {"pedido": pedido, "detalles": detalles})


@login_required
def procesar_pago(request, pedido_id):
    if request.method != "POST":
        return redirect("pagos:checkout", pedido_id=pedido_id)

    pedido = get_object_or_404(
        Pedido, pk=pedido_id, cliente=request.user, estado_id="pendiente"
    )
    errores = validar_para_checkout(pedido)
    if errores:
        for error in errores:
            messages.error(request, error)
        return redirect("pedidos:carrito")

    try:
        confirmado = confirmar_pedido(request.user, pedido_id=pedido.pk)
    except Exception as exc:
        mensaje = getattr(exc, "detail", str(exc))
        messages.error(request, str(mensaje))
        return redirect("pagos:checkout", pedido_id=pedido_id)

    messages.success(request, f"Pedido #{confirmado.pk} confirmado correctamente.")
    return redirect("pedidos:detalle", pk=confirmado.pk)
