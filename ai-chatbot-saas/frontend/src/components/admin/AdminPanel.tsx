import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stat } from "../dashboard/Stats";
import { api } from "../../services/api";

type Health = {
  status: string;
  users: number;
  organizations: number;
  bots: number;
  sources: number;
  chat_events: number;
  vector_store: string;
  embedding_provider: string;
  errors: number;
};

type Flag = { key: string; enabled: boolean; description: string };

export function AdminPanel() {
  const queryClient = useQueryClient();
  const health = useQuery({ queryKey: ["admin-health"], queryFn: () => api<Health>("/api/v1/admin/health") });
  const users = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => api<{ email: string; full_name: string; is_platform_admin: boolean }[]>("/api/v1/admin/users"),
  });
  const orgs = useQuery({
    queryKey: ["admin-orgs"],
    queryFn: () => api<{ id: string; name: string; plan: string; quota: number }[]>("/api/v1/admin/organizations"),
  });
  const flags = useQuery({ queryKey: ["admin-flags"], queryFn: () => api<Flag[]>("/api/v1/admin/flags") });
  const toggle = useMutation({
    mutationFn: (flag: Flag) =>
      api<Flag>("/api/v1/admin/flags", {
        method: "POST",
        body: JSON.stringify({ key: flag.key, enabled: !flag.enabled, description: flag.description }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-flags"] }),
  });
  const snapshot = health.data;

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={snapshot?.users ?? "–"} />
        <Stat label="Workspaces" value={snapshot?.organizations ?? "–"} />
        <Stat label="Bots" value={snapshot?.bots ?? "–"} />
        <Stat label="Chat events" value={snapshot?.chat_events ?? "–"} />
        <Stat label="Sources" value={snapshot?.sources ?? "–"} />
        <Stat label="Source errors" value={snapshot?.errors ?? "–"} />
      </div>
      {snapshot ? (
        <p className="text-sm text-ink/70">
          Database {snapshot.status}. Vector store {snapshot.vector_store}. Embeddings {snapshot.embedding_provider}.
        </p>
      ) : null}
      {health.error ? <p className="text-sm text-clay">{(health.error as Error).message}</p> : null}
      <section>
        <h2 className="font-serif text-xl">Feature flags</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {flags.data?.map((flag) => (
            <li key={flag.key} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2">
              <span>
                {flag.key}
                {flag.description ? <span className="block text-ink/60">{flag.description}</span> : null}
              </span>
              <button type="button" className="rounded-full border px-3 py-1" onClick={() => toggle.mutate(flag)} disabled={toggle.isPending}>
                {flag.enabled ? "On" : "Off"}
              </button>
            </li>
          ))}
          {flags.data && flags.data.length === 0 ? <li className="text-ink/60">No flags stored yet.</li> : null}
        </ul>
        {flags.error ? <p className="mt-2 text-sm text-clay">{(flags.error as Error).message}</p> : null}
      </section>
      <section>
        <h2 className="font-serif text-xl">Users</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {users.data?.map((user) => (
            <li key={user.email}>
              {user.full_name || user.email} · {user.email}
              {user.is_platform_admin ? " · platform admin" : ""}
            </li>
          ))}
        </ul>
        {users.error ? <p className="text-sm text-clay">{(users.error as Error).message}</p> : null}
      </section>
      <section>
        <h2 className="font-serif text-xl">Workspaces</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {orgs.data?.map((org) => (
            <li key={org.id}>
              {org.name} · {org.plan} · {org.quota.toLocaleString()} messages / month
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink/60">Plan changes are not exposed by the API. Quotas shown here are the stored values.</p>
      </section>
    </div>
  );
}
