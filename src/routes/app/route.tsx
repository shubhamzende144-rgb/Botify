import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/keel/shell";
import { WorkspaceProvider } from "@/components/keel/workspace";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/app")({ component: AppLayout });

function AppLayout() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) {
    return (
      <div className="space-y-3 p-8">
        <div className="h-8 w-32 animate-pulse rounded-md bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }
  if (!user) return <RedirectToSignIn />;
  return (
    <WorkspaceProvider>
      <Shell />
    </WorkspaceProvider>
  );
}
