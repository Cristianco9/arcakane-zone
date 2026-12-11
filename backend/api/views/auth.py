"""Token-based API sign-in, token revocation, and account profiles."""
from django.contrib.auth import authenticate
from django.contrib.auth.models import update_last_login
from drf_spectacular.utils import extend_schema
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
        "Creates a customer account and returns an expiring API token. "
        "Use the token in the Authorization header with the Bearer scheme."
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
        update_last_login(None, usuario)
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
        "Verifies credentials and returns an expiring API token. "
        "Repeated failed attempts are rate-limited."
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
        update_last_login(None, usuario)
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
        "Authenticates active administrators and returns an expiring API token. "
        "Uses the same rate limiting and login lockout as customer sign-in."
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
        update_last_login(None, usuario)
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
    description="Revokes the API token used for this request.",
    request=None,
    responses={200: ESQUEMA_MENSAJE, **errores(401, 403, ejemplos=_EJEMPLOS_ERROR)},
)
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # Revoca solo el token usado en esta petición; no los demás.
        if isinstance(request.auth, Token):
            request.auth.delete()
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
    description="Revokes all API tokens issued to the current user.",
    request=None,
    responses={200: ESQUEMA_MENSAJE, **errores(401, ejemplos=_EJEMPLOS_ERROR)},
)
class LogoutAllView(APIView):
    """Revoca todos los tokens del usuario, en cualquier dispositivo."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(usuario=request.user).delete()
        return respuesta_exitosa(
            message="Sesiones cerradas en todos los dispositivos."
        )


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
        "Validates the current password, updates it, and revokes all API tokens for the user."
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
        return respuesta_exitosa(message="Contraseña actualizada correctamente.")
