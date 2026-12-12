from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("pedidos", "0015_checkout_colombia")]

    operations = [
        migrations.RenameField(
            model_name="checkoutdetails",
            old_name="card_brand",
            new_name="payment_brand",
        ),
    ]
