from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from catalogo.models import OfertaVideojuego
from cuentas.models import Rol, Usuario
from pedidos.services import agregar_o_incrementar, confirmar_pedido

CLIENTES = (
    ("Ana", "Torres"),
    ("Mateo", "Rojas"),
    ("Valentina", "Gómez"),
    ("Santiago", "Vargas"),
    ("Isabella", "Ruiz"),
    ("Nicolás", "Castro"),
    ("Camila", "Moreno"),
    ("Daniel", "Silva"),
    ("Lucía", "Herrera"),
    ("Felipe", "Navarro"),
)
COMPRAS_POR_CLIENTE = 3


class Command(BaseCommand):
    help = "Crea clientes y compras de demostración para los reportes de desarrollo."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            self.stdout.write("La carga de ventas de demostración solo se ejecuta en desarrollo.")
            return

        clientes, compras = self.poblar()
        self.stdout.write(self.style.SUCCESS(f"Demostración: {clientes} clientes y {compras} compras nuevas."))

    @transaction.atomic
    def poblar(self):
        # Serializa las ejecuciones del comando antes de crear cuentas o tocar inventario.
        rol_cliente = Rol.objects.select_for_update().get(codigo="cliente")
        ofertas = OfertaVideojuego.objects.publicadas().filter(
            videojuego__activo=True, stock__gt=0, precio_vigente__gt=0,
        ).order_by("-stock", "pk")
        usadas = set()
        creados = 0

        for numero, (nombre, apellido) in enumerate(CLIENTES, start=1):
            username = f"demo-az17-{numero:02d}"
            email = f"{username}@example.test"
            cliente, creado = Usuario.objects.get_or_create(
                username=username,
                defaults={
                    "first_name": nombre,
                    "last_name": apellido,
                    "email": email,
                    "password": make_password(None),
                },
            )
            if not creado:
                if cliente.email != email:
                    raise CommandError(f"El usuario {username} ya pertenece a otra cuenta.")
                continue

            cliente.roles.add(rol_cliente)
            for _ in range(COMPRAS_POR_CLIENTE):
                oferta = ofertas.exclude(pk__in=usadas).first()
                if oferta is None:
                    usadas.clear()
                    oferta = ofertas.first()
                if oferta is None:
                    raise CommandError("El catálogo no tiene stock suficiente para las compras de demostración.")

                ok, mensaje = agregar_o_incrementar(cliente, oferta.pk)
                if not ok:
                    raise CommandError(mensaje)
                confirmar_pedido(cliente)
                usadas.add(oferta.pk)

            creados += 1

        return creados, creados * COMPRAS_POR_CLIENTE
