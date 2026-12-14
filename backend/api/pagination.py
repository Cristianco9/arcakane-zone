"""Paginación uniforme para todos los listados de la API."""
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class StandardResultsSetPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100

    def metadatos(self) -> dict:
        """Metadatos de paginación reutilizables por vistas personalizadas."""
        if getattr(self, "page", None) is None:
            return {}
        return {
            "count": self.page.paginator.count,
            "page": self.page.number,
            "page_size": self.get_page_size(self.request),
            "total_pages": self.page.paginator.num_pages,
            "next": self.get_next_link(),
            "previous": self.get_previous_link(),
        }

    def get_paginated_response(self, data):
        return Response(
            {
                "success": True,
                "data": data,
                "pagination": self.metadatos(),
            }
        )

    def get_paginated_response_schema(self, schema):
        """Describe la paginación real (documentación; no cambia la respuesta)."""
        return {
            "type": "object",
            "required": ["success", "data", "pagination"],
            "properties": {
                "success": {"type": "boolean", "enum": [True]},
                "data": schema,
                "pagination": {
                    "type": "object",
                    "required": [
                        "count",
                        "page",
                        "page_size",
                        "total_pages",
                        "next",
                        "previous",
                    ],
                    "properties": {
                        "count": {"type": "integer", "example": 42},
                        "page": {"type": "integer", "example": 2},
                        "page_size": {"type": "integer", "example": 20},
                        "total_pages": {"type": "integer", "example": 3},
                        "next": {
                            "type": "string",
                            "nullable": True,
                            "format": "uri",
                            "example": "http://localhost:8000/api/v1/pedidos/?page=3",
                        },
                        "previous": {
                            "type": "string",
                            "nullable": True,
                            "format": "uri",
                            "example": "http://localhost:8000/api/v1/pedidos/?page=1",
                        },
                    },
                },
            },
        }
