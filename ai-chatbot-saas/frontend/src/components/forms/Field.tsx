import type { InputHTMLAttributes } from "react";

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-ink/70">{label}</span>
      <input className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2" {...props} />
    </label>
  );
}
