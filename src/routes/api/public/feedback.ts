import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/feedback")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        const { publicOptions } = await import("@/lib/keel/http.server");
        return publicOptions(request);
      },
      POST: async ({ request }) => {
        const { publicFeedback } = await import("@/lib/keel/http.server");
        return publicFeedback(request);
      },
    },
  },
});
