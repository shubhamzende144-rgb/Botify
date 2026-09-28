import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Button } from "@/components/ui/button";
import { acceptInvitationLink, getInvitationInfo, acceptPlatformInvitationLink, getPlatformInvitationInfo } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { InvitationDetails, PlatformInvitationDetails } from "@/lib/keel/types";

export const Route = createFileRoute("/accept-invite")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  component: AcceptInvitePage,
});

function AcceptInvitePage() {
  const { token } = Route.useSearch();
  const { user, isPending: authPending } = useCurrentUserState();
  const navigate = useNavigate();

  const [invite, setInvite] = useState<InvitationDetails | PlatformInvitationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  const isPlatformInvite = token.startsWith("pinv_");

  useEffect(() => {
    if (!token) {
      setError("No invitation token provided");
      setLoading(false);
      return;
    }

    const fetchInfo = isPlatformInvite 
      ? getPlatformInvitationInfo({ data: { token } })
      : getInvitationInfo({ data: { token } });

    fetchInfo
      .then((info) => {
        setInvite(info);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(errText(err));
        setLoading(false);
      });
  }, [token, isPlatformInvite]);

  async function handleAccept() {
    if (!token) return;
    setAccepting(true);
    try {
      if (isPlatformInvite) {
        await acceptPlatformInvitationLink({ data: { token } });
        toast.success("Joined platform team successfully!");
        window.location.href = "/app/admin";
      } else {
        const result = await acceptInvitationLink({ data: { token } });
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("keel-org", result.organizationId);
        }
        toast.success(`Joined ${result.organizationName} successfully!`);
        window.location.href = "/app";
      }
    } catch (err: unknown) {
      toast.error(errText(err));
      setAccepting(false);
    }
  }

  if (loading || authPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-4">
        <div className="w-full max-w-md space-y-4 text-center">
          <div className="h-8 w-48 mx-auto animate-pulse rounded bg-muted" />
          <div className="h-24 w-full animate-pulse rounded-xl bg-muted" />
        </div>
      </main>
    );
  }

  if (error || !invite) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-4">
        <div className="w-full max-w-md rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-destructive">Invalid or Expired Invitation</h1>
          <p className="text-sm text-muted-foreground">
            {error || "This invitation link is invalid, canceled, or has expired."}
          </p>
          <Button onClick={() => navigate({ to: "/app" })} variant="secondary">
            Go to Dashboard
          </Button>
        </div>
      </main>
    );
  }

  if (invite.status !== "pending") {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-4">
        <div className="w-full max-w-md rounded-xl border border-border p-6 text-center space-y-4 bg-card">
          <h1 className="text-xl font-bold">Invitation Status: {invite.status}</h1>
          <p className="text-sm text-muted-foreground">
            {invite.status === "accepted"
              ? "This invitation has already been accepted."
              : `This invitation is no longer active (status: ${invite.status}).`}
          </p>
          <Button onClick={() => navigate({ to: "/app" })}>Go to Dashboard</Button>
        </div>
      </main>
    );
  }

  const joinTargetName = isPlatformInvite ? "Platform Team" : (invite as InvitationDetails).organizationName;
  const roleName = isPlatformInvite ? "Platform Admin" : invite.role;

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-border p-8 bg-card shadow-lg text-center">
        <div className="space-y-2">
          <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            {isPlatformInvite ? "Platform Admin Invitation" : "Workspace Invitation"}
          </span>
          <h1 className="font-display text-3xl tracking-tight">Join {joinTargetName}</h1>
          <p className="text-sm text-muted-foreground">
            {invite.invitedByName} has invited you to join <strong className="text-foreground">{joinTargetName}</strong> as a <strong className="text-foreground capitalize">{roleName}</strong>.
          </p>
        </div>

        {!user ? (
          <div className="space-y-4 pt-2">
            <p className="text-xs text-muted-foreground">
              Please sign in or create an account with <strong>{invite.email}</strong> to accept this invitation.
            </p>
            <Link
              to="/login"
              className="inline-flex h-10 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Sign In or Create Account
            </Link>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-left text-xs space-y-1">
              <div className="text-muted-foreground">Signed in as:</div>
              <div className="font-medium text-foreground">{user.primaryEmail ?? user.displayName}</div>
            </div>
            <Button className="w-full h-11 text-base font-medium" onClick={handleAccept} disabled={accepting}>
              {accepting ? "Accepting..." : `Accept & Join ${joinTargetName}`}
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
