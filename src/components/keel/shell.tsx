import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { useWorkspace } from "./workspace";

const links = [
  { to: "/app", label: "Overview", exact: true },
  { to: "/app/bots", label: "Bots", exact: false },
  { to: "/app/team", label: "Team & Access", exact: false },
  { to: "/app/settings", label: "Settings", exact: false },
];

export function Shell() {
  const { workspace, orgId, setOrgId } = useWorkspace();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const nav = workspace.platformRole === "super_admin" ? [...links, { to: "/app/admin", label: "Admin", exact: false }] : links;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex h-14 items-center justify-between gap-3 border-b border-border px-4">
        <Link to="/app" className="font-display text-2xl tracking-tight">
          Keel
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <label className="sr-only" htmlFor="org">
            Workspace
          </label>
          <select
            id="org"
            value={orgId}
            onChange={(event) => setOrgId(event.target.value)}
            className="h-9 max-w-40 truncate rounded-sm border border-border bg-background px-2 text-sm md:max-w-56"
          >
            {workspace.orgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
          <UserButton />
        </div>
      </header>
      <div className="md:grid md:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden border-r border-border md:block">
          <Nav path={path} items={nav} stacked />
        </aside>
        <div className="min-w-0">
          <div className="border-b border-border md:hidden">
            <Nav path={path} items={nav} />
          </div>
          <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

function Nav({
  path,
  items,
  stacked = false,
}: {
  path: string;
  items: { to: string; label: string; exact: boolean }[];
  stacked?: boolean;
}) {
  return (
    <nav className={stacked ? "flex flex-col gap-1 p-3" : "flex gap-1 overflow-x-auto p-3"}>
      {items.map((item) => {
        const active = item.exact ? path === item.to : path === item.to || path.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={
              active
                ? "inline-flex h-11 shrink-0 items-center rounded-sm bg-accent px-3 text-sm font-medium text-foreground"
                : "inline-flex h-11 shrink-0 items-center rounded-sm px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
