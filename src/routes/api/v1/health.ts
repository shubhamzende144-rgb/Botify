import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/health")({
  server: {
    handlers: {
      GET: async () => {
        const { health } = await import("@/lib/keel/http.server");
        return health();
      },
    },
  },
});
