import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/chat")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        const { publicOptions } = await import("@/lib/keel/http.server");
        return publicOptions(request);
      },
      POST: async ({ request }) => {
        const { publicChat } = await import("@/lib/keel/http.server");
        return publicChat(request);
      },
    },
  },
});
