import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { rootDestination } from "@/lib/keel/root-destination";

const rootTarget = createServerFn({ method: "GET" }).handler(async () => {
  const { authConfigured, getSessionUser } = await import("@/lib/auth/verify.server");
  const signedIn = authConfigured ? Boolean(await getSessionUser()) : false;
  return rootDestination({ authConfigured, signedIn });
});

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    throw redirect({ to: await rootTarget() });
  },
});
