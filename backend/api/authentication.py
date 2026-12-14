"""Authenticate API requests using expiring opaque tokens."""
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import NotAuthenticated

from .models import Token


class ApiTokenAuthentication(BaseAuthentication):
    """Accept Bearer and preserve the legacy Token authorization scheme."""

    schemes = {b"bearer", b"token"}

    def authenticate_header(self, request):
        return "Bearer"

    def authenticate(self, request):
        cabecera = get_authorization_header(request).split()
        if not cabecera or cabecera[0].lower() not in self.schemes:
            return None
        if len(cabecera) == 1:
            raise NotAuthenticated("Falta la clave del token.")
        if len(cabecera) > 2:
            raise NotAuthenticated("Encabezado de autenticación inválido.")
        try:
            clave = cabecera[1].decode("utf-8")
        except UnicodeDecodeError as exc:
            raise NotAuthenticated("Token inválido.") from exc

        token = (
            Token.objects.select_related("usuario")
            .filter(
                key_hash=Token.hash_clave(clave),
                expira_en__gt=timezone.now(),
            )
            .first()
        )
        if token is None:
            raise NotAuthenticated("Token inválido o vencido.")
        if not token.usuario.is_active:
            raise NotAuthenticated("La cuenta está desactivada.")
        return token.usuario, token
