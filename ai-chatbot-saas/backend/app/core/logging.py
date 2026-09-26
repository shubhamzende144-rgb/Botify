"""Logging setup that avoids printing secrets."""

import logging


class _SecretFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage().lower()
        if "password" in message or "service_role" in message or "encryption_key" in message:
            record.msg = "redacted log line"
            record.args = ()
        return True


def configure_logging() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    logging.getLogger().addFilter(_SecretFilter())
