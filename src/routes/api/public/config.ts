import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/config")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        const { publicOptions } = await import("@/lib/keel/http.server");
        return publicOptions(request);
      },
      GET: async ({ request }) => {
        const { publicConfig } = await import("@/lib/keel/http.server");
        return publicConfig(request);
      },
    },
  },
});
