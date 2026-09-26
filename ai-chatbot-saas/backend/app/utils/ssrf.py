"""Block requests to local, private, and metadata addresses."""

from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlparse

from app.core.exceptions import AppError


def _is_blocked_ip(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value)
    except ValueError:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def assert_public_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise AppError("invalid_url", "Only public http(s) URLs are allowed")
    host = parsed.hostname.lower().rstrip(".")
    if host in {"localhost", "metadata.google.internal"} or host.endswith(".local") or host.endswith(".internal"):
        raise AppError("ssrf_blocked", "That host is not allowed")
    port = parsed.port
    if port not in (None, 80, 443):
        raise AppError("ssrf_blocked", "Only ports 80 and 443 are allowed")
    if parsed.username or parsed.password:
        raise AppError("invalid_url", "URLs must not include credentials")
    try:
        addresses = {item[4][0] for item in socket.getaddrinfo(host, port or 80)}
    except socket.gaierror as exc:
        raise AppError("invalid_url", "Could not resolve that host") from exc
    if not addresses or any(_is_blocked_ip(addr) for addr in addresses):
        raise AppError("ssrf_blocked", "That address is not allowed")
    return parsed.geturl()


def is_blocked_ip(value: str) -> bool:
    return _is_blocked_ip(value)
