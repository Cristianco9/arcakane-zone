from django.apps import apps
from django.core.management.base import BaseCommand

from cuentas.admin_local import asegurar_admin_local


class Command(BaseCommand):
    help = "Crea la cuenta local inicial cuando está habilitada y todavía no existe."

    def handle(self, *args, **options):
        asegurar_admin_local(apps)
