"""Comprueba por HTTP la compra, el perfil y el arranque de un stack aislado."""

import argparse
import base64
import json
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

FOTO = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="
)
ADMIN = {"username": "admin 01", "password": "password 1234"}


def solicitar(base, ruta, *, metodo="GET", datos=None, token=None, tipo=None):
    cabeceras = {"X-Forwarded-Proto": "https"}
    if token:
        cabeceras["Authorization"] = f"Token {token}"
    if isinstance(datos, dict):
        datos = json.dumps(datos).encode()
        tipo = "application/json"
    if tipo:
        cabeceras["Content-Type"] = tipo
    peticion = Request(base + ruta, data=datos, headers=cabeceras, method=metodo)
    try:
        with urlopen(peticion, timeout=20) as respuesta:
            return respuesta.read()
    except HTTPError as error:
        error.add_note(f"Ruta: {ruta}. Respuesta: {error.read(800).decode(errors='replace')}")
        raise


def api(base, ruta, **opciones):
    cuerpo = json.loads(solicitar(base, "/api/v1/" + ruta, **opciones))
    assert cuerpo["success"], ruta
    return cuerpo["data"]


def verificar_admin(base, produccion):
    try:
        sesion = api(base, "auth/admin/login/", metodo="POST", datos=ADMIN)
    except HTTPError as error:
        if not produccion or error.code != 401:
            raise
    else:
        assert not produccion, "La cuenta inicial está presente en producción."
        assert sesion["usuario"]["username"] == ADMIN["username"]
        api(base, "reportes/dashboard/", token=sesion["token"])


def verificar_foto(base, token):
    perfil = api(base, "auth/me/", token=token)
    ruta = urlsplit(perfil["foto"]).path
    assert ruta.startswith("/media/usuarios/"), ruta
    assert solicitar(base, ruta) == FOTO, "La foto guardada difiere de la original."


def subir_foto(base, token):
    separador = uuid4().hex
    encabezado = (
        f"--{separador}\r\n"
        'Content-Disposition: form-data; name="foto"; filename="avatar.png"\r\n'
        "Content-Type: image/png\r\n\r\n"
    )
    datos = encabezado.encode() + FOTO + f"\r\n--{separador}--\r\n".encode()
    api(
        base, "auth/me/", metodo="PATCH", datos=datos, token=token,
        tipo=f"multipart/form-data; boundary={separador}",
    )
    verificar_foto(base, token)


def oferta_en_stock(oferta):
    return oferta["stock"] > 0 and oferta["estado_publicacion"] == "publicado"


def verificar_compra(base, token):
    juegos = api(base, "catalogo/videojuegos/")
    juego = next(j for j in juegos if any(map(oferta_en_stock, j["ofertas"])))
    detalle = api(base, f"catalogo/videojuegos/{juego['id']}/")
    assert detalle["titulo"] == juego["titulo"] and detalle["descripcion"]
    assert detalle["desarrollador"] and detalle["fecha_lanzamiento"]
    oferta = next(filter(oferta_en_stock, detalle["ofertas"]))
    assert oferta["plataforma_nombre"]

    api(base, "carrito/items/", metodo="POST", datos={"oferta": oferta["id"], "cantidad": 1}, token=token)
    assert api(base, "carrito/", token=token)["detalles"]
    assert b'id="root"' in solicitar(base, "/checkout")
    confirmado = api(base, "carrito/confirmar/", metodo="POST", token=token)
    assert confirmado["estado"] == "confirmado" and confirmado["total"] == oferta["precio_vigente"]
    assert not api(base, "carrito/", token=token)["detalles"]
    assert api(base, f"pedidos/{confirmado['id']}/", token=token)["estado"] == "confirmado"
    despues = api(base, f"catalogo/videojuegos/{juego['id']}/")
    stock = next(o["stock"] for o in despues["ofertas"] if o["id"] == oferta["id"])
    assert stock == oferta["stock"] - 1


def main():
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument("base")
    argumentos.add_argument("--cliente", required=True)
    argumentos.add_argument("--produccion", action="store_true")
    argumentos.add_argument("--tras-reinicio", action="store_true")
    opciones = argumentos.parse_args()
    base = opciones.base.rstrip("/")
    assert b'id="root"' in solicitar(base, "/")
    solicitar(base, "/api/v1/health/ready/")
    formulario = solicitar(base, "/cuentas/password_reset/")
    assert b'name="email"' in formulario and b'csrfmiddlewaretoken' in formulario
    verificar_admin(base, opciones.produccion)
    credenciales = {"username": opciones.cliente, "password": "Compra!Verificada2026"}
    if opciones.tras_reinicio:
        sesion = api(base, "auth/login/", metodo="POST", datos=credenciales)
        verificar_foto(base, sesion["token"])
        print("Foto y acceso verificados después del reinicio.")
    else:
        sesion = api(base, "auth/registro/", metodo="POST", datos={
            **credenciales,
            "password_confirm": credenciales["password"],
            "email": f"{opciones.cliente}@example.com",
            "first_name": "Ana",
            "last_name": "Torres",
        })
        verificar_compra(base, sesion["token"])
        subir_foto(base, sesion["token"])
        print("Compra, inventario y foto verificados.")


if __name__ == "__main__":
    main()
