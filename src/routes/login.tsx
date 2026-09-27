import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { GROK_PROVIDERS, authClient, authEnabled, signIn, signInWithGoogle } from "@/lib/auth/client";
import { brokerLoginProviderIds } from "@/lib/auth/google-login";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const { user, isPending } = useCurrentUserState();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/providers", { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) return false;
        const body = (await response.json()) as { enabled?: unknown };
        return body.enabled === true;
      })
      .then((enabled) => {
        if (active) setGoogleEnabled(enabled);
      })
      .catch(() => {
        if (active) setGoogleEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <div className="h-10 w-40 animate-pulse rounded-md bg-muted" />
      </main>
    );
  }
  if (user) return <Navigate to="/app" />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "up") {
        const { error } = await authClient.signUp.email({
          email,
          password,
          name: name || email.split("@")[0] || "Owner",
          callbackURL: "/app",
        });
        if (error) throw new Error(error.message ?? "Could not create the account");
      } else {
        const { error } = await authClient.signIn.email({ email, password, callbackURL: "/app" });
        if (error) throw new Error(error.message ?? "Could not sign in");
      }
      window.location.href = "/app";
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-sm">
        <Link to="/" className="font-display text-3xl tracking-tight">
          Keel
        </Link>
        <h1 className="mt-8 text-xl font-medium">{mode === "up" ? "Create an account" : "Sign in"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Workspaces, bots, and knowledge stay with your account.
        </p>
        {authEnabled ? (
          <form className="mt-6 space-y-3" onSubmit={onSubmit}>
            {mode === "up" ? (
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === "up" ? "new-password" : "current-password"}
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Please wait" : mode === "up" ? "Create account" : "Sign in"}
            </Button>
            <button
              type="button"
              className="text-sm text-muted-foreground"
              onClick={() => setMode(mode === "up" ? "in" : "up")}
            >
              {mode === "up" ? "Already have an account? Sign in" : "Need an account? Create one"}
            </button>
          </form>
        ) : (
          <p className="mt-6 text-sm text-muted-foreground">Sign-in is disabled.</p>
        )}
        <div className="mt-6 space-y-2">
          {googleEnabled ? (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() =>
                signInWithGoogle({ callbackURL: "/app" }).catch((error: unknown) =>
                  toast.error(error instanceof Error ? error.message : "Sign-in failed"),
                )
              }
            >
              Continue with Google
            </Button>
          ) : null}
          {GROK_PROVIDERS.filter((provider) => brokerLoginProviderIds([provider.providerId]).length > 0).map((provider) => (
            <Button
              key={provider.providerId}
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => signIn(provider.providerId, { callbackURL: "/app" }).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Sign-in failed"))}
            >
              Continue with {provider.label}
            </Button>
          ))}
        </div>
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
          Password reset email is not configured. After you sign in, you can change a password from Settings.
        </p>
      </div>
    </main>
  );
}
