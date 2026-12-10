from django.db import migrations

from cuentas.admin_local import asegurar_admin_local


def crear_admin_local(apps, schema_editor):
    asegurar_admin_local(apps, usando=schema_editor.connection.alias)


class Migration(migrations.Migration):
    dependencies = [("cuentas", "0009_auditoria_cuentas")]
    operations = [migrations.RunPython(crear_admin_local, migrations.RunPython.noop)]
