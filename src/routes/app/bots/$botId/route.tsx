import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchBot } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Bot } from "@/lib/keel/types";
import { BotNav } from "@/components/keel/bot-nav";
import { Badge, statusTone } from "@/components/ui/badge";

export const Route = createFileRoute("/app/bots/$botId")({ component: BotLayout });

function BotLayout() {
  const { botId } = Route.useParams();
  const [bot, setBot] = useState<Bot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchBot({ data: { botId } })
      .then(setBot)
      .catch((err: unknown) => setError(errText(err)));
  }, [botId]);

  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <h1 className="font-display text-4xl tracking-tight">{bot?.name ?? "Bot"}</h1>
        {bot ? <Badge tone={statusTone(bot.status)}>{bot.status}</Badge> : null}
      </div>
      {error ? <p className="mb-4 text-sm text-destructive">{error}</p> : null}
      <BotNav botId={botId} />
      <Outlet />
    </div>
  );
}
