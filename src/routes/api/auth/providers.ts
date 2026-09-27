import { createFileRoute } from "@tanstack/react-router";

/**
 * Public, browser-safe authentication capabilities. Do not add OAuth client
 * IDs, secrets, or provider configuration to this response.
 */
export const Route = createFileRoute("/api/auth/providers")({
  server: {
    handlers: {
      GET: async () => {
        const { googleLoginConfig } = await import("@/lib/auth/google-login");
        return Response.json(
          googleLoginConfig({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
          {
            headers: {
              "cache-control": "no-store",
              "x-content-type-options": "nosniff",
            },
          },
        );
      },
    },
  },
});
