import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { fetchAdmin, setAdminBot, setAdminFlag, setAdminPlan, setAdminSetting, invitePlatformAdmin, revokePlatformInvitation } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import { useWorkspace } from "@/components/keel/workspace";
import { Button } from "@/components/ui/button";

type AdminData = Awaited<ReturnType<typeof fetchAdmin>>;

export const Route = createFileRoute("/app/admin")({ component: AdminPage });

function AdminPage() {
  const { workspace } = useWorkspace();
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetchAdmin()
      .then(setData)
      .catch((err: unknown) => setError(errText(err)));
  }

  useEffect(() => {
    if (workspace.platformRole !== "super_admin") return;
    load();
  }, [workspace.platformRole]);

  if (workspace.platformRole !== "super_admin") {
    return <p className="text-sm text-muted-foreground">Platform admin access is limited to the first account.</p>;
  }
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl tracking-tight">Platform</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Database {data.health.databaseMs} ms · AI {data.health.aiConfigured ? "configured" : "not configured"} ·
          retrieval {data.health.retrieval}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={data.counts.users} />
        <Stat label="Workspaces" value={data.counts.organizations} />
        <Stat label="Bots" value={data.counts.bots} />
        <Stat label="Chats, 30 days" value={data.usage.chats30d} />
        <Stat label="Token estimate, 30 days" value={data.usage.tokens30d} />
        <Stat label="Leads" value={data.usage.leads} />
        <Stat label="Chunks" value={data.counts.chunks} />
      </div>
      <section className="space-y-2">
        <h2 className="font-medium">AI usage</h2>
        <p className="text-sm text-muted-foreground">
          Chat events and token estimates come from stored messages. Retrieval is {data.health.retrieval}. Grok is{" "}
          {data.health.aiConfigured ? "configured" : "not configured"}.
        </p>
        <ul className="flex gap-1 overflow-x-auto">
          {data.usage.series.map((point) => (
            <li key={point.day} className="text-center" title={`${point.day}: ${point.chats}`}>
              <div className="mx-auto flex h-16 w-full max-w-8 items-end rounded-sm bg-muted">
                <div
                  className="w-full rounded-sm bg-foreground"
                  style={{ height: `${Math.max(4, Math.min(100, point.chats * 12))}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">{point.day.slice(8)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Ingestion errors</h2>
        {data.errors.length === 0 ? <p className="text-sm text-muted-foreground">No failed sources.</p> : null}
        {data.errors.map((item) => (
          <p key={item.id} className="text-sm">
            {item.name}: {item.error}
          </p>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="font-medium">Plans</h2>
        {data.organizations.map((org) => (
          <div key={org.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              {org.name} · {org.bots} bots · {org.monthlyMessageLimit.toLocaleString()} messages / month
            </span>
            <select
              className="h-9 rounded-sm border border-border bg-background px-2"
              value={org.plan}
              onChange={(event) =>
                setAdminPlan({ data: { orgId: org.id, plan: event.target.value as "starter" | "growth" | "scale" } })
                  .then(load)
                  .catch((err: unknown) => toast.error(errText(err)))
              }
            >
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="scale">Scale</option>
            </select>
          </div>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Bots</h2>
        {data.bots.map((bot) => (
          <div key={bot.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {bot.name} · {bot.organization_name}
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                setAdminBot({ data: { botId: bot.id, status: bot.status === "active" ? "paused" : "active" } })
                  .then(load)
                  .catch((err: unknown) => toast.error(errText(err)))
              }
            >
              {bot.status === "active" ? "Pause" : "Activate"}
            </Button>
          </div>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Feature flags</h2>
        {data.flags.map((flag) => (
          <label key={flag.key} className="flex items-center justify-between gap-3 text-sm">
            <span>
              {flag.key}
              <span className="block text-muted-foreground">{flag.description}</span>
            </span>
            <input
              type="checkbox"
              checked={flag.enabled}
              onChange={(event) =>
                setAdminFlag({ data: { key: flag.key, enabled: event.target.checked } })
                  .then(load)
                  .catch((err: unknown) => toast.error(errText(err)))
              }
            />
          </label>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="font-medium">Limits</h2>
        {data.settings.map((setting) => (
          <form
            key={setting.key}
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setAdminSetting({ data: { key: setting.key, value: String(form.get("value") ?? "") } })
                .then(() => {
                  toast.success("Updated");
                  load();
                })
                .catch((err: unknown) => toast.error(errText(err)));
            }}
          >
            <label className="w-48 text-sm">{setting.key}</label>
            <input name="value" defaultValue={setting.value} className="h-9 w-24 rounded-sm border border-border bg-background px-2 text-sm" />
            <Button type="submit" size="sm" variant="secondary">
              Save
            </Button>
          </form>
        ))}
      </section>
      <section>
        <h2 className="mb-2 font-medium">Platform Team</h2>
        <div className="space-y-4">
          <form
            className="flex items-center gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const email = String(form.get("email") || "").trim();
              if (!email) return;
              try {
                const res = await invitePlatformAdmin({ data: { email } });
                toast.success("Invitation generated");
                navigator.clipboard.writeText(res.inviteUrl || "");
                toast.success("Link copied to clipboard");
                load();
              } catch (err: unknown) {
                toast.error(errText(err));
              }
            }}
          >
            <input
              name="email"
              type="email"
              placeholder="admin@example.com"
              required
              className="h-9 w-64 rounded-sm border border-border bg-background px-2 text-sm"
            />
            <Button type="submit" size="sm" variant="secondary">
              Invite Admin
            </Button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-2">User / Email</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {/* Active Platform Admins */}
                {data.users
                  .filter((u) => u.platformRole === "super_admin")
                  .map((user) => (
                    <tr key={user.userId} className="hover:bg-muted/20">
                      <td className="px-4 py-2">
                        {user.displayName} <span className="text-muted-foreground">({user.email})</span>
                      </td>
                      <td className="px-4 py-2 text-primary font-medium">Active</td>
                      <td className="px-4 py-2 text-right">
                        {user.userId !== workspace.userId && (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  
                {/* Pending / Other Invitations */}
                {data.platformInvitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2">
                      <div className="font-medium">{inv.email}</div>
                      {inv.invitedByName ? <div className="text-xs text-muted-foreground">Invited by {inv.invitedByName}</div> : null}
                    </td>
                    <td className="px-4 py-2">
                      <span className={inv.status === "pending" ? "text-amber-500 font-medium" : "text-muted-foreground capitalize"}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {inv.status === "pending" ? (
                        <button
                          type="button"
                          className="text-xs text-destructive hover:underline font-medium"
                          onClick={async () => {
                            try {
                              await revokePlatformInvitation({ data: { invitationId: inv.id } });
                              toast.success("Invitation canceled");
                              load();
                            } catch (err: unknown) {
                              toast.error(errText(err));
                            }
                          }}
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-medium">Accounts</h2>
        <ul className="space-y-1 text-sm text-muted-foreground">
          {data.users.map((user) => (
            <li key={user.userId}>
              {user.displayName} · {user.email ?? "no email"} · {user.platformRole}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl tabular-nums">{value}</p>
    </div>
  );
}
