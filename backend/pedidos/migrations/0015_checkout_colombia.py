import csv
from pathlib import Path

import django.db.models.deletion
from django.db import migrations, models


def cargar_divipola(apps, schema_editor):
    """Fuente DANE, DIVIPOLA Códigos municipios (datos.gov.co/gdxc-w37w)."""
    Departamento = apps.get_model("pedidos", "DepartamentoColombia")
    Municipio = apps.get_model("pedidos", "MunicipioColombia")
    alias = schema_editor.connection.alias
    with Path(__file__).with_name("divipola_checkout.csv").open(encoding="utf-8", newline="") as archivo:
        filas = list(csv.DictReader(archivo))

    departamentos = {fila["departamento_codigo"]: fila["departamento"] for fila in filas}
    Departamento.objects.using(alias).bulk_create([
        Departamento(codigo=codigo, nombre=nombre) for codigo, nombre in departamentos.items()
    ])
    Municipio.objects.using(alias).bulk_create([
        Municipio(
            codigo=fila["municipio_codigo"],
            nombre=fila["municipio"],
            departamento_id=fila["departamento_codigo"],
        )
        for fila in filas
    ])


class Migration(migrations.Migration):
    dependencies = [("pedidos", "0014_invoice")]

    operations = [
        migrations.CreateModel(
            name="DepartamentoColombia",
            fields=[
                ("codigo", models.CharField(max_length=2, primary_key=True, serialize=False)),
                ("nombre", models.CharField(max_length=100, unique=True)),
            ],
            options={"ordering": ("nombre", "codigo")},
        ),
        migrations.CreateModel(
            name="MunicipioColombia",
            fields=[
                ("codigo", models.CharField(max_length=5, primary_key=True, serialize=False)),
                ("nombre", models.CharField(max_length=100)),
                ("departamento", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="municipios",
                    to="pedidos.departamentocolombia",
                )),
            ],
            options={
                "ordering": ("nombre", "codigo"),
                "constraints": [
                    models.UniqueConstraint(
                        fields=("departamento", "nombre"), name="municipio_nombre_por_departamento",
                    ),
                ],
            },
        ),
        migrations.RunPython(cargar_divipola, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="checkoutdetails",
            name="payment_method",
            field=models.CharField(max_length=32, choices=[
                ("cash_on_delivery", "Cash on delivery"),
                ("bank_transfer", "Bank transfer"),
                ("card_simulated", "Tarjeta de prueba"),
            ]),
        ),
        migrations.AddField(
            model_name="checkoutdetails",
            name="card_brand",
            field=models.CharField(max_length=10, blank=True, choices=[
                ("visa", "Visa"), ("mastercard", "Mastercard"),
            ]),
        ),
    ]
