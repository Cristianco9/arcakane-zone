import re
from urllib.parse import urlsplit

import pytest
from django.urls import reverse

from cuentas.models import Usuario


@pytest.mark.django_db
def test_recuperacion_web_cambia_la_contrasena_con_el_enlace_del_correo(client, mailoutbox):
    usuario = Usuario.objects.create_user(
        username="cliente_recuperacion",
        email="recuperacion@example.com",
        password="ClaveInicial!637",
    )

    respuesta = client.post(reverse("password_reset"), {"email": usuario.email})

    assert respuesta.url == reverse("password_reset_done")
    assert len(mailoutbox) == 1
    enlace = re.search(r"https?://[^\s]+/cuentas/reset/[^\s]+/", mailoutbox[0].body)
    assert enlace
    formulario = client.get(urlsplit(enlace.group()).path)
    assert formulario.status_code == 302
    nueva = "OtraClave!648"
    confirmacion = client.post(formulario.url, {"new_password1": nueva, "new_password2": nueva})

    assert confirmacion.url == reverse("password_reset_complete")
    usuario.refresh_from_db()
    assert usuario.check_password(nueva)
