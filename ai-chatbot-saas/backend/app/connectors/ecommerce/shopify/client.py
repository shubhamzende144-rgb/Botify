"""Shopify Admin API client. Shop host must be a myshopify.com store."""

from __future__ import annotations

from urllib.parse import urlparse

import httpx

from app.core.exceptions import AppError
from app.utils.ssrf import assert_public_url


def shop_url(shop: str, path: str) -> str:
    host = shop.strip().lower().removeprefix("https://").removeprefix("http://").strip("/")
    if not host.endswith(".myshopify.com") or "/" in host:
        raise AppError("invalid_shop", "Shop must be a your-store.myshopify.com host")
    url = f"https://{host}{path}"
    assert_public_url(url)
    return url


def fetch_products(shop: str, token: str, client: httpx.Client | None = None) -> list[dict]:
    url = shop_url(shop, "/admin/api/2024-10/products.json?limit=50")
    owns = client is None
    client = client or httpx.Client(timeout=15)
    try:
        response = client.get(url, headers={"X-Shopify-Access-Token": token})
        response.raise_for_status()
        return list(response.json().get("products") or [])
    finally:
        if owns:
            client.close()


def products_to_text(products: list[dict]) -> str:
    lines = []
    for product in products:
        title = product.get("title") or "Product"
        body = " ".join(str(product.get("body_html") or "").split())
        variants = product.get("variants") or [{}]
        variant = variants[0] if variants else {}
        lines.append(
            f"{title}. Price {variant.get('price', 'unknown')}. "
            f"Inventory {variant.get('inventory_quantity', 'unknown')}. {body}"
        )
    return "\n".join(lines)


def lookup_order(shop: str, token: str, order_number: str, email: str, client: httpx.Client | None = None) -> dict | None:
    if not order_number or not email:
        raise AppError("verification_required", "Order number and email are both required")
    url = shop_url(shop, f"/admin/api/2024-10/orders.json?status=any&name={order_number}&limit=10")
    owns = client is None
    client = client or httpx.Client(timeout=15)
    try:
        response = client.get(url, headers={"X-Shopify-Access-Token": token})
        response.raise_for_status()
        for order in response.json().get("orders") or []:
            order_email = str((order.get("email") or "")).lower()
            if order_email == email.lower() and str(order.get("name") or order.get("order_number")) in {
                order_number,
                f"#{order_number}",
            }:
                return {
                    "order_number": order.get("name"),
                    "email": order_email,
                    "financial_status": order.get("financial_status"),
                    "fulfillment_status": order.get("fulfillment_status"),
                }
        return None
    finally:
        if owns:
            client.close()


def assert_shop_host(shop: str) -> None:
    parsed = urlparse(shop if "://" in shop else f"https://{shop}")
    if parsed.hostname and parsed.hostname.endswith(".myshopify.com"):
        return
    shop_url(shop, "/")
