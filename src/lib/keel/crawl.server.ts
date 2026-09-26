import { AppError } from "./errors";
import { htmlToText, isPathDisallowed, sitemapLocs } from "./html";
import { assertResolvedHost } from "./net.server";
import { assertPublicUrl, normalizeUrl } from "./ssrf";

const MAX_BYTES = 700_000;

export async function fetchPublic(raw: string, timeoutMs = 8000): Promise<{
  url: string;
  status: number;
  contentType: string;
  body: string;
}> {
  let current = assertPublicUrl(raw);
  for (let hop = 0; hop < 3; hop += 1) {
    await assertResolvedHost(current.hostname);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(current.toString(), {
        redirect: "manual",
        signal: ctrl.signal,
        headers: {
          "user-agent": "KeelBot/1.0 (public website knowledge indexer)",
          accept: "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9",
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) throw new AppError("The site redirected without a destination");
        current = assertPublicUrl(new URL(loc, current).toString());
        continue;
      }
      const contentType = res.headers.get("content-type") ?? "";
      const advertised = Number(res.headers.get("content-length") ?? "0");
      if (advertised > MAX_BYTES) throw new AppError("That page is too large");
      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_BYTES) throw new AppError("That page is too large");
      return {
        url: normalizeUrl(current.toString()),
        status: res.status,
        contentType,
        body: new TextDecoder("utf-8", { fatal: false }).decode(buf),
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new AppError("The site took too long to respond");
      }
      throw new AppError("Could not fetch that URL");
    } finally {
      clearTimeout(timer);
    }
  }
  throw new AppError("Too many redirects");
}

export async function crawlSite(startRaw: string, depth: number, maxPages: number): Promise<{
  pages: { url: string; title: string; text: string }[];
  notes: string[];
}> {
  let root: URL;
  try {
    root = assertPublicUrl(startRaw);
  } catch (error) {
    throw new AppError(error instanceof Error ? error.message : "That URL is not allowed");
  }
  const origin = root.origin;
  const max = Math.min(12, Math.max(1, maxPages));
  const maxDepth = Math.min(2, Math.max(0, depth));
  const notes: string[] = [];
  let robots = "";
  try {
    const robotsPage = await fetchPublic(new URL("/robots.txt", origin).toString(), 5000);
    if (robotsPage.status === 200) robots = robotsPage.body.slice(0, 100_000);
  } catch {
    notes.push("robots.txt could not be read; public pages were still considered");
  }

  const queue: { url: string; depth: number }[] = [{ url: normalizeUrl(root.toString()), depth: 0 }];
  if (maxDepth > 0) {
    try {
      const sitemap = await fetchPublic(new URL("/sitemap.xml", origin).toString(), 5000);
      if (sitemap.status === 200) {
        for (const loc of sitemapLocs(sitemap.body).slice(0, max * 2)) {
          try {
            const next = assertPublicUrl(loc);
            if (next.origin === origin) queue.push({ url: normalizeUrl(next.toString()), depth: 1 });
          } catch {
            /* skip foreign or unsafe locs */
          }
        }
      }
    } catch {
      /* sitemap is optional */
    }
  }

  const seen = new Set<string>();
  const pages: { url: string; title: string; text: string }[] = [];
  while (queue.length && pages.length < max && seen.size < max * 4) {
    const item = queue.shift();
    if (!item || seen.has(item.url)) continue;
    seen.add(item.url);
    const path = new URL(item.url).pathname || "/";
    if (robots && isPathDisallowed(robots, path)) {
      notes.push(`Skipped ${path} because robots.txt disallows it`);
      continue;
    }
    try {
      const page = await fetchPublic(item.url);
      if (page.status >= 400) {
        notes.push(`${path} returned ${page.status}`);
        continue;
      }
      const type = page.contentType.toLowerCase();
      if (type && !/html|text\/plain|xml/.test(type)) {
        notes.push(`${path} was not an HTML page`);
        continue;
      }
      const parsed = htmlToText(page.body);
      if (parsed.text.length < 80) {
        notes.push(`${path} did not have enough text`);
      } else {
        pages.push({
          url: page.url,
          title: parsed.title || page.url,
          text: parsed.text.slice(0, 20_000),
        });
      }
      if (item.depth < maxDepth) {
        for (const href of parsed.links) {
          try {
            const abs = new URL(href, page.url);
            if (abs.origin !== origin) continue;
            const norm = normalizeUrl(abs.toString());
            if (!seen.has(norm)) queue.push({ url: norm, depth: item.depth + 1 });
          } catch {
            /* ignore bad hrefs */
          }
        }
      }
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "A page could not be fetched");
    }
  }
  return { pages, notes: notes.slice(0, 12) };
}
