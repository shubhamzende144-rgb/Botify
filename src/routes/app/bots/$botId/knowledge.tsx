import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { addFile, addText, addWebsite, dropSource, fetchSources, reindex } from "@/lib/keel/api";
import { errText, fileToBase64, when } from "@/lib/keel/format";
import type { Source } from "@/lib/keel/types";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/field";

export const Route = createFileRoute("/app/bots/$botId/knowledge")({ component: KnowledgePage });

function KnowledgePage() {
  const { botId } = Route.useParams();
  const [sources, setSources] = useState<Source[]>([]);
  const [url, setUrl] = useState("https://");
  const [depth, setDepth] = useState(1);
  const [pages, setPages] = useState(6);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setSources(await fetchSources({ data: { botId } }));
  }

  useEffect(() => {
    load().catch((error: unknown) => toast.error(errText(error)));
  }, [botId]);

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    try {
      await task();
      await load();
      toast.success("Knowledge updated");
    } catch (error) {
      toast.error(errText(error));
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Passages are stored for this bot only. Search uses keyword relevance. Answers are written from those
        passages and say so when nothing matches.
      </p>
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-[minmax(0,1fr)_8rem_8rem_auto]"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(() => addWebsite({ data: { botId, url, depth, maxPages: pages } }));
        }}
      >
        <div className="space-y-2 md:col-span-1">
          <Label htmlFor="url">Website</Label>
          <Input id="url" value={url} onChange={(event) => setUrl(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="depth">Depth</Label>
          <Input id="depth" type="number" min={0} max={2} value={depth} onChange={(event) => setDepth(Number(event.target.value))} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pages">Pages</Label>
          <Input id="pages" type="number" min={1} max={12} value={pages} onChange={(event) => setPages(Number(event.target.value))} />
        </div>
        <Button className="self-end" type="submit" disabled={busy}>
          Crawl
        </Button>
      </form>
      <form
        className="space-y-3 rounded-xl border border-border bg-card p-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(async () => {
            await addText({ data: { botId, name, text } });
            setName("");
            setText("");
          });
        }}
      >
        <Label htmlFor="paste">Paste text</Label>
        <Input id="title" placeholder="Title" value={name} onChange={(event) => setName(event.target.value)} required />
        <Textarea id="paste" value={text} onChange={(event) => setText(event.target.value)} required placeholder="Policy, FAQ, or product notes" />
        <Button type="submit" disabled={busy}>
          Add text
        </Button>
      </form>
      <label className="flex h-11 cursor-pointer items-center justify-center rounded-sm border border-border text-sm">
        Upload PDF, DOCX, TXT, MD, or CSV
        <input
          className="sr-only"
          type="file"
          accept=".pdf,.docx,.txt,.md,.csv,.json,text/plain"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (file.size > 1_500_000) {
              toast.error("Files must be 1.5 MB or smaller");
              return;
            }
            void run(async () => {
              const base64 = await fileToBase64(file);
              await addFile({ data: { botId, filename: file.name, mime: file.type || "application/octet-stream", base64 } });
            });
          }}
        />
      </label>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Docs</th>
              <th className="px-4 py-3 font-medium">Chunks</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {sources.map((source) => (
              <tr key={source.id} className="border-t border-border">
                <td className="px-4 py-3">
                  <p>{source.name}</p>
                  <p className="text-xs text-muted-foreground">{source.kind}</p>
                  {source.error ? <p className="mt-1 text-xs text-warn">{source.error}</p> : null}
                </td>
                <td className="px-4 py-3">
                  <Badge tone={statusTone(source.status)}>{source.status}</Badge>
                </td>
                <td className="px-4 py-3 tabular-nums">{source.documentCount}</td>
                <td className="px-4 py-3 tabular-nums">{source.chunkCount}</td>
                <td className="px-4 py-3 text-muted-foreground">{when(source.updatedAt)}</td>
                <td className="px-4 py-3 text-right">
                  {source.kind === "website" ? (
                    <button
                      type="button"
                      className="mr-3 text-muted-foreground"
                      onClick={() => void run(() => reindex({ data: { sourceId: source.id } }))}
                    >
                      Re-index
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="text-destructive"
                    onClick={() => {
                      if (!confirm("Delete this source?")) return;
                      void run(() => dropSource({ data: { sourceId: source.id } }));
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {sources.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">No sources yet.</p> : null}
      </div>
    </div>
  );
}
