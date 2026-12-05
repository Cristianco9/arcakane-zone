import pytest
from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APIClient

from analitica.models import EventoNavegacion, TipoEventoNavegacion, anonimizar_ip


@pytest.fixture(autouse=True)
def limpiar_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_registra_eventos_validos_con_consentimiento(usuario_cliente):
    client = APIClient()
    payload = {
        "consentimiento": True,
        "sesion_anonima": "sess-12345678",
        "eventos": [
            {"tipo": "visita_inicio", "ruta": "/", "metadata": {"origen": "home"}},
            {"tipo": "consulta_catalogo", "ruta": "/catalogo", "metadata": {"pagina": 1}},
            {"tipo": "busqueda", "ruta": "/catalogo?q=x", "metadata": {"resultados": 3}},
        ],
    }

    res = client.post("/api/v1/analitica/eventos/", payload, format="json")

    assert res.status_code == 201
    assert res.data["data"]["registrados"] == 3
    assert EventoNavegacion.objects.count() == 3
    ev = EventoNavegacion.objects.get(tipo="visita_inicio")
    assert ev.sesion_anonima == "sess-12345678"
    assert ev.usuario is None
    assert ev.ruta == "/"
    assert ev.metadata == {"origen": "home"}
    # no guarda IP completa
    assert ev.ip_anonimizada != ""
    assert "." not in ev.ip_anonimizada
    assert ":" not in ev.ip_anonimizada


@pytest.mark.django_db
def test_asocia_usuario_autenticado_solo_cuando_hay_consentimiento(usuario_cliente):
    client = APIClient()
    client.force_authenticate(user=usuario_cliente)
    payload = {
        "consentimiento": True,
        "sesion_anonima": "sess-auth-1234",
        "eventos": [{"tipo": "agregado_carrito", "ruta": "/carrito", "metadata": {"videojuego_id": 1}}],
    }

    res = client.post("/api/v1/analitica/eventos/", payload, format="json")

    assert res.status_code == 201
    ev = EventoNavegacion.objects.get()
    assert ev.usuario_id == usuario_cliente.id
    assert ev.metadata == {"videojuego_id": 1}


@pytest.mark.django_db
def test_sin_consentimiento_no_persiste_eventos():
    client = APIClient()
    payload = {
        "consentimiento": False,
        "sesion_anonima": "sess-12345678",
        "eventos": [{"tipo": "visita_inicio", "ruta": "/"}],
    }

    res = client.post("/api/v1/analitica/eventos/", payload, format="json")

    assert res.status_code == 200
    assert res.data["data"]["registrados"] == 0
    assert EventoNavegacion.objects.count() == 0


@pytest.mark.django_db
def test_rechaza_tipo_evento_invalido():
    client = APIClient()
    payload = {
        "consentimiento": True,
        "sesion_anonima": "sess-12345678",
        "eventos": [{"tipo": "evento_hacker", "ruta": "/"}],
    }

    res = client.post("/api/v1/analitica/eventos/", payload, format="json")

    assert res.status_code == 400
    assert EventoNavegacion.objects.count() == 0


@pytest.mark.django_db
def test_rechaza_payload_malformado_y_filtra_metadata_sensible():
    client = APIClient()
    # ruta absoluta no permitida
    res = client.post(
        "/api/v1/analitica/eventos/",
        {
            "consentimiento": True,
            "sesion_anonima": "sess-12345678",
            "eventos": [{"tipo": "visita_inicio", "ruta": "https://evil.test/robo"}],
        },
        format="json",
    )
    assert res.status_code == 400
    assert EventoNavegacion.objects.count() == 0

    # metadata sensible/inesperada se descarta; claves permitidas se conservan
    res2 = client.post(
        "/api/v1/analitica/eventos/",
        {
            "consentimiento": True,
            "sesion_anonima": "sess-12345678",
            "eventos": [
                {
                    "tipo": "busqueda",
                    "ruta": "/catalogo",
                    "metadata": {
                        "password": "secreto",
                        "token": "abc",
                        "tarjeta": "4111",
                        "videojuego_id": 7,
                        "resultados": 2,
                    },
                }
            ],
        },
        format="json",
    )
    assert res2.status_code == 201
    ev = EventoNavegacion.objects.get()
    assert ev.metadata == {"videojuego_id": 7, "resultados": 2}
    assert "password" not in ev.metadata
    assert "token" not in ev.metadata


@pytest.mark.django_db
def test_rechaza_sesion_invalida_y_lote_vacio():
    client = APIClient()
    base = {"consentimiento": True, "sesion_anonima": "short", "eventos": [{"tipo": "visita_inicio"}]}
    assert client.post("/api/v1/analitica/eventos/", base, format="json").status_code == 400

    base2 = {"consentimiento": True, "sesion_anonima": "sess-12345678", "eventos": []}
    assert client.post("/api/v1/analitica/eventos/", base2, format="json").status_code == 400


@pytest.mark.django_db
def test_limite_lote_eventos(settings):
    settings.ANALITICA_MAX_EVENTOS_LOTE = 2
    client = APIClient()
    payload = {
        "consentimiento": True,
        "sesion_anonima": "sess-12345678",
        "eventos": [
            {"tipo": "visita_inicio"},
            {"tipo": "consulta_catalogo"},
            {"tipo": "busqueda"},
        ],
    }
    res = client.post("/api/v1/analitica/eventos/", payload, format="json")
    assert res.status_code == 400
    assert EventoNavegacion.objects.count() == 0


@pytest.mark.django_db
def test_reporte_comportamiento_restringido_y_agrega(usuario_cliente, usuario_admin):
    ahora = timezone.now()
    EventoNavegacion.objects.create(
        tipo=TipoEventoNavegacion.VISITA_INICIO,
        sesion_anonima="s1-12345678",
        usuario=usuario_cliente,
        ruta="/",
        creado_en=ahora,
    )
    EventoNavegacion.objects.create(
        tipo=TipoEventoNavegacion.CONSULTA_CATALOGO,
        sesion_anonima="s1-12345678",
        ruta="/catalogo",
        creado_en=ahora,
    )
    EventoNavegacion.objects.create(
        tipo=TipoEventoNavegacion.VISITA_INICIO,
        sesion_anonima="s2-12345678",
        ruta="/",
        creado_en=ahora,
    )

    client = APIClient()

    # sin auth
    res = client.get("/api/v1/reportes/comportamiento/")
    assert res.status_code in (401, 403)

    # cliente autenticado sin rol admin
    client.force_authenticate(user=usuario_cliente)
    res = client.get("/api/v1/reportes/comportamiento/")
    assert res.status_code == 403

    # admin
    client.force_authenticate(user=usuario_admin)
    res = client.get("/api/v1/reportes/comportamiento/?dias=30")
    assert res.status_code == 200
    data = res.data["data"]
    assert data["total_eventos"] == 3
    assert data["sesiones_unicas"] == 2
    assert data["usuarios_autenticados"] == 1
    tipos = {row["tipo"]: row["total"] for row in data["por_tipo"]}
    assert tipos["visita_inicio"] == 2
    assert tipos["consulta_catalogo"] == 1
    assert len(data["por_dia"]) >= 1


@pytest.mark.django_db
def test_anonimizar_ip_no_expone_ip_completa():
    h = anonimizar_ip("192.168.1.55")
    assert h
    assert h != "192.168.1.55"
    assert len(h) == 16
    assert anonimizar_ip("192.168.1.55") == h
    assert anonimizar_ip("192.168.1.56") != h
    assert anonimizar_ip("") == ""
