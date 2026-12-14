from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from analitica.models import EventoNavegacion


class Command(BaseCommand):
    help = "Purga eventos de navegación más antiguos que ANALITICA_RETENCION_DIAS."

    def add_arguments(self, parser):
        parser.add_argument("--dias", type=int, default=None)

    def handle(self, *args, **options):
        dias = options["dias"] or getattr(settings, "ANALITICA_RETENCION_DIAS", 90)
        corte = timezone.now() - timedelta(days=dias)
        eliminados, _ = EventoNavegacion.objects.filter(creado_en__lt=corte).delete()
        self.stdout.write(self.style.SUCCESS(f"Eventos purgados: {eliminados} (retención {dias} días)"))
