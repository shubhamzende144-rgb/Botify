import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/lead")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        const { publicOptions } = await import("@/lib/keel/http.server");
        return publicOptions(request);
      },
      POST: async ({ request }) => {
        const { publicLead } = await import("@/lib/keel/http.server");
        return publicLead(request);
      },
    },
  },
});
