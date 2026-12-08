"""Autenticación y perfil de usuario.

Se mantienen los dos mecanismos del sistema:

- Sesión/cookie de Django (el mismo que usa el sitio HTML y el admin).
- Token propio de la API, con vencimiento, para clientes desacoplados.
"""
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.middleware.csrf import get_token
from drf_spectacular.utils import extend_schema
from django.views.decorators.csrf import ensure_csrf_cookie
from django.utils.decorators import method_decorator
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from ..exceptions import respuesta_exitosa
from ..models import Token
from ..schema import (
    EJEMPLO_ERROR_400,
    EJEMPLO_ERROR_401,
    EJEMPLO_ERROR_403,
    EJEMPLO_LOGIN_REQUEST,
    EJEMPLO_LOGIN_RESPONSE,
    EJEMPLO_REGISTRO_REQUEST,
    EJEMPLO_REGISTRO_RESPONSE,
    ESQUEMA_MENSAJE,
    ESQUEMA_SESION,
    ESQUEMA_TOKEN,
    errores,
)
from ..throttling import (
    AnonimoRateThrottle,
    BloqueoLoginThrottle,
    LoginRateThrottle,
    RegistroRateThrottle,
    UsuarioRateThrottle,
    registrar_intento_fallido,
    reiniciar_intentos_login,
)
from ..utils import es_administrador

from ..serializers import (
    CambioPasswordSerializer,
    LoginSerializer,
    PerfilSerializer,
    RegistroSerializer,
    UsuarioSerializer,
)


_EJEMPLOS_ERROR = {
    400: (EJEMPLO_ERROR_400,),
    401: (EJEMPLO_ERROR_401,),
    403: (EJEMPLO_ERROR_403,),
}


def _emitir_token(usuario):
    """Devuelve los datos aditivos de un token recién emitido."""
    token, clave = Token.emitir(usuario)
    return {"token": clave, "expires_at": token.expira_en.isoformat()}


@extend_schema(
    tags=["auth"],
    summary="Registrar una cuenta nueva",
    description=(
        "Crea un usuario con rol de cliente, inicia sesión y emite un token "
        "de API con vencimiento. La misma clave puede enviarse después como "
        "`Authorization: Token <clave>`."
    ),
    request=RegistroSerializer,
    responses={201: ESQUEMA_SESION, **errores(400, 429, ejemplos=_EJEMPLOS_ERROR)},
    examples=[EJEMPLO_REGISTRO_REQUEST, EJEMPLO_REGISTRO_RESPONSE],
)
class RegistroView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegistroRateThrottle, AnonimoRateThrottle, UsuarioRateThrottle]

    def post(self, request):
        serializer = RegistroSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        usuario = serializer.save()
        login(request, usuario)
        return respuesta_exitosa(
            {
                "usuario": UsuarioSerializer(usuario, context={"request": request}).data,
                **_emitir_token(usuario),
            },
            message="Cuenta creada exitosamente.",
            status_code=status.HTTP_201_CREATED,
        )


@extend_schema(
    tags=["auth"],
    summary="Iniciar sesión y obtener token",
    description=(
        "Verifica credenciales, crea la sesión y devuelve un token de API. "
        "Tras varios fallos la ruta responde 429 con `demasiadas_solicitudes`."
    ),
    request=LoginSerializer,
    responses={200: ESQUEMA_TOKEN, **errores(400, 401, 429, ejemplos=_EJEMPLOS_ERROR)},
    examples=[EJEMPLO_LOGIN_REQUEST, EJEMPLO_LOGIN_RESPONSE],
)
class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [
        BloqueoLoginThrottle,
        LoginRateThrottle,
        AnonimoRateThrottle,
        UsuarioRateThrottle,
    ]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data["username"]
        usuario = authenticate(
            request,
            username=username,
            password=serializer.validated_data["password"],
        )
        if usuario is None or not usuario.is_active:
            # Mensaje único: no distingue usuario inexistente de contraseña mala.
            registrar_intento_fallido(request, username)
            raise AuthenticationFailed("Usuario o contraseña incorrectos.")

        reiniciar_intentos_login(request, username)
        login(request, usuario)
        return respuesta_exitosa(
            {
                "usuario": UsuarioSerializer(usuario, context={"request": request}).data,
                **_emitir_token(usuario),
            },
            message="Sesión iniciada correctamente.",
        )


@extend_schema(
    tags=["auth"],
    summary="Iniciar sesion administrativa",
    description=(
        "Autentica exclusivamente cuentas administrativas activas (rol administrador, "
        "is_staff o is_superuser). Reutiliza el mismo mecanismo de credenciales, token "
        "con vencimiento, sesion/cookie, throttling y bloqueo por intentos fallidos "
        "del login general. No revela si la cuenta existe o si tiene privilegios."
    ),
    request=LoginSerializer,
    responses={200: ESQUEMA_TOKEN, **errores(400, 401, 429, ejemplos=_EJEMPLOS_ERROR)},
    examples=[EJEMPLO_LOGIN_REQUEST, EJEMPLO_LOGIN_RESPONSE],
)
class AdminLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [
        BloqueoLoginThrottle,
        LoginRateThrottle,
        AnonimoRateThrottle,
        UsuarioRateThrottle,
    ]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data["username"]
        usuario = authenticate(
            request,
            username=username,
            password=serializer.validated_data["password"],
        )
        # Mensaje unico: no distingue credenciales invalidas, cuenta inactiva
        # ni ausencia de privilegios administrativos.
        if usuario is None or not usuario.is_active or not es_administrador(usuario):
            registrar_intento_fallido(request, username)
            raise AuthenticationFailed("Usuario o contraseña incorrectos.")

        reiniciar_intentos_login(request, username)
        login(request, usuario)
        return respuesta_exitosa(
            {
                "usuario": UsuarioSerializer(usuario, context={"request": request}).data,
                **_emitir_token(usuario),
            },
            message="Sesión iniciada correctamente.",
        )


@extend_schema(
    tags=["auth"],
    summary="Cerrar sesión actual",
    description="Revoca el token usado en la petición y cierra la sesión/cookie.",
    request=None,
    responses={200: ESQUEMA_MENSAJE, **errores(401, 403, ejemplos=_EJEMPLOS_ERROR)},
)
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # Revoca solo el token usado en esta petición; no los demás.
        if isinstance(request.auth, Token):
            request.auth.delete()
        logout(request)
        return respuesta_exitosa(message="Sesión cerrada correctamente.")


@extend_schema(
    tags=["auth"],
    summary="Renovar el token de API",
    description="Elimina el token vigente y emite uno nuevo con `expires_at` actualizado.",
    request=None,
    responses={200: ESQUEMA_TOKEN, **errores(400, 401, ejemplos=_EJEMPLOS_ERROR)},
)
class TokenRefreshView(APIView):
    """Rota el token vigente usado en la petición."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not isinstance(request.auth, Token):
            # El usuario ya está autenticado (sesión/cookie): lo que falta es
            # un token de API que poder rotar, así que es un error de solicitud.
            raise ValidationError(
                "Se requiere un token de API vigente para renovarlo."
            )
        request.auth.delete()
        return respuesta_exitosa(
            _emitir_token(request.user), message="Token renovado correctamente."
        )


@extend_schema(
    tags=["auth"],
    summary="Cerrar todas las sesiones",
    description="Revoca todos los tokens del usuario y cierra la sesión actual.",
    request=None,
    responses={200: ESQUEMA_MENSAJE, **errores(401, ejemplos=_EJEMPLOS_ERROR)},
)
class LogoutAllView(APIView):
    """Revoca todos los tokens del usuario, en cualquier dispositivo."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(usuario=request.user).delete()
        logout(request)
        return respuesta_exitosa(
            message="Sesiones cerradas en todos los dispositivos."
        )


@extend_schema(
    tags=["auth"],
    summary="Obtener cookie CSRF",
    description=(
        "Devuelve el token CSRF y fija la cookie `csrftoken` para clientes que "
        "autentican con sesión."
    ),
    responses={
        200: {
            "type": "object",
            "properties": {"csrfToken": {"type": "string"}},
        }
    },
)
@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Entrega la cookie ``csrftoken`` para clientes que usan sesión."""

    permission_classes = [AllowAny]

    def get(self, request):
        return respuesta_exitosa({"csrfToken": get_token(request)})


@extend_schema(
    tags=["auth"],
    summary="Consultar y editar el perfil propio",
    description=(
        "GET devuelve el perfil; PUT y PATCH lo actualizan. `username`, `rol`, "
        "`rol_nombre`, `roles` y `date_joined` son de solo lectura."
    ),
    request=PerfilSerializer,
    responses={200: PerfilSerializer, **errores(400, 401, ejemplos=_EJEMPLOS_ERROR)},
)
class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return respuesta_exitosa(
            PerfilSerializer(request.user, context={"request": request}).data
        )

    def patch(self, request):
        serializer = PerfilSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return respuesta_exitosa(
            serializer.data, message="Perfil actualizado correctamente."
        )

    def put(self, request):
        serializer = PerfilSerializer(
            request.user, data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return respuesta_exitosa(
            serializer.data, message="Perfil actualizado correctamente."
        )


@extend_schema(
    tags=["auth"],
    summary="Cambiar la contraseña propia",
    description=(
        "Valida la contraseña actual y las reglas de complejidad, y mantiene "
        "la sesión activa después del cambio."
    ),
    request=CambioPasswordSerializer,
    responses={200: ESQUEMA_MENSAJE, **errores(400, 401, ejemplos=_EJEMPLOS_ERROR)},
)
class CambioPasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = CambioPasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        update_session_auth_hash(request, request.user)
        return respuesta_exitosa(message="Contraseña actualizada correctamente.")
