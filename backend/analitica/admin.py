from django.contrib import admin

from .models import EventoNavegacion


@admin.register(EventoNavegacion)
class EventoNavegacionAdmin(admin.ModelAdmin):
    list_display = ("id", "tipo", "sesion_anonima", "usuario", "ruta", "creado_en")
    list_filter = ("tipo", "creado_en")
    search_fields = ("sesion_anonima", "ruta", "usuario__email")
    readonly_fields = [f.name for f in EventoNavegacion._meta.fields]
    ordering = ("-creado_en",)
