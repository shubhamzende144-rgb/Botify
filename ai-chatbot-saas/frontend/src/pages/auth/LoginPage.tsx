import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Field } from "../../components/forms/Field";
import { api, writeSession } from "../../services/api";
import type { User } from "../../types/models";

export function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = await api<{ token: string; user: User }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      }, null);
      const orgs = await api<{ id: string; name: string; role: string }[]>("/api/v1/organizations", {}, {
        token: data.token,
        user: data.user,
        organizationId: "",
        organizationName: "",
        role: "",
      });
      const org = orgs[0];
      if (!org) throw new Error("No organization on this account");
      writeSession({ token: data.token, user: data.user, organizationId: org.id, organizationName: org.name, role: org.role });
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    }
  }

  return (
    <form className="mx-auto mt-16 max-w-md space-y-4 rounded-3xl bg-white p-6" onSubmit={submit}>
      <h1 className="font-serif text-3xl">Sign in</h1>
      <Field label="Email" name="email" type="email" required />
      <Field label="Password" name="password" type="password" required />
      {error && <p className="text-sm text-clay">{error}</p>}
      <button className="rounded-full bg-pine px-4 py-2 text-white" type="submit">
        Continue
      </button>
      <p className="text-sm">
        <Link to="/reset">Forgot password</Link>
      </p>
    </form>
  );
}
