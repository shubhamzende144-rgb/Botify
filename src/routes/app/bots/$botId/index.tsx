import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { destroyBot, fetchBot, saveBot } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Bot } from "@/lib/keel/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/field";

export const Route = createFileRoute("/app/bots/$botId/")({ component: SetupPage });

function SetupPage() {
  const { botId } = Route.useParams();
  const navigate = useNavigate();
  const [bot, setBot] = useState<Bot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchBot({ data: { botId } }).then(setBot).catch((error: unknown) => toast.error(errText(error)));
  }, [botId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!bot) return;
    setBusy(true);
    try {
      const saved = await saveBot({
        data: {
          botId: bot.id,
          name: bot.name,
          language: bot.language,
          greeting: bot.greeting,
          instructions: bot.instructions,
          accent: bot.accent,
          chunkSize: Number(bot.chunkSize),
          chunkOverlap: Number(bot.chunkOverlap),
          topK: Number(bot.topK),
          similarityThreshold: Number(bot.similarityThreshold),
          allowAllOrigins: bot.allowAllOrigins,
          status: bot.status,
        },
      });
      setBot(saved);
      toast.success("Saved");
    } catch (error) {
      toast.error(errText(error));
    } finally {
      setBusy(false);
    }
  }

  if (!bot) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;
  const readOnly = bot.role === "member";

  return (
    <form className="grid max-w-3xl gap-4" onSubmit={onSubmit}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name" value={bot.name} onChange={(name) => setBot({ ...bot, name })} />
        <Field label="Language" value={bot.language} onChange={(language) => setBot({ ...bot, language })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="greeting">Greeting</Label>
        <Textarea id="greeting" value={bot.greeting} onChange={(event) => setBot({ ...bot, greeting: event.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="instructions">Behavior</Label>
        <Textarea
          id="instructions"
          value={bot.instructions}
          onChange={(event) => setBot({ ...bot, instructions: event.target.value })}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Field label="Chunk size" value={String(bot.chunkSize)} onChange={(value) => setBot({ ...bot, chunkSize: Number(value) })} />
        <Field label="Overlap" value={String(bot.chunkOverlap)} onChange={(value) => setBot({ ...bot, chunkOverlap: Number(value) })} />
        <Field label="Top K" value={String(bot.topK)} onChange={(value) => setBot({ ...bot, topK: Number(value) })} />
        <Field
          label="Threshold"
          value={String(bot.similarityThreshold)}
          onChange={(value) => setBot({ ...bot, similarityThreshold: Number(value) })}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={bot.status === "active"}
          onChange={(event) => setBot({ ...bot, status: event.target.checked ? "active" : "paused" })}
        />
        Active on the website
      </label>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || readOnly}>
          {busy ? "Saving" : "Save"}
        </Button>
        <Button
          type="button"
          variant="danger"
          disabled={readOnly}
          onClick={() => {
            if (!confirm("Delete this bot and its knowledge?")) return;
            destroyBot({ data: { botId: bot.id } })
              .then(() => navigate({ to: "/app/bots" }))
              .catch((error: unknown) => toast.error(errText(error)));
          }}
        >
          Delete
        </Button>
      </div>
      {readOnly ? <p className="text-sm text-muted-foreground">Members can test the bot but cannot edit it.</p> : null}
    </form>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
