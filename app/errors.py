from typing import Any


class ServiceError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details


def conflict(code: str, message: str, **details: Any) -> ServiceError:
    return ServiceError(409, code, message, details or None)


def missing() -> ServiceError:
    return ServiceError(404, "NOT_FOUND", "Запись не найдена.")
