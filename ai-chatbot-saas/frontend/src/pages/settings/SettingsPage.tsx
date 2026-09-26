import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSession } from "../../hooks/useSession";
import { api, writeSession } from "../../services/api";
import type { User } from "../../types/models";

export function SettingsPage() {
  const session = useSession();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const current = useQuery({
    queryKey: ["org-current"],
    queryFn: () => api<{ id: string; name: string; plan: string; role: string; quota: number }>("/api/v1/organizations/current"),
  });
  if (!session) return null;
  const org = current.data;
  return (
    <div className="max-w-md space-y-8">
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          const form = new FormData(event.currentTarget);
          try {
            const user = await api<User>("/api/v1/auth/me", { method: "PATCH", body: JSON.stringify({ full_name: form.get("full_name") }) });
            writeSession({ ...session, user });
            setMessage("Profile saved.");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save");
          }
        }}
      >
        <h1 className="font-serif text-4xl">Settings</h1>
        <p className="text-sm text-ink/70">{session.user.email} · {session.role}</p>
        {org ? (
          <p className="text-sm text-ink/70">
            {org.name} · {org.plan} · {org.quota.toLocaleString()} messages / month · you are {org.role}
          </p>
        ) : null}
        <label className="block text-sm">
          Name
          <input className="mt-1 w-full rounded-xl border px-3 py-2" name="full_name" defaultValue={session.user.full_name} />
        </label>
        <button className="rounded-full bg-pine px-4 py-2 text-sm text-white" type="submit">Save profile</button>
      </form>
      {org?.role === "owner" ? (
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const form = new FormData(event.currentTarget);
            try {
              await api(`/api/v1/organizations/${org.id}/members`, {
                method: "POST",
                body: JSON.stringify({ email: form.get("email"), role: form.get("role") }),
              });
              setMessage("Member added.");
              event.currentTarget.reset();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not add that member");
            }
          }}
        >
          <h2 className="font-serif text-2xl">Members</h2>
          <p className="text-sm text-ink/70">The person must already have an account.</p>
          <input className="w-full rounded-xl border px-3 py-2" name="email" type="email" placeholder="Email" required />
          <select className="w-full rounded-xl border px-3 py-2" name="role" defaultValue="member">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
          <button className="rounded-full border px-4 py-2 text-sm" type="submit">Add member</button>
        </form>
      ) : null}
      {message ? <p className="text-sm text-pine">{message}</p> : null}
      {error ? <p className="text-sm text-clay">{error}</p> : null}
    </div>
  );
}
