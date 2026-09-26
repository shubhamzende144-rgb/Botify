import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import type { Bot } from "../../types/models";

export function BotsPage() {
  const queryClient = useQueryClient();
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api<Bot[]>("/api/v1/bots") });
  const create = useMutation({
    mutationFn: (name: string) => api<Bot>("/api/v1/bots", { method: "POST", body: JSON.stringify({ name }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["bots"] }),
  });

  return (
    <div>
      <h1 className="font-serif text-4xl">Bots</h1>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          create.mutate(String(form.get("name") || "New bot"));
          event.currentTarget.reset();
        }}
      >
        <input name="name" className="rounded-full border border-ink/15 px-3 py-2" placeholder="Bot name" required />
        <button className="rounded-full bg-pine px-4 text-sm text-white" type="submit">
          Create
        </button>
      </form>
      <ul className="mt-6 space-y-2">
        {bots.data?.map((bot) => (
          <li key={bot.id} className="flex items-center justify-between rounded-2xl bg-white px-4 py-3">
            <div>
              <div className="font-medium">{bot.name}</div>
              <div className="text-xs text-ink/50">{bot.public_id} · {bot.status}</div>
            </div>
            <Link className="text-sm text-pine" to={`/app/bots/${bot.id}`}>
              Edit
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
