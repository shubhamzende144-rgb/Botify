function decode(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&/gi, "&")
    .replace(/</gi, "<")
    .replace(/>/gi, ">")
    .replace(/"/gi, '"')
    .replace(/&#39;|'/gi, "'")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number(n);
      return code > 31 && code < 127 ? String.fromCharCode(code) : " ";
    });
}

export function htmlToText(html: string): { title: string; text: string; links: string[] } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decode((titleMatch?.[1] ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ");
  const links = [...stripped.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)].map((m) => m[1] ?? "");
  const text = decode(stripped.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return { title, text, links };
}

export function isPathDisallowed(robots: string, path: string): boolean {
  const lines = robots.split(/\n/);
  let applies = false;
  let sawStar = false;
  const rules: { allow: boolean; prefix: string }[] = [];
  for (const raw of lines) {
    const line = raw.split("#")[0]?.trim() ?? "";
    if (!line) continue;
    const ua = line.match(/^user-agent:\s*(.+)$/i);
    if (ua) {
      const agent = ua[1]?.trim() ?? "";
      applies = agent === "*";
      if (applies) sawStar = true;
      continue;
    }
    if (!applies) continue;
    const dis = line.match(/^disallow:\s*(.*)$/i);
    const allow = line.match(/^allow:\s*(.*)$/i);
    if (dis) rules.push({ allow: false, prefix: (dis[1] ?? "").trim() });
    if (allow) rules.push({ allow: true, prefix: (allow[1] ?? "").trim() });
  }
  if (!sawStar) return false;
  let best: { allow: boolean; len: number } | null = null;
  for (const rule of rules) {
    if (!rule.prefix) continue;
    if (path.startsWith(rule.prefix) && (!best || rule.prefix.length >= best.len)) {
      best = { allow: rule.allow, len: rule.prefix.length };
    }
  }
  return best ? !best.allow : false;
}

export function sitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)]
    .map((m) => (m[1] ?? "").trim())
    .filter(Boolean);
}
