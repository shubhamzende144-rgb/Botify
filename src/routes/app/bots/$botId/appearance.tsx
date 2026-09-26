import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { fetchBot, saveWidgetLook } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import { isHexColor } from "@/lib/keel/widget";
import type { Bot } from "@/lib/keel/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";

export const Route = createFileRoute("/app/bots/$botId/appearance")({ component: AppearancePage });

function AppearancePage() {
  const { botId } = Route.useParams();
  const [bot, setBot] = useState<Bot | null>(null);
  const [preview, setPreview] = useState(0);

  useEffect(() => {
    fetchBot({ data: { botId } }).then(setBot).catch((error: unknown) => toast.error(errText(error)));
  }, [botId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!bot) return;
    try {
      const saved = await saveWidgetLook({
        data: {
          botId: bot.id,
          accent: bot.accent,
          welcome: bot.widget.welcome,
          logoUrl: bot.widget.logoUrl,
          position: bot.widget.position,
          theme: bot.widget.theme,
          icon: bot.widget.icon,
          width: Number(bot.widget.width),
          height: Number(bot.widget.height),
        },
      });
      setBot(saved);
      setPreview((value) => value + 1);
      toast.success("Widget appearance saved");
    } catch (error) {
      toast.error(errText(error));
    }
  }

  if (!bot) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;
  const readOnly = bot.role === "member";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <form className="grid gap-4" onSubmit={onSubmit}>
        <div className="space-y-2">
          <Label htmlFor="accent">Brand color</Label>
          <div className="flex gap-2">
            <input
              aria-label="Brand color picker"
              type="color"
              value={isHexColor(bot.accent) ? bot.accent : "#111111"}
              onChange={(event) => setBot({ ...bot, accent: event.target.value })}
              className="h-11 w-14 shrink-0 cursor-pointer rounded-sm border border-border bg-background p-1"
            />
            <Input id="accent" value={bot.accent} onChange={(event) => setBot({ ...bot, accent: event.target.value })} />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="welcome">Welcome line</Label>
          <Input
            id="welcome"
            value={bot.widget.welcome}
            onChange={(event) => setBot({ ...bot, widget: { ...bot.widget, welcome: event.target.value } })}
            placeholder="We usually reply in a few minutes"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="logo">Logo URL</Label>
          <Input
            id="logo"
            value={bot.widget.logoUrl}
            onChange={(event) => setBot({ ...bot, widget: { ...bot.widget, logoUrl: event.target.value } })}
            placeholder="https://example.com/logo.png"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Position</Label>
            <Select
              value={bot.widget.position}
              onChange={(event) => setBot({ ...bot, widget: { ...bot.widget, position: event.target.value === "left" ? "left" : "right" } })}
            >
              <option value="right">Bottom right</option>
              <option value="left">Bottom left</option>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Theme</Label>
            <Select
              value={bot.widget.theme}
              onChange={(event) => setBot({ ...bot, widget: { ...bot.widget, theme: event.target.value === "dark" ? "dark" : "light" } })}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Button icon</Label>
            <Select
              value={bot.widget.icon}
              onChange={(event) =>
                setBot({
                  ...bot,
                  widget: {
                    ...bot.widget,
                    icon: event.target.value === "help" || event.target.value === "message" ? event.target.value : "chat",
                  },
                })
              }
            >
              <option value="chat">Chat</option>
              <option value="help">Help</option>
              <option value="message">Message</option>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="width">Width</Label>
            <Input
              id="width"
              inputMode="numeric"
              value={String(bot.widget.width)}
              onChange={(event) => setBot({ ...bot, widget: { ...bot.widget, width: Number(event.target.value) } })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="height">Height</Label>
            <Input
              id="height"
              inputMode="numeric"
              value={String(bot.widget.height)}
              onChange={(event) => setBot({ ...bot, widget: { ...bot.widget, height: Number(event.target.value) } })}
            />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          The first message is the greeting on Setup. The name visitors see is the bot name.
        </p>
        <Button type="submit" disabled={readOnly}>
          Save appearance
        </Button>
      </form>
      <iframe
        key={preview}
        title="Widget preview on a sample page"
        className="h-[640px] w-full rounded-xl border border-border bg-[#d9d4cc]"
        sandbox="allow-scripts allow-same-origin allow-forms"
        srcDoc={`<!doctype html><html><body style="margin:0;background:#d9d4cc;font-family:sans-serif"><p style="padding:28px;color:#222">Your existing website</p><script src="${window.location.origin}/widget.js" data-bot-id="${bot.publicId}" async></script></body></html>`}
      />
    </div>
  );
}
