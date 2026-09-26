"""Application errors mapped to stable JSON responses."""


class AppError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        self.code = code
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class UnauthorizedError(AppError):
    def __init__(self, message: str = "Authentication required"):
        super().__init__("unauthorized", message, 401)


class ForbiddenError(AppError):
    def __init__(self, message: str = "You do not have access to this resource"):
        super().__init__("forbidden", message, 403)


class NotFoundError(AppError):
    def __init__(self, message: str = "Not found"):
        super().__init__("not_found", message, 404)


class RateLimitedError(AppError):
    def __init__(self, message: str = "Too many requests"):
        super().__init__("rate_limited", message, 429)
