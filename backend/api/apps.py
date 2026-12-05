from django.apps import AppConfig


class ApiConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "api"
    verbose_name = "API REST"

    def ready(self):
        from . import signals

        signals.conectar()
        from .audit import conectar_senales_auditoria

        conectar_senales_auditoria()
