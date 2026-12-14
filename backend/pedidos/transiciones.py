"""Matriz única de transiciones de estado del pedido (AZ-S1-17 / AZ-S2-BE-13).

Los datos de este módulo replican la tabla «Pedido» del ADR
``docs/adr_az-s1-17-estados-catalogo.md``. Un único lugar define qué cambio es
válido y quién puede dispararlo:

* ``manual``: acción administrativa o del cliente (API/callbacks humanos).
* ``sistema``: reservada al flujo automático de pago; un ``POST`` administrativo
  que intente una de estas transiciones recibe ``409 transicion_no_permitida``.

No hay estados en código: los códigos son los del catálogo ``EstadoPedido``.
"""
from dataclasses import dataclass

MANUAL = "manual"
SISTEMA = "sistema"

# Actores de la transición: ``manual`` exige un usuario; ``sistema`` no.
ORIGEN_MANUAL = MANUAL
ORIGEN_SISTEMA = SISTEMA


@dataclass(frozen=True)
class Transicion:
    """Una fila de la matriz documentada."""

    desde: str
    hacia: str
    disparador: str
    tipo: str
    implementada: bool = True
    reembolsar_y_reponer: bool = False

    def como_dict(self) -> dict:
        """Vista serializable para los detalles del error 409."""
        return {
            "desde": self.desde,
            "hacia": self.hacia,
            "disparador": self.disparador,
            "tipo": self.tipo,
        }


# Orden y texto iguales a la tabla del ADR; la prueba del contrato los compara.
TRANSICIONES: tuple[Transicion, ...] = (
    Transicion("pendiente", "confirmado", "Confirmación del pedido por el cliente.", MANUAL),
    Transicion("pendiente", "cancelado", "Cancelación del cliente.", MANUAL),
    Transicion(
        "confirmado",
        "cancelado",
        "Cancelación administrativa (reembolso y reposición).",
        MANUAL,
        reembolsar_y_reponer=True,
    ),
    # Compatibilidad histórica: pedidos pagados antes de AZ-S3-BE-02.
    Transicion("pendiente", "pagado", "Pago aprobado (flujo legado).", SISTEMA),
    Transicion(
        "pagado",
        "cancelado",
        "Cancelación administrativa (reembolso y reposición).",
        MANUAL,
        reembolsar_y_reponer=True,
    ),
)

TRANSICIONES_POR_ORIGEN: dict[str, tuple[Transicion, ...]] = {}
for _transicion in TRANSICIONES:
    TRANSICIONES_POR_ORIGEN[_transicion.desde] = (
        TRANSICIONES_POR_ORIGEN.get(_transicion.desde, ()) + (_transicion,)
    )


def transicion_para(desde: str, hacia: str) -> Transicion | None:
    """Devuelve la fila de la matriz o ``None`` si no está documentada."""
    return next(
        (
            t
            for t in TRANSICIONES_POR_ORIGEN.get(desde, ())
            if t.hacia == hacia
        ),
        None,
    )


def codigos_permitidos_desde(desde: str) -> list[str]:
    """Destinos posibles desde un estado (para los detalles del error 409)."""
    return [t.hacia for t in TRANSICIONES_POR_ORIGEN.get(desde, ())]


def matriz_como_datos() -> list[dict]:
    """Matriz completa, útil para depurar el contrato desde el frontend."""
    return [t.como_dict() for t in TRANSICIONES]
