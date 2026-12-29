"""Consistent HTTP and validation error responses."""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class DomainError(Exception):
    """An expected business-rule failure."""

    def __init__(self, status_code: int, code: str, message: str, field: str | None = None) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message
        self.field = field


def register_exception_handlers(app: FastAPI) -> None:
    """Install consistent domain and validation handlers."""

    @app.exception_handler(DomainError)
    async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.message, "field": exc.field}},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = exc.errors()
        first = errors[0] if errors else {}
        loc = first.get("loc", [])
        field = str(loc[-1]) if loc and loc[-1] != "body" else None
        message = "A required field is missing." if first.get("type") == "missing" else "The submitted value is invalid."
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "validation_error", "message": message, "field": field}},
        )
