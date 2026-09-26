import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useSession } from "../../hooks/useSession";
import { api, writeSession } from "../../services/api";

const links = [
  ["Overview", "/app"],
  ["Bots", "/app/bots"],
  ["Knowledge", "/app/knowledge"],
  ["Playground", "/app/playground"],
  ["Integrations", "/app/integrations"],
  ["Analytics", "/app/analytics"],
  ["Conversations", "/app/conversations"],
  ["Settings", "/app/settings"],
];

export function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const navigate = useNavigate();

  async function logout() {
    try {
      await api("/api/v1/auth/logout", { method: "POST" });
    } catch {
      /* The local session is cleared either way. */
    }
    writeSession(null);
    navigate("/login");
  }

  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="border-b border-ink/10 bg-[#ebe4d6] p-4 md:border-b-0 md:border-r">
        <Link to="/" className="font-serif text-2xl">
          Botify
        </Link>
        <p className="mt-1 text-xs text-ink/60">{session?.organizationName}</p>
        <nav className="mt-6 flex flex-wrap gap-2 md:grid">
          {links.map(([label, href]) => (
            <NavLink
              key={href}
              to={href}
              end={href === "/app"}
              className={({ isActive }) => `rounded-full px-3 py-1 text-sm ${isActive ? "bg-ink text-paper" : "text-ink/80"}`}
            >
              {label}
            </NavLink>
          ))}
          {session?.user.is_platform_admin && (
            <NavLink to="/app/admin" className={({ isActive }) => `rounded-full px-3 py-1 text-sm ${isActive ? "bg-ink text-paper" : ""}`}>
              Admin
            </NavLink>
          )}
        </nav>
        <button className="mt-6 text-sm text-clay" onClick={logout} type="button">
          Sign out
        </button>
      </aside>
      <main className="p-4 md:p-8">{children}</main>
    </div>
  );
}
