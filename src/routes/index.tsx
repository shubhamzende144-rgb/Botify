import { createFileRoute, Link } from "@tanstack/react-router";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
        <span className="font-display text-2xl tracking-tight">Keel</span>
        <div className="flex items-center gap-2">
          <Link to="/docs" className="inline-flex h-11 items-center px-3 text-sm text-muted-foreground">
            Docs
          </Link>
          <AuthCta />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pb-20">
        <section className="grid items-end gap-10 py-16 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:py-24">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Website chatbot</p>
            <h1 className="mt-3 max-w-xl font-display text-5xl leading-none tracking-tight md:text-7xl">
              Your site, answering from its own pages.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground">
              Train a bot on public pages, files, and a product catalog. Visitors get answers grounded in that
              material, or a clear admission when it is not there.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <AuthCta primary />
              <Link
                to="/docs"
                className="inline-flex h-11 items-center rounded-sm border border-border px-4 text-sm font-medium"
              >
                How it works
              </Link>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-xs text-muted-foreground">Support desk</p>
              <p className="mt-4 text-sm leading-relaxed">How does Keel decide an answer?</p>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                It searches your indexed passages and only answers from those. If nothing relevant is found, it
                says so.
              </p>
              <p className="mt-4 text-xs text-muted-foreground">Source · How Keel answers</p>
            </div>
          </div>
        </section>
        <section className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-3">
          {[
            ["Knowledge", "Crawl a public site, upload PDF or DOCX, or paste text. Private networks are refused."],
            ["Grounding", "Retrieval stays inside one bot. The model is told not to invent prices, policy, or orders."],
            ["Install", "One script tag and a public bot id. No secret keys in the widget. Restrict domains when you go live."],
          ].map(([title, body]) => (
            <article key={title} className="bg-card p-6">
              <h2 className="font-display text-2xl">{title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}

function AuthCta({ primary = false }: { primary?: boolean }) {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <span className="inline-block h-11 w-28 animate-pulse rounded-sm bg-muted" />;
  const className = primary
    ? "inline-flex h-11 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground"
    : "inline-flex h-11 items-center rounded-sm border border-border px-4 text-sm font-medium";
  if (user) {
    return (
      <Link to="/app" className={className}>
        Open workspace
      </Link>
    );
  }
  return (
    <Link to="/login" className={className}>
      Sign in
    </Link>
  );
}
