import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/docs")({ component: DocsPage });

function DocsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4">
        <Link to="/" className="font-display text-2xl">
          Keel
        </Link>
        <Link to="/app" className="text-sm text-muted-foreground">
          Workspace
        </Link>
      </header>
      <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 text-sm leading-relaxed">
        <h1 className="font-display text-5xl tracking-tight">How Keel works</h1>
        <p className="text-muted-foreground">
          Keel is a multi-tenant chatbot for a business website. Each workspace owns its bots, sources,
          conversations, and usage. A visitor question is answered only from that bot's indexed passages.
        </p>
        <section className="space-y-2">
          <h2 className="font-display text-3xl">What is implemented</h2>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Email, Google, and X sign-in, plus workspace roles: owner, admin, and member.</li>
            <li>Bot setup, pause, public id, allowed domains, and an embed snippet.</li>
            <li>Ingestion for text, PDF, DOCX, TXT, MD, CSV, and public websites with robots.txt and SSRF checks.</li>
            <li>BM25 retrieval over stored chunks, then a grounded Grok answer with citations.</li>
            <li>Playground, conversation history, feedback, analytics, and monthly plan limits.</li>
            <li>Postgres, Supabase, MySQL, REST, Shopify, and WooCommerce connectors. Credentials are encrypted and never sent back to the browser.</li>
            <li>Order status only after the order number and email both match. Orders are not copied into the knowledge base.</li>
            <li>A platform admin area for the first account: plans, flags, rate limits, ingestion errors, and storage.</li>
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className="font-display text-3xl">What it will not do</h2>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>It will not invent an answer when retrieval finds nothing relevant.</li>
            <li>It will not crawl localhost, private IP ranges, or cloud metadata addresses.</li>
            <li>It will not run arbitrary SQL from the model. Database reads use approved tables and columns only.</li>
            <li>It does not send password-reset email. Change a password while signed in.</li>
            <li>Retrieval is lexical BM25 in Postgres, not a separate vector database. Scanned PDFs without a text layer cannot be indexed.</li>
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className="font-display text-3xl">Public endpoints</h2>
          <p className="font-mono text-xs text-muted-foreground">GET /api/v1/health</p>
          <p className="font-mono text-xs text-muted-foreground">GET /api/public/config?bot=PUBLIC_ID</p>
          <p className="font-mono text-xs text-muted-foreground">POST /api/public/chat</p>
          <p className="font-mono text-xs text-muted-foreground">POST /api/public/feedback</p>
          <p className="text-muted-foreground">
            The widget calls these with the public bot id. That id is not a secret. Workspace management stays
            behind your session and is checked against membership on every request.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="font-display text-3xl">Install on an existing site</h2>
          <p className="text-muted-foreground">
            Paste the snippet from a bot's Install tab. It only contains the public bot id. The button is drawn
            inside a shadow root, so the host site's CSS does not restyle it.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>HTML: paste the script before the closing body tag.</li>
            <li>WordPress: add it in a footer or header/footer plugin, not in a post body.</li>
            <li>Shopify: Online Store, Themes, Edit code, then layout/theme.liquid before the closing body tag.</li>
            <li>Next.js: load it with next/script in the root layout, strategy afterInteractive.</li>
            <li>React: paste the same script in index.html before the closing body tag.</li>
          </ul>
          <pre className="overflow-x-auto rounded-lg border border-border bg-card p-4 font-mono text-xs">{`<script
  src="https://YOUR_DOMAIN/widget.js"
  data-bot-id="PUBLIC_BOT_ID"
  async>
</script>`}</pre>
        </section>
      </article>
    </div>
  );
}
