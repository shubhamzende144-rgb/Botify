import { useState } from "react";
import { Field } from "../../components/forms/Field";
import { api } from "../../services/api";

export function ResetPage() {
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");

  async function request(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = await api<{ ok: boolean; reset_token?: string }>("/api/v1/auth/password-reset", {
      method: "POST",
      body: JSON.stringify({ email: form.get("email") }),
    }, null);
    setToken(data.reset_token || "");
    setMessage(data.reset_token ? "Development mode returned a reset token." : "If the account exists, a reset was recorded. Email delivery is not configured.");
  }

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api("/api/v1/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify({ token: form.get("token"), password: form.get("password") }),
    }, null);
    setMessage("Password updated. You can sign in.");
  }

  return (
    <div className="mx-auto mt-16 max-w-md space-y-6">
      <form className="space-y-3 rounded-3xl bg-white p-6" onSubmit={request}>
        <h1 className="font-serif text-3xl">Reset password</h1>
        <Field label="Email" name="email" type="email" required />
        <button className="rounded-full bg-ink px-4 py-2 text-sm text-paper" type="submit">
          Request reset
        </button>
      </form>
      <form className="space-y-3 rounded-3xl bg-white p-6" onSubmit={confirm}>
        <Field label="Reset token" name="token" defaultValue={token} required />
        <Field label="New password" name="password" type="password" minLength={8} required />
        <button className="rounded-full bg-pine px-4 py-2 text-sm text-white" type="submit">
          Update password
        </button>
      </form>
      {message && <p className="text-sm">{message}</p>}
    </div>
  );
}
