"""Public identifiers that are safe to embed. They are not secrets."""

import secrets


def public_id() -> str:
    return "bot_" + secrets.token_hex(8)
