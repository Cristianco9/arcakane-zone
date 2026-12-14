import pytest
from django.core.management import call_command

from cuentas.models import Usuario


@pytest.mark.django_db
def test_admin_local_arranca_con_rol_y_preserva_la_contrasena_modificada(settings):
    settings.DEBUG = True
    settings.ADMIN_LOCAL_HABILITADO = True
    call_command("asegurar_admin_local")

    usuario = Usuario.objects.get(username="admin 01")
    assert usuario.is_staff and usuario.is_superuser
    assert usuario.roles.filter(codigo="administrador").exists()
    assert usuario.check_password("password 1234")

    usuario.set_password("otra clave local")
    usuario.save(update_fields=["password"])
    call_command("asegurar_admin_local")

    usuario.refresh_from_db()
    assert usuario.check_password("otra clave local")
    assert usuario.roles.count() == 1


@pytest.mark.django_db
def test_admin_local_esta_deshabilitado_en_produccion(settings):
    settings.DEBUG = False
    settings.ADMIN_LOCAL_HABILITADO = True
    call_command("asegurar_admin_local")
    assert not Usuario.objects.filter(username="admin 01").exists()
