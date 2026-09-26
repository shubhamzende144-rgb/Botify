import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Field } from "../../components/forms/Field";
import { api, writeSession } from "../../services/api";
import type { User } from "../../types/models";

export function SignupPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = await api<{ token: string; user: User; organization: { id: string; name: string; role: string } }>(
        "/api/v1/auth/signup",
        {
          method: "POST",
          body: JSON.stringify({
            email: form.get("email"),
            password: form.get("password"),
            full_name: form.get("full_name"),
            organization_name: form.get("organization_name"),
          }),
        },
        null,
      );
      writeSession({
        token: data.token,
        user: data.user,
        organizationId: data.organization.id,
        organizationName: data.organization.name,
        role: data.organization.role,
      });
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account");
    }
  }

  return (
    <form className="mx-auto mt-16 max-w-md space-y-4 rounded-3xl bg-white p-6" onSubmit={submit}>
      <h1 className="font-serif text-3xl">Create a workspace</h1>
      <Field label="Name" name="full_name" />
      <Field label="Work email" name="email" type="email" required />
      <Field label="Password" name="password" type="password" minLength={8} required />
      <Field label="Organization" name="organization_name" required />
      {error && <p className="text-sm text-clay">{error}</p>}
      <button className="rounded-full bg-pine px-4 py-2 text-white" type="submit">
        Create account
      </button>
    </form>
  );
}
