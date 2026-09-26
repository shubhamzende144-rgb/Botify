import { useEffect, useState } from "react";
import { readSession } from "../services/api";
import type { Session } from "../types/models";

export function useSession() {
  const [session, setSession] = useState<Session | null>(() => readSession());
  useEffect(() => {
    const sync = () => setSession(readSession());
    window.addEventListener("botify-session", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("botify-session", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return session;
}
