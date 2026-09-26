import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { addBot } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import { useWorkspace } from "@/components/keel/workspace";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/field";

export const Route = createFileRoute("/app/bots/new")({ component: NewBotPage });

function NewBotPage() {
  const { orgId } = useWorkspace();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("en");
  const [greeting, setGreeting] = useState("Hi. Ask me about this business.");
  const [instructions, setInstructions] = useState("Be concise and cite only what is in the knowledge base.");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const bot = await addBot({ data: { orgId, name, language, greeting, instructions } });
      toast.success("Bot created");
      await navigate({ to: "/app/bots/$botId", params: { botId: bot.id } });
    } catch (error) {
      toast.error(errText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mx-auto max-w-xl space-y-4" onSubmit={onSubmit}>
      <h1 className="font-display text-4xl tracking-tight">New bot</h1>
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" required value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="language">Language</Label>
        <Input id="language" required value={language} onChange={(event) => setLanguage(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="greeting">Greeting</Label>
        <Textarea id="greeting" required value={greeting} onChange={(event) => setGreeting(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="instructions">Behavior</Label>
        <Textarea id="instructions" value={instructions} onChange={(event) => setInstructions(event.target.value)} />
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Creating" : "Create bot"}
      </Button>
    </form>
  );
}
