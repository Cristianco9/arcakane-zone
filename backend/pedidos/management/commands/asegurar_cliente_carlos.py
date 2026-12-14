import sys
from getpass import getpass

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from catalogo.models import OfertaVideojuego
from cuentas.models import Rol, Usuario
from pedidos.models import Pedido
from pedidos.services import agregar_o_incrementar, confirmar_pedido


class Command(BaseCommand):
    help = "Prepara la cuenta local de Carlos con al menos dos pedidos confirmados o pagados."

    def add_arguments(self, parser):
        parser.add_argument("--password-stdin", action="store_true")

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("La cuenta de demostración solo se prepara en desarrollo.")
        password = sys.stdin.readline().rstrip("\r\n") if options["password_stdin"] else getpass("Contraseña para Carlos: ")
        if not password or len(password) > 128:
            raise CommandError("La contraseña debe contener entre 1 y 128 caracteres.")
        pedidos = self.preparar(password)
        self.stdout.write(self.style.SUCCESS(f"Carlos tiene {pedidos} pedidos confirmados o pagados."))

    @transaction.atomic
    def preparar(self, password):
        rol = Rol.objects.select_for_update().get(codigo="cliente")
        email = "carlos.checkout@example.test"
        cliente = Usuario.objects.select_for_update().filter(username__iexact="carlos").first()
        if cliente is None:
            cliente = Usuario.objects.create_user(
                username="carlos", email=email, first_name="Carlos", password=password,
            )
        elif cliente.username != "carlos" or cliente.email != email or cliente.is_staff or cliente.is_superuser:
            raise CommandError("El nombre carlos ya pertenece a otra cuenta.")
        elif not cliente.check_password(password):
            cliente.set_password(password)
            cliente.save(update_fields=["password"])

        cliente.roles.add(rol)
        pedidos = Pedido.objects.filter(cliente=cliente)
        realizados = pedidos.filter(estado_id__in=("confirmado", "pagado")).count()
        if realizados < 2 and pedidos.filter(estado_id="pendiente", detalles__isnull=False).exists():
            raise CommandError("Carlos tiene un carrito activo con productos. Termina ese pedido primero.")

        ofertas = OfertaVideojuego.objects.publicadas().filter(
            videojuego__activo=True, stock__gt=0, precio_vigente__gt=0,
        ).order_by("-stock", "pk")
        for _ in range(realizados, 2):
            oferta = ofertas.first()
            if oferta is None:
                raise CommandError("Carga el catálogo con existencias antes de preparar a Carlos.")
            ok, mensaje = agregar_o_incrementar(cliente, oferta.pk)
            if not ok:
                raise CommandError(mensaje)
            confirmar_pedido(cliente)
        return max(realizados, 2)
