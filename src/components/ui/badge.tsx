import { cn } from "@/lib/utils";

const tones = {
  neutral: "border-border text-muted-foreground",
  ok: "border-ok/40 text-ok",
  warn: "border-warn/40 text-warn",
  danger: "border-destructive/40 text-destructive",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  children: string;
  tone?: keyof typeof tones;
}) {
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full border px-2 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function statusTone(status: string): keyof typeof tones {
  if (status === "ready" || status === "active" || status === "connected") return "ok";
  if (status === "indexing" || status === "pending") return "warn";
  if (status === "error" || status === "paused") return "danger";
  return "neutral";
}
