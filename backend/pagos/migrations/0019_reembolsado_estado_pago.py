"""
Siembra idempotente del estado ``reembolsado`` del intento de pago (AZ-S2-BE-13).

Solo datos: no altera modelos ni esquema. El reverso aborta con un mensaje
claro si ya hay intentos que referencian el estado (la FK usa PROTECT).
"""
from django.db import migrations
from django.db.models.deletion import ProtectedError

CODIGO = "reembolsado"
NOMBRE = "Reembolsado"


def sembrar(apps, schema_editor):
    EstadoIntentoPago = apps.get_model("pagos", "EstadoIntentoPago")
    EstadoIntentoPago.objects.get_or_create(
        codigo=CODIGO, defaults={"nombre": NOMBRE}
    )


def deshacer(apps, schema_editor):
    EstadoIntentoPago = apps.get_model("pagos", "EstadoIntentoPago")
    IntentoPago = apps.get_model("pagos", "IntentoPago")
    db = schema_editor.connection.alias
    if IntentoPago.objects.using(db).filter(estado_id=CODIGO).exists():
        raise RuntimeError(
            "No se puede revertir el estado 'reembolsado': hay intentos de pago "
            "que lo referencian (FK PROTECT). Migra o elimina esos intentos antes."
        )
    try:
        EstadoIntentoPago.objects.using(db).filter(codigo=CODIGO).delete()
    except ProtectedError as exc:
        tablas = sorted({obj._meta.db_table for obj in exc.protected_objects})
        raise RuntimeError(
            "No se puede eliminar el estado 'reembolsado': hay filas que lo "
            f"referencian ({', '.join(tablas)})."
        ) from exc


class Migration(migrations.Migration):

    dependencies = [
        ("pagos", "0018_venta_intento_definitivo"),
    ]

    operations = [
        migrations.RunPython(sembrar, reverse_code=deshacer),
    ]
