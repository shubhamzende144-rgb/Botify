/** Nitro target for `vite build`. Vercel stays the default. Render opts in. */
export function nitroPreset(env = process.env) {
  const requested = String(env.NITRO_PRESET || "").trim();
  if (requested === "render-com" || requested === "node-server") return requested;
  return "vercel";
}
