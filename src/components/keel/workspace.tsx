import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getWorkspace } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Workspace } from "@/lib/keel/types";

type Value = {
  workspace: Workspace;
  orgId: string;
  setOrgId: (id: string) => void;
  refresh: () => Promise<void>;
};

const WorkspaceContext = createContext<Value | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [orgId, setOrgIdState] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const next = await getWorkspace();
    setWorkspace(next);
    setOrgIdState((current) => {
      const saved =
        current ?? (typeof localStorage !== "undefined" ? localStorage.getItem("keel-org") : null);
      const pick = next.orgs.find((org) => org.id === saved)?.id ?? next.orgs[0]?.id ?? null;
      if (pick) localStorage.setItem("keel-org", pick);
      return pick;
    });
  }

  useEffect(() => {
    refresh().catch((err: unknown) => setError(errText(err)));
  }, []);

  function setOrgId(id: string) {
    localStorage.setItem("keel-org", id);
    setOrgIdState(id);
  }

  if (error) {
    return <p className="p-8 text-sm text-muted-foreground">{error}</p>;
  }
  if (!workspace || !orgId) {
    return (
      <div className="space-y-3 p-8">
        <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  return (
    <WorkspaceContext.Provider value={{ workspace, orgId, setOrgId, refresh }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace missing");
  return value;
}
