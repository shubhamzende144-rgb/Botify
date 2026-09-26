import { Link } from "react-router-dom";

export function LandingPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm uppercase tracking-[0.2em] text-pine">Website chatbot</p>
      <h1 className="mt-3 font-serif text-5xl leading-tight">Answers from your own site, files, and catalog.</h1>
      <p className="mt-4 max-w-xl text-lg text-ink/75">
        Create a bot, index public pages and documents, then embed it with a public bot id. If the material does not contain the answer, the bot says so.
      </p>
      <div className="mt-8 flex gap-3">
        <Link className="rounded-full bg-ink px-5 py-2 text-paper" to="/signup">
          Create a workspace
        </Link>
        <Link className="rounded-full border border-ink/20 px-5 py-2" to="/login">
          Sign in
        </Link>
      </div>
    </div>
  );
}
