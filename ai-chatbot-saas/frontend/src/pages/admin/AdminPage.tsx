import { Navigate } from "react-router-dom";
import { AdminPanel } from "../../components/admin/AdminPanel";
import { useSession } from "../../hooks/useSession";

export function AdminPage() {
  const session = useSession();
  if (!session?.user.is_platform_admin) return <Navigate to="/app" replace />;
  return (
    <div>
      <h1 className="font-serif text-4xl">Platform</h1>
      <p className="mt-2 text-sm text-ink/70">Users, organizations, ingestion errors, and the active vector store.</p>
      <div className="mt-6">
        <AdminPanel />
      </div>
    </div>
  );
}
