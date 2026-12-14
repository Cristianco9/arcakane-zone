from django.db import migrations


def sembrar(apps, schema_editor):
    EstadoPedido = apps.get_model("pedidos", "EstadoPedido")
    EstadoPedido.objects.get_or_create(
        codigo="confirmado",
        defaults={"nombre": "Confirmado", "descripcion": "Pedido confirmado por el cliente."},
    )


def deshacer(apps, schema_editor):
    EstadoPedido = apps.get_model("pedidos", "EstadoPedido")
    Pedido = apps.get_model("pedidos", "Pedido")
    if Pedido.objects.filter(estado_id="confirmado").exists():
        return
    EstadoPedido.objects.filter(codigo="confirmado").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("pedidos", "0010_historialestado_backfill"),
    ]

    operations = [
        migrations.RunPython(sembrar, deshacer),
    ]
