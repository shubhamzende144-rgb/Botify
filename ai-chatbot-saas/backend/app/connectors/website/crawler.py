"""Public website crawler with robots.txt checks and injected fetching for tests."""

from __future__ import annotations

from collections import deque
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.utils.ssrf import assert_public_url


class Page:
    def __init__(self, url: str, title: str, text: str) -> None:
        self.url = url
        self.title = title
        self.text = text


def html_to_text(html: str) -> tuple[str, str, list[str]]:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    title = (soup.title.get_text(" ", strip=True) if soup.title else "")[:300]
    links = []
    for anchor in soup.find_all("a", href=True):
        links.append(anchor["href"])
    text = soup.get_text(" ", strip=True)
    return title, " ".join(text.split()), links


def _allowed(robots: RobotFileParser | None, url: str) -> bool:
    if robots is None:
        return True
    return robots.can_fetch("BotifyCrawler", url)


def _normalize(url: str) -> str:
    parsed = urlparse(url)
    path = parsed.path or "/"
    if path != "/" and path.endswith("/"):
        path = path[:-1]
    return parsed._replace(fragment="", query="", path=path).geturl()


def crawl(start_url: str, *, max_pages: int, max_depth: int, fetch=None, validate: bool = True) -> list[Page]:
    """Crawl same-site public pages. `fetch(url) -> (status, body, content_type)`."""
    start = assert_public_url(start_url) if validate else start_url
    origin = urlparse(start).netloc
    fetcher = fetch or _http_fetch
    robots = _robots(origin, start, fetcher)
    seen: set[str] = set()
    pages: list[Page] = []
    queue: deque[tuple[str, int]] = deque([(start, 0)])
    while queue and len(pages) < max_pages:
        url, depth = queue.popleft()
        normalized = _normalize(url)
        if normalized in seen:
            continue
        seen.add(normalized)
        if not _allowed(robots, url):
            continue
        try:
            checked = assert_public_url(url) if validate else url
        except AppError:
            continue
        status, body, content_type = fetcher(checked)
        if status >= 400:
            continue
        if content_type and "html" not in content_type.lower() and not body.lstrip().startswith("<"):
            continue
        title, text, links = html_to_text(body)
        if text:
            pages.append(Page(checked, title or checked, text[:20000]))
        if depth >= max_depth:
            continue
        for href in links:
            nxt = urljoin(checked, href)
            parsed = urlparse(nxt)
            if parsed.netloc != origin or parsed.scheme not in {"http", "https"}:
                continue
            if _normalize(nxt) not in seen:
                queue.append((nxt, depth + 1))
    if not pages:
        raise AppError("crawl_empty", "No public pages could be indexed from that URL")
    return pages


def _robots(origin: str, start: str, fetch) -> RobotFileParser | None:
    scheme = urlparse(start).scheme
    robots_url = f"{scheme}://{origin}/robots.txt"
    try:
        status, body, _ = fetch(robots_url)
    except Exception:
        return None
    if status >= 400:
        return None
    parser = RobotFileParser()
    parser.parse(body.splitlines())
    return parser


def _http_fetch(url: str) -> tuple[int, str, str]:
    checked = assert_public_url(url)
    timeout = get_settings().crawl_timeout_seconds
    with httpx.Client(timeout=timeout, follow_redirects=False) as client:
        response = client.get(checked, headers={"User-Agent": "BotifyCrawler/1.0"})
        if response.status_code in {301, 302, 303, 307, 308}:
            location = response.headers.get("location")
            if not location:
                return response.status_code, "", ""
            nxt = assert_public_url(urljoin(str(response.url), location))
            response = client.get(nxt, headers={"User-Agent": "BotifyCrawler/1.0"})
        content_type = response.headers.get("content-type", "")
        return response.status_code, response.text[:500_000], content_type
