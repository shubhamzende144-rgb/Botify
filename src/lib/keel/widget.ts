export type WidgetPosition = "left" | "right";
export type WidgetTheme = "light" | "dark";
export type WidgetIcon = "chat" | "help" | "message";

export type WidgetLook = {
  welcome: string;
  logoUrl: string;
  position: WidgetPosition;
  theme: WidgetTheme;
  icon: WidgetIcon;
  width: number;
  height: number;
};

export const defaultWidget = (): WidgetLook => ({
  welcome: "",
  logoUrl: "",
  position: "right",
  theme: "light",
  icon: "chat",
  width: 380,
  height: 560,
});

const HEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeWidget(row: Partial<WidgetLook> | null | undefined): WidgetLook {
  const base = defaultWidget();
  if (!row) return base;
  const position = row.position === "left" ? "left" : "right";
  const theme = row.theme === "dark" ? "dark" : "light";
  const icon = row.icon === "help" || row.icon === "message" ? row.icon : "chat";
  const width = clamp(Number(row.width), 300, 440, base.width);
  const height = clamp(Number(row.height), 420, 680, base.height);
  return {
    welcome: String(row.welcome ?? "").trim().slice(0, 160),
    logoUrl: safeLogo(String(row.logoUrl ?? "")),
    position,
    theme,
    icon,
    width,
    height,
  };
}

export function embedSnippet(origin: string, publicId: string): string {
  const src = `${origin.replace(/\/$/, "")}/widget.js`;
  return `<script\n  src="${src}"\n  data-bot-id="${publicId}"\n  async>\n</script>`;
}

export function hostAllowed(input: {
  allowAll: boolean;
  domains: string[];
  originHost: string | null;
  appHost: string;
}): boolean {
  if (input.allowAll) return true;
  const originHost = input.originHost?.toLowerCase() ?? null;
  if (!originHost) return false;
  if (originHost === input.appHost.toLowerCase()) return true;
  return input.domains.some((domain) => domainMatches(originHost, domain));
}

export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

function domainMatches(originHost: string, domain: string): boolean {
  const host = originHost.toLowerCase();
  const rule = domain.toLowerCase();
  if (host === rule) return true;
  if (rule.includes(":")) return false;
  return host.replace(/:\d+$/, "") === rule;
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function safeLogo(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return url.toString().slice(0, 400);
  } catch {
    return "";
  }
}
