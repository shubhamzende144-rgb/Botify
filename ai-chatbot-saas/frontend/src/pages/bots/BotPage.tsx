import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../services/api";
import type { Bot } from "../../types/models";

export function BotPage() {
  const { botId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bot = useQuery({ queryKey: ["bot", botId], queryFn: () => api<Bot>(`/api/v1/bots/${botId}`) });
  const save = useMutation({
    mutationFn: (body: Partial<Bot> & { domains?: string[] }) =>
      api<Bot>(`/api/v1/bots/${botId}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["bot", botId] }),
  });

  if (!bot.data) return <p>Loading bot…</p>;
  const current = bot.data;
  return (
    <form
      className="max-w-xl space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const domains = String(form.get("domains") || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        save.mutate({
          name: String(form.get("name")),
          greeting: String(form.get("greeting")),
          instructions: String(form.get("instructions")),
          status: String(form.get("status")) as Bot["status"],
          primary_color: String(form.get("primary_color")),
          domains,
        });
      }}
    >
      <h1 className="font-serif text-4xl">{current.name}</h1>
      <label className="block text-sm">Name<input className="mt-1 w-full rounded-xl border px-3 py-2" name="name" defaultValue={current.name} /></label>
      <label className="block text-sm">Greeting<textarea className="mt-1 w-full rounded-xl border px-3 py-2" name="greeting" defaultValue={current.greeting} /></label>
      <label className="block text-sm">Behavior<textarea className="mt-1 w-full rounded-xl border px-3 py-2" name="instructions" defaultValue={current.instructions} /></label>
      <label className="block text-sm">
        Status
        <select className="mt-1 w-full rounded-xl border px-3 py-2" name="status" defaultValue={current.status}>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
        </select>
      </label>
      <label className="block text-sm">Color<input className="mt-1 w-full rounded-xl border px-3 py-2" name="primary_color" defaultValue={current.primary_color} /></label>
      <label className="block text-sm">Allowed domains<input className="mt-1 w-full rounded-xl border px-3 py-2" name="domains" defaultValue={current.domains.join(", ")} placeholder="example.com" /></label>
      <div className="flex gap-3">
        <button className="rounded-full bg-pine px-4 py-2 text-sm text-white" type="submit">Save</button>
        <button
          className="text-sm text-clay"
          type="button"
          onClick={async () => {
            await api(`/api/v1/bots/${botId}`, { method: "DELETE" });
            navigate("/app/bots");
          }}
        >
          Delete
        </button>
      </div>
      {save.isSuccess && <p className="text-sm text-pine">Saved.</p>}
    </form>
  );
}
