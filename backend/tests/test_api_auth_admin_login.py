import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from api.models import Token
from cuentas.models import Rol, Usuario


@pytest.fixture(autouse=True)
def limpiar_cache():
    cache.clear()
    yield
    cache.clear()


def _post_login(client, username, password="pass1234!"):
    return client.post(
        "/api/v1/auth/admin/login/",
        {"username": username, "password": password},
        format="json",
    )


@pytest.mark.django_db
def test_admin_login_por_rol_negocio(usuario_admin):
    # usuario_admin tiene rol administrador (y también is_staff en fixture)
    # crear uno que sea admin solo por rol de negocio
    user = Usuario.objects.create_user(
        username="admin_rol",
        password="pass1234!",
        email="adminrol@test.com",
        is_staff=False,
        is_superuser=False,
    )
    user.roles.add(Rol.objects.get(codigo="administrador"))

    client = APIClient()
    res = _post_login(client, "admin_rol")

    assert res.status_code == 200
    assert res.data["success"] is True
    assert "token" in res.data["data"]
    assert "expires_at" in res.data["data"]
    assert res.data["data"]["usuario"]["username"] == "admin_rol"


@pytest.mark.django_db
def test_admin_login_por_is_staff(db):
    Usuario.objects.create_user(
        username="solo_staff",
        password="pass1234!",
        email="solostaff@test.com",
        is_staff=True,
        is_superuser=False,
    )
    client = APIClient()
    res = _post_login(client, "solo_staff")
    assert res.status_code == 200
    assert res.data["data"]["usuario"]["username"] == "solo_staff"


@pytest.mark.django_db
def test_admin_login_por_is_superuser(db):
    Usuario.objects.create_superuser(
        username="super",
        password="pass1234!",
        email="super@test.com",
    )
    client = APIClient()
    res = _post_login(client, "super")
    assert res.status_code == 200
    assert res.data["data"]["usuario"]["username"] == "super"


@pytest.mark.django_db
def test_admin_login_rechaza_cliente_con_credenciales_validas(usuario_cliente):
    client = APIClient()
    res = _post_login(client, "cliente_test")
    assert res.status_code == 401
    assert res.data["error"]["message"] == "Usuario o contraseña incorrectos."
    assert "token" not in res.data.get("data", {})
    assert Token.objects.filter(usuario=usuario_cliente).count() == 0


@pytest.mark.django_db
def test_admin_login_rechaza_soporte_y_gestor(usuario_soporte, usuario_gestor_inventario):
    client = APIClient()

    res_soporte = _post_login(client, "soporte_test")
    assert res_soporte.status_code == 401
    assert res_soporte.data["error"]["message"] == "Usuario o contraseña incorrectos."

    res_gestor = _post_login(client, "gestor_test")
    assert res_gestor.status_code == 401
    assert res_gestor.data["error"]["message"] == "Usuario o contraseña incorrectos."

    assert Token.objects.filter(usuario__in=[usuario_soporte, usuario_gestor_inventario]).count() == 0


@pytest.mark.django_db
def test_admin_login_rechaza_cuenta_inactiva(db, rol_admin):
    user = Usuario.objects.create_user(
        username="admin_inactivo",
        password="pass1234!",
        email="inactivo@test.com",
        is_staff=True,
        is_active=False,
    )
    user.roles.add(rol_admin)
    client = APIClient()
    res = _post_login(client, "admin_inactivo")
    assert res.status_code == 401
    assert res.data["error"]["message"] == "Usuario o contraseña incorrectos."
    assert Token.objects.count() == 0


@pytest.mark.django_db
def test_admin_login_rechaza_password_incorrecta_y_usuario_inexistente(db):
    Usuario.objects.create_user(
        username="admin_real",
        password="pass1234!",
        email="adminreal@test.com",
        is_staff=True,
    )
    client = APIClient()

    res_bad_pass = _post_login(client, "admin_real", password="mala")
    res_no_user = _post_login(client, "no_existe", password="mala")

    assert res_bad_pass.status_code == 401
    assert res_no_user.status_code == 401
    assert res_bad_pass.data["error"]["message"] == "Usuario o contraseña incorrectos."
    assert res_no_user.data["error"]["message"] == "Usuario o contraseña incorrectos."


@pytest.mark.django_db
def test_admin_login_bloqueo_por_intentos_fallidos(settings, db):
    settings.LOGIN_MAX_FAILED_ATTEMPTS = 3
    settings.LOGIN_FAILURE_WINDOW_SECONDS = 900
    settings.LOGIN_LOCKOUT_SECONDS = 900
    Usuario.objects.create_user(
        username="admin_lock",
        password="pass1234!",
        email="lock@test.com",
        is_staff=True,
    )
    client = APIClient()

    for _ in range(3):
        res = _post_login(client, "admin_lock", password="mala")
        assert res.status_code == 401

    bloqueado = _post_login(client, "admin_lock", password="pass1234!")
    assert bloqueado.status_code == 429


@pytest.mark.django_db
def test_admin_login_no_crea_sesion_ni_token_para_no_autorizado(usuario_cliente):
    client = APIClient()
    res = _post_login(client, "cliente_test")
    assert res.status_code == 401
    # no token
    assert Token.objects.filter(usuario=usuario_cliente).count() == 0
    # no sesion autenticada
    me = client.get("/api/v1/auth/me/")
    assert me.status_code == 401


@pytest.mark.django_db
def test_admin_login_emite_token_y_sesion_y_permite_logout(db):
    user = Usuario.objects.create_user(
        username="admin_sesion",
        password="pass1234!",
        email="sesion@test.com",
        is_staff=True,
    )
    client = APIClient()
    res = _post_login(client, "admin_sesion")
    assert res.status_code == 200
    token = res.data["data"]["token"]

    # token funciona
    client_token = APIClient()
    client_token.credentials(HTTP_AUTHORIZATION=f"Token {token}")
    me = client_token.get("/api/v1/auth/me/")
    assert me.status_code == 200
    assert me.data["data"]["username"] == "admin_sesion"

    # logout revoca token actual
    logout = client_token.post("/api/v1/auth/logout/")
    assert logout.status_code == 200
    me2 = client_token.get("/api/v1/auth/me/")
    assert me2.status_code == 401
    assert Token.objects.filter(usuario=user).count() == 0


@pytest.mark.django_db
def test_admin_login_token_expirado_y_revocado(db):
    user = Usuario.objects.create_user(
        username="admin_exp",
        password="pass1234!",
        email="exp@test.com",
        is_staff=True,
    )
    client = APIClient()
    res = _post_login(client, "admin_exp")
    assert res.status_code == 200
    token_key = res.data["data"]["token"]

    # revocar borrando token (mecanismo actual)
    token_obj = Token.objects.get(usuario=user)
    token_obj.delete()

    client2 = APIClient()
    client2.credentials(HTTP_AUTHORIZATION=f"Token {token_key}")
    me = client2.get("/api/v1/auth/me/")
    assert me.status_code == 401


@pytest.mark.django_db
def test_admin_login_csrf_endpoint_disponible():
    client = APIClient()
    res = client.get("/api/v1/auth/csrf/")
    assert res.status_code == 200
    assert "csrfToken" in res.data["data"]


@pytest.mark.django_db
def test_login_general_sigue_funcionando(usuario_cliente):
    client = APIClient()
    res = client.post(
        "/api/v1/auth/login/",
        {"username": "cliente_test", "password": "pass1234!"},
        format="json",
    )
    assert res.status_code == 200
    assert res.data["data"]["usuario"]["username"] == "cliente_test"
    assert "token" in res.data["data"]

@pytest.mark.django_db
def test_admin_login_token_expira_según_mecanismo_actual(db):
    from django.utils import timezone
    from datetime import timedelta

    user = Usuario.objects.create_user(
        username="admin_expira",
        password="pass1234!",
        email="expira@test.com",
        is_staff=True,
    )
    client = APIClient()
    res = _post_login(client, "admin_expira")
    assert res.status_code == 200
    token_key = res.data["data"]["token"]

    token_obj = Token.objects.get(usuario=user)
    token_obj.expira_en = timezone.now() - timedelta(minutes=1)
    token_obj.save(update_fields=["expira_en"])

    client2 = APIClient()
    client2.credentials(HTTP_AUTHORIZATION=f"Token {token_key}")
    me = client2.get("/api/v1/auth/me/")
    assert me.status_code == 401


@pytest.mark.django_db
def test_admin_login_crea_sesion_para_csrf(db):
    Usuario.objects.create_user(
        username="admin_csrf",
        password="pass1234!",
        email="csrf@test.com",
        is_staff=True,
    )
    client = APIClient()
    # obtiene csrf cookie
    csrf = client.get("/api/v1/auth/csrf/")
    assert csrf.status_code == 200
    token = csrf.data["data"]["csrfToken"]
    assert token

    res = _post_login(client, "admin_csrf")
    assert res.status_code == 200

    # la sesión queda autenticada (mecanismo de sesión/cookie)
    me = client.get("/api/v1/auth/me/")
    assert me.status_code == 200
    assert me.data["data"]["username"] == "admin_csrf"
