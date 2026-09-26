import { Link, useRouterState } from "@tanstack/react-router";

const tabs = [
  { slug: "", label: "Setup" },
  { slug: "/knowledge", label: "Knowledge" },
  { slug: "/playground", label: "Playground" },
  { slug: "/appearance", label: "Appearance" },
  { slug: "/integrations", label: "Install" },
  { slug: "/analytics", label: "Analytics" },
  { slug: "/conversations", label: "Conversations" },
];

export function BotNav({ botId }: { botId: string }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const base = `/app/bots/${botId}`;
  return (
    <div className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((tab) => {
        const to = `${base}${tab.slug}`;
        const active = tab.slug === "" ? path === base || path === `${base}/` : path.startsWith(to);
        return (
          <Link
            key={tab.label}
            to={to}
            className={
              active
                ? "inline-flex h-11 shrink-0 items-center border-b border-foreground px-3 text-sm font-medium"
                : "inline-flex h-11 shrink-0 items-center px-3 text-sm text-muted-foreground"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
