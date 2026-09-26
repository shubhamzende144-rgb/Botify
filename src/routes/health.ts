import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/health")({
  server: {
    handlers: {
      GET: async () => {
        const { health } = await import("@/lib/keel/http.server");
        return health();
      },
    },
  },
});
