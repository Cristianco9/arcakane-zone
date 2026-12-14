"""Alta de la cuenta de administración del entorno Docker local."""

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import transaction


def asegurar_admin_local(apps, usando="default"):
    if not (settings.DEBUG and settings.ADMIN_LOCAL_HABILITADO):
        return

    usuarios = apps.get_model("cuentas", "Usuario").objects.using(usando)
    if usuarios.filter(username="admin 01").exists():
        return

    roles = apps.get_model("cuentas", "Rol").objects.using(usando)
    asignaciones = apps.get_model("cuentas", "UsuarioRol").objects.using(usando)
    with transaction.atomic(using=usando):
        usuario, creado = usuarios.get_or_create(
            username="admin 01",
            defaults={
                "password": make_password("password 1234"),
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if creado:
            rol = roles.get(codigo="administrador")
            asignaciones.create(usuario_id=usuario.pk, rol_id=rol.pk)
