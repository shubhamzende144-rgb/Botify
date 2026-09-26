"""WooCommerce REST client. The site URL must pass SSRF checks."""

from __future__ import annotations

import httpx

from app.core.exceptions import AppError
from app.utils.ssrf import assert_public_url


def fetch_products(site_url: str, key: str, secret: str, client: httpx.Client | None = None) -> list[dict]:
    base = assert_public_url(site_url.rstrip("/"))
    url = f"{base}/wp-json/wc/v3/products?per_page=50"
    owns = client is None
    client = client or httpx.Client(timeout=15)
    try:
        response = client.get(url, auth=(key, secret))
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, list):
            raise AppError("woocommerce_error", "Unexpected product response")
        return payload
    finally:
        if owns:
            client.close()


def products_to_text(products: list[dict]) -> str:
    lines = []
    for product in products:
        lines.append(
            f"{product.get('name', 'Product')}. Price {product.get('price', 'unknown')}. "
            f"Stock {product.get('stock_status', 'unknown')}. {product.get('short_description') or ''}"
        )
    return "\n".join(lines)


def lookup_order(site_url: str, key: str, secret: str, order_number: str, email: str, client: httpx.Client | None = None) -> dict | None:
    if not order_number or not email:
        raise AppError("verification_required", "Order number and email are both required")
    base = assert_public_url(site_url.rstrip("/"))
    url = f"{base}/wp-json/wc/v3/orders?search={order_number}"
    owns = client is None
    client = client or httpx.Client(timeout=15)
    try:
        response = client.get(url, auth=(key, secret))
        response.raise_for_status()
        for order in response.json() or []:
            billing = order.get("billing") or {}
            if str(order.get("number")) == str(order_number) and str(billing.get("email", "")).lower() == email.lower():
                return {
                    "order_number": order.get("number"),
                    "status": order.get("status"),
                    "total": order.get("total"),
                    "email": billing.get("email"),
                }
        return None
    finally:
        if owns:
            client.close()
