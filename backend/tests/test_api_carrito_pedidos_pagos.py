"""Pruebas del carrito, pedidos y pagos a travÃ©s de la API REST."""
from decimal import Decimal
import pytest
from django.test import override_settings
from django.utils import timezone
from django.db import IntegrityError
from rest_framework.test import APIClient

from cuentas.models import Usuario
from inventario.models import MovimientoInventarioOfertaVideojuego
from pagos.models import IntentoPago, Venta
from pedidos.models import DetallePedido, Pedido
from pedidos.services import confirmar_pedido


pytestmark = pytest.mark.django_db


def _auth(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


def _otro_cliente():
    return Usuario.objects.create_user(
        username="otro_cliente",
        password="pass1234!",
        email="otro@test.com",
    )


# â”€â”€ Carrito â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

def test_carrito_requiere_autenticacion():
    response = APIClient().get("/api/v1/carrito/")

    assert response.status_code == 401


def test_carrito_vacio_no_crea_pedido(usuario_cliente):
    response = _auth(usuario_cliente).get("/api/v1/carrito/")

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["id"] is None
    assert data["detalles"] == []
    assert data["total"] == "0.00"
    assert not Pedido.objects.filter(cliente=usuario_cliente).exists()


def test_agregar_item_al_carrito(usuario_cliente, oferta):
    client = _auth(usuario_cliente)
    juego = oferta.videojuego
    juego.imagen_url = "https://example.test/portada.jpg"
    juego.portada = "portadas/juego.jpg"
    juego.save(update_fields=["imagen_url", "portada"])

    response = client.post(
        "/api/v1/carrito/items/",
        {"oferta": oferta.pk, "cantidad": 2},
        format="json",
    )

    assert response.status_code == 201
    data = response.json()["data"]
    assert data["cantidad"] == 2
    assert data["precio_unitario"] == "80000.00"
    assert data["subtotal"] == "160000.00"

    carrito = client.get("/api/v1/carrito/")
    assert carrito.status_code == 200
    assert carrito.json()["data"]["total_items"] == 2
    assert len(carrito.json()["data"]["detalles"]) == 1
    videojuego = carrito.json()["data"]["detalles"][0]["oferta_detalle"]["videojuego"]
    assert videojuego["imagen_url"] == "https://example.test/portada.jpg"
    assert videojuego["portada"].endswith("/media/portadas/juego.jpg")


def test_agregar_misma_oferta_incrementa_cantidad(usuario_cliente, oferta):
    client = _auth(usuario_cliente)

    client.post(
        "/api/v1/carrito/items/",
        {"oferta": oferta.pk, "cantidad": 1},
        format="json",
    )
    response = client.post(
        "/api/v1/carrito/items/",
        {"oferta": oferta.pk, "cantidad": 2},
        format="json",
    )

    assert response.status_code == 201
    pedido = Pedido.objects.get(cliente=usuario_cliente, estado="pendiente")
    assert pedido.detalles.count() == 1
    assert pedido.detalles.first().cantidad == 3


def test_agregar_sin_stock_devuelve_409(usuario_cliente, oferta_agotada):
    response = _auth(usuario_cliente).post(
        "/api/v1/carrito/items/",
        {"oferta": oferta_agotada.pk, "cantidad": 1},
        format="json",
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflicto"


def test_agregar_oferta_no_publicada_devuelve_409(usuario_cliente, oferta):
    oferta.estado_publicacion_id = "retirado"
    oferta.save(update_fields=["estado_publicacion"])

    response = _auth(usuario_cliente).post(
        "/api/v1/carrito/items/",
        {"oferta": oferta.pk, "cantidad": 1},
        format="json",
    )

    assert response.status_code == 409


def test_agregar_cantidad_invalida_devuelve_400(usuario_cliente, oferta):
    response = _auth(usuario_cliente).post(
        "/api/v1/carrito/items/",
        {"oferta": oferta.pk, "cantidad": 0},
        format="json",
    )

    assert response.status_code == 400
    assert "cantidad" in response.json()["error"]["details"]


def test_agregar_oferta_inexistente_devuelve_400(usuario_cliente):
    response = _auth(usuario_cliente).post(
        "/api/v1/carrito/items/",
        {"oferta": 999999, "cantidad": 1},
        format="json",
    )

    assert response.status_code == 400
    assert "oferta" in response.json()["error"]["details"]


def test_actualizar_cantidad_y_eliminar_item(usuario_cliente, oferta, pedido_con_item):
    detalle = pedido_con_item.detalles.first()
    client = _auth(usuario_cliente)

    actualizado = client.patch(
        f"/api/v1/carrito/items/{detalle.pk}/",
        {"cantidad": 4},
        format="json",
    )
    assert actualizado.status_code == 200
    assert actualizado.json()["data"]["cantidad"] == 4

    eliminado = client.delete(f"/api/v1/carrito/items/{detalle.pk}/")
    assert eliminado.status_code == 200
    assert not DetallePedido.objects.filter(pk=detalle.pk).exists()


def test_actualizar_por_encima_del_stock_devuelve_409(
    usuario_cliente, oferta, pedido_con_item
):
    detalle = pedido_con_item.detalles.first()

    response = _auth(usuario_cliente).patch(
        f"/api/v1/carrito/items/{detalle.pk}/",
        {"cantidad": oferta.stock + 1},
        format="json",
    )

    assert response.status_code == 409


@pytest.mark.parametrize("quantity", [0, -1, 1.5, 2.0, "2.0", False, None, "two"])
def test_invalid_quantities_leave_cart_unchanged(usuario_cliente, pedido_con_item, quantity):
    client = _auth(usuario_cliente)
    line = pedido_con_item.detalles.get()
    original = line.cantidad
    payload = {"cantidad": quantity}
    responses = [
        client.post("/api/v1/carrito/items/", {**payload, "oferta": line.oferta_id}, format="json"),
        client.patch(f"/api/v1/carrito/items/{line.pk}/", payload, format="json"),
    ]
    for response in responses:
        assert response.status_code == 400
        assert "cantidad" in response.json()["error"]["details"]
    line.refresh_from_db()
    assert line.cantidad == original


def test_cart_uses_server_stock_until_confirmation(usuario_cliente, oferta):
    client = _auth(usuario_cliente)
    url = "/api/v1/carrito/items/"
    quantity = oferta.stock
    payload = {"oferta": oferta.pk, "cantidad": quantity, "stock": quantity + 50}
    created = client.post(url, payload, format="json")
    assert created.status_code == 201
    line = created.json()["data"]
    assert line["cantidad"] == quantity
    excess = client.post(url, {**payload, "cantidad": 1}, format="json")
    assert excess.status_code == 409
    assert "Available to add: 0" in excess.json()["error"]["message"]
    updated = client.patch(f"{url}{line['id']}/", {"cantidad": quantity - 1}, format="json")
    assert updated.status_code == 200
    oferta.refresh_from_db()
    assert oferta.stock == quantity
    assert not MovimientoInventarioOfertaVideojuego.objects.filter(detalle_pedido_id=line["id"]).exists()
    confirmed = client.post("/api/v1/carrito/confirmar/", {}, format="json")
    assert confirmed.status_code == 201
    movement = MovimientoInventarioOfertaVideojuego.objects.get(detalle_pedido_id=line["id"])
    assert movement.cantidad == quantity - 1
    oferta.refresh_from_db()
    assert oferta.stock == 1


def test_no_se_puede_modificar_item_de_otro_usuario(usuario_cliente, pedido_con_item):
    detalle = pedido_con_item.detalles.first()

    response = _auth(_otro_cliente()).patch(
        f"/api/v1/carrito/items/{detalle.pk}/",
        {"cantidad": 1},
        format="json",
    )

    assert response.status_code == 404


def test_vaciar_carrito(usuario_cliente, pedido_con_item):
    client = _auth(usuario_cliente)

    response = client.delete("/api/v1/carrito/")

    assert response.status_code == 200
    assert not DetallePedido.objects.filter(pedido=pedido_con_item).exists()


# â”€â”€ Pedidos â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

def test_listado_de_pedidos_solo_incluye_los_del_cliente(
    usuario_cliente, usuario_admin, pedido_con_item
):
    otro_pedido = Pedido.objects.create(
        cliente=usuario_admin, estado_id="pagado"
    )
    DetallePedido.objects.create(
        pedido=otro_pedido,
        oferta=pedido_con_item.detalles.first().oferta,
        cantidad=1,
        precio_unitario="1000.00",
    )

    response = _auth(usuario_cliente).get("/api/v1/pedidos/")

    assert response.status_code == 200
    assert response.json()["pagination"]["count"] == 1
    assert response.json()["data"][0]["id"] == pedido_con_item.pk


def test_detalle_de_pedido_ajeno_devuelve_404(usuario_cliente, pedido_con_item):
    response = _auth(_otro_cliente()).get(f"/api/v1/pedidos/{pedido_con_item.pk}/")

    assert response.status_code == 404


def test_busqueda_y_fecha_de_pedidos(usuario_admin, usuario_cliente, pedido_con_item):
    url = "/api/v1/pedidos/"
    admin = _auth(usuario_admin)
    fecha = timezone.localdate(pedido_con_item.creado_en).isoformat()
    filtros = {"fecha": fecha, "estado": pedido_con_item.estado_id, "page_size": 1}
    otro = _auth(_otro_cliente())
    for termino in (f"#{pedido_con_item.pk}", usuario_cliente.username.upper()):
        response = admin.get(url, {**filtros, "q": termino})
        assert response.status_code == 200
        assert [fila["id"] for fila in response.json()["data"]] == [pedido_con_item.pk]
        assert otro.get(url, {**filtros, "q": termino}).json()["data"] == []
    assert admin.get(url, {"fecha": "2000-01-01"}).json()["data"] == []
    vacio = admin.get(url, {"q": "sin-coincidencia"}).json()
    assert vacio["data"] == []
    assert vacio["pagination"]["count"] == 0
    assert vacio["pagination"]["page"] == 1
    assert admin.get(url, {"fecha": "2026-02-31"}).status_code == 400


def test_admin_puede_ver_pedidos_de_clientes(
    usuario_admin, usuario_cliente, pedido_con_item
):
    response = _auth(usuario_admin).get("/api/v1/pedidos/")

    assert response.status_code == 200
    assert response.json()["pagination"]["count"] == 1


def test_cancelar_pedido_pendiente_con_patch(usuario_cliente, pedido_con_item):
    client = _auth(usuario_cliente)

    response = client.patch(
        f"/api/v1/pedidos/{pedido_con_item.pk}/",
        {"estado": "cancelado"},
        format="json",
    )

    assert response.status_code == 200
    assert response.json()["data"]["estado"] == "cancelado"
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "cancelado"


def test_cancelar_pedido_pendiente_con_accion(usuario_cliente, pedido_con_item):
    response = _auth(usuario_cliente).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/cancelar/"
    )

    assert response.status_code == 200
    assert response.json()["data"]["estado"] == "cancelado"



def test_no_cancelar_pedido_pagado(usuario_cliente, pedido_con_item):
    pedido_con_item.estado_id = "pagado"
    pedido_con_item.save(update_fields=["estado"])

    response = _auth(usuario_cliente).patch(
        f"/api/v1/pedidos/{pedido_con_item.pk}/",
        {"estado": "cancelado"},
        format="json",
    )

    assert response.status_code == 409


def test_patch_solo_permite_estado_cancelado(usuario_cliente, pedido_con_item):
    client = _auth(usuario_cliente)

    estado_invalido = client.patch(
        f"/api/v1/pedidos/{pedido_con_item.pk}/",
        {"estado": "pagado"},
        format="json",
    )
    campo_invalido = client.patch(
        f"/api/v1/pedidos/{pedido_con_item.pk}/",
        {"cliente": 1},
        format="json",
    )

    assert estado_invalido.status_code == 400
    assert campo_invalido.status_code == 400


# -- Confirmacion de pedido (sin pasarela) ------------------------------------

def test_confirmar_carrito_genera_pedido_confirmado(usuario_cliente, pedido_con_item, oferta):
    stock_inicial = oferta.stock
    cantidad = pedido_con_item.detalles.first().cantidad
    client = _auth(usuario_cliente)

    response = client.post("/api/v1/carrito/confirmar/", {}, format="json")

    assert response.status_code == 201
    data = response.json()["data"]
    assert data["estado"] == "confirmado"
    assert data["cliente"] == usuario_cliente.id

    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert pedido_con_item.estado_id == "confirmado"
    assert oferta.stock == stock_inicial - cantidad
    assert Venta.objects.filter(pedido=pedido_con_item).exists()
    intento = IntentoPago.objects.get(pedido=pedido_con_item)
    assert intento.estado_id == "aprobado"
    assert intento.referencia == f"CONF-{pedido_con_item.pk}"


def test_confirmar_carrito_vacio_devuelve_error(usuario_cliente):
    response = _auth(usuario_cliente).post("/api/v1/carrito/confirmar/", {}, format="json")

    assert response.status_code in (400, 409)
    assert Pedido.objects.filter(cliente=usuario_cliente).count() == 0


def test_fallo_al_registrar_venta_revierte_confirmacion_y_permite_reintento(
    usuario_cliente, pedido_con_item, oferta, monkeypatch
):
    def fallar(**kwargs):
        raise IntegrityError("fallo de escritura simulado")

    stock = oferta.stock
    with monkeypatch.context() as parche:
        parche.setattr(Venta.objects, "get_or_create", fallar)
        with pytest.raises(IntegrityError, match="fallo de escritura"):
            confirmar_pedido(usuario_cliente, pedido_con_item.pk)
    oferta.refresh_from_db()
    pedido_con_item.refresh_from_db()
    assert oferta.stock == stock
    assert pedido_con_item.estado_id == "pendiente"
    assert not MovimientoInventarioOfertaVideojuego.objects.filter(detalle_pedido__pedido=pedido_con_item).exists()
    assert not IntentoPago.objects.filter(pedido=pedido_con_item).exists()
    assert not Venta.objects.filter(pedido=pedido_con_item).exists()
    assert confirmar_pedido(usuario_cliente, pedido_con_item.pk).estado_id == "confirmado"
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1


def test_confirmar_pedido_repetido_no_duplica_venta_ni_descuenta_dos_veces(
    usuario_cliente, pedido_con_item, oferta
):
    client = _auth(usuario_cliente)
    stock_inicial = oferta.stock
    cantidad = pedido_con_item.detalles.first().cantidad

    primera = client.post("/api/v1/carrito/confirmar/", {}, format="json")
    segunda = client.post("/api/v1/carrito/confirmar/", {}, format="json")

    assert primera.status_code == 201
    assert segunda.status_code in (400, 409)
    oferta.refresh_from_db()
    assert oferta.stock == stock_inicial - cantidad
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert IntentoPago.objects.filter(pedido=pedido_con_item).count() == 1


def test_confirmar_pedido_sin_stock_devuelve_conflicto(usuario_cliente, pedido_con_item, oferta):
    oferta.stock = 0
    oferta.save(update_fields=["stock"])

    response = _auth(usuario_cliente).post("/api/v1/carrito/confirmar/", {}, format="json")

    assert response.status_code == 409
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pendiente"
    assert not Venta.objects.filter(pedido=pedido_con_item).exists()


def test_confirmar_pedido_ajeno_no_afecta(usuario_cliente, pedido_con_item):
    response = _auth(_otro_cliente()).post("/api/v1/carrito/confirmar/", {}, format="json")

    assert response.status_code in (400, 404, 409)
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pendiente"


def test_cancelar_pedido_confirmado_por_admin(usuario_cliente, usuario_admin, pedido_con_item, oferta):
    stock_inicial = oferta.stock
    _auth(usuario_cliente).post("/api/v1/carrito/confirmar/", {}, format="json")
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "confirmado"

    resp = _auth(usuario_admin).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
        {"estado": "cancelado", "observacion": "Cancelado por admin"},
        format="json",
    )

    assert resp.status_code == 200
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert pedido_con_item.estado_id == "cancelado"
    assert oferta.stock == stock_inicial
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1


def test_pagos_post_deshabilitado(usuario_cliente, pedido_con_item):
    response = _auth(usuario_cliente).post(
        "/api/v1/pagos/",
        {"pedido": pedido_con_item.pk},
        format="json",
    )
    assert response.status_code == 410


def test_listado_pagos_solo_propios(usuario_cliente, usuario_admin, pedido_con_item):
    IntentoPago.objects.create(
        pedido=pedido_con_item,
        importe=pedido_con_item.total,
        estado_id="aprobado",
        referencia="ABC123",
    )
    otro = Pedido.objects.create(cliente=usuario_admin, estado_id="confirmado")
    IntentoPago.objects.create(
        pedido=otro,
        importe="1000.00",
        estado_id="aprobado",
        referencia="XYZ789",
    )

    response = _auth(usuario_cliente).get("/api/v1/pagos/")

    assert response.status_code == 200
    assert response.json()["pagination"]["count"] == 1
    assert response.json()["data"][0]["referencia"] == "ABC123"


# -- Revalidacion de carrito (AZ-S2-BE-11) ------------------------------------

def test_get_carrito_sincroniza_precio_y_devuelve_advertencia(
    usuario_cliente, pedido_con_item, oferta
):
    detalle = pedido_con_item.detalles.first()
    oferta.precio_vigente = "90000.00"
    oferta.save(update_fields=["precio_vigente"])
    client = _auth(usuario_cliente)

    respuesta = client.get("/api/v1/carrito/")

    assert respuesta.status_code == 200
    data = respuesta.json()["data"]
    assert data["advertencias"][0]["codigo"] == "precio_cambiado"
    assert data["advertencias"][0]["detalle_id"] == detalle.pk
    assert data["advertencias"][0]["precio_anterior"] == "80000.00"
    assert data["advertencias"][0]["precio_nuevo"] == "90000.00"
    assert data["detalles"][0]["precio_unitario"] == "90000.00"
    assert data["total"] == "180000.00"

    # La segunda lectura ya no advierte: el precio quedo sincronizado.
    assert client.get("/api/v1/carrito/").json()["data"]["advertencias"] == []


def test_get_carrito_devuelve_advertencia_de_stock(
    usuario_cliente, pedido_con_item, oferta
):
    detalle = pedido_con_item.detalles.first()
    oferta.stock = detalle.cantidad - 1
    oferta.save(update_fields=["stock"])

    data = _auth(usuario_cliente).get("/api/v1/carrito/").json()["data"]

    assert data["advertencias"][0]["codigo"] == "sin_stock"
    assert data["advertencias"][0]["stock"] == detalle.cantidad - 1
    assert data["detalles"][0]["disponible"] is False
    assert data["detalles"][0]["motivo_no_disponible"] == "sin_stock"


def test_get_carrito_devuelve_advertencia_de_titulo_inactivo(
    usuario_cliente, pedido_con_item, videojuego
):
    videojuego.activo = False
    videojuego.save(update_fields=["activo"])

    data = _auth(usuario_cliente).get("/api/v1/carrito/").json()["data"]

    assert data["advertencias"][0]["codigo"] == "no_disponible"
    assert data["advertencias"][0]["motivo"] == "titulo_inactivo"
    assert data["detalles"][0]["disponible"] is False
    assert data["detalles"][0]["motivo_no_disponible"] == "titulo_inactivo"


def test_get_carrito_devuelve_advertencia_de_oferta_retirada(
    usuario_cliente, pedido_con_item, oferta
):
    oferta.estado_publicacion_id = "retirado"
    oferta.save(update_fields=["estado_publicacion"])

    data = _auth(usuario_cliente).get("/api/v1/carrito/").json()["data"]

    assert data["advertencias"][0]["codigo"] == "no_disponible"
    assert data["advertencias"][0]["motivo"] == "oferta_retirada"


@override_settings(CARRITO_MAX_CANTIDAD_POR_LINEA=3)
def test_agregar_por_encima_del_limite_configurable_devuelve_400(
    usuario_cliente, oferta
):
    respuesta = _auth(usuario_cliente).post(
        "/api/v1/carrito/items/",
        {"oferta": oferta.pk, "cantidad": 4},
        format="json",
    )

    assert respuesta.status_code == 400
    assert "cantidad" in respuesta.json()["error"]["details"]

