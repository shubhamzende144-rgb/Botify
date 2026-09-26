import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import {
  createOrg,
  dropKey,
  dropMember,
  fetchKeys,
  getMembers,
  inviteMember,
  issueKey,
  renameOrg,
  saveProfile,
} from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Member } from "@/lib/keel/types";
import { useWorkspace } from "@/components/keel/workspace";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";

export const Route = createFileRoute("/app/settings")({ component: SettingsPage });

function SettingsPage() {
  const { workspace, orgId, refresh, setOrgId } = useWorkspace();
  const org = workspace.orgs.find((item) => item.id === orgId);
  const [displayName, setDisplayName] = useState(workspace.displayName);
  const [orgName, setOrgName] = useState(org?.name ?? "");
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [newOrg, setNewOrg] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [keyName, setKeyName] = useState("Server key");
  const [keys, setKeys] = useState<{ id: string; name: string; prefix: string; revokedAt: string | null }[]>([]);
  const [freshKey, setFreshKey] = useState<string | null>(null);

  useEffect(() => {
    setOrgName(org?.name ?? "");
    getMembers({ data: { orgId } }).then(setMembers).catch((error: unknown) => toast.error(errText(error)));
    fetchKeys({ data: { orgId } }).then(setKeys).catch((error: unknown) => toast.error(errText(error)));
  }, [orgId, org?.name]);

  const canWrite = org?.role !== "member";

  return (
    <div className="mx-auto max-w-2xl space-y-10">
      <h1 className="font-display text-4xl tracking-tight">Settings</h1>
      <form
        className="space-y-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          saveProfile({ data: { displayName } })
            .then(() => refresh())
            .then(() => toast.success("Profile saved"))
            .catch((error: unknown) => toast.error(errText(error)));
        }}
      >
        <h2 className="font-medium">Profile</h2>
        <Label htmlFor="display">Display name</Label>
        <Input id="display" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        <p className="text-sm text-muted-foreground">{workspace.email}</p>
        <Button type="submit">Save profile</Button>
      </form>
      <form
        className="space-y-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          renameOrg({ data: { orgId, name: orgName } })
            .then(() => refresh())
            .then(() => toast.success("Workspace renamed"))
            .catch((error: unknown) => toast.error(errText(error)));
        }}
      >
        <h2 className="font-medium">Workspace</h2>
        <p className="text-sm text-muted-foreground">
          Plan: {org?.plan}. Monthly messages: {org?.monthlyMessageLimit}.
        </p>
        <Input value={orgName} onChange={(event) => setOrgName(event.target.value)} disabled={!canWrite} />
        <Button type="submit" disabled={!canWrite}>
          Rename workspace
        </Button>
      </form>
      <section className="space-y-3">
        <h2 className="font-medium">Members</h2>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 px-3 py-3 text-sm">
              <span>
                {member.displayName}
                <span className="text-muted-foreground"> · {member.role}</span>
              </span>
              {canWrite && member.role !== "owner" ? (
                <button
                  type="button"
                  className="text-destructive"
                  onClick={() =>
                    dropMember({ data: { orgId, memberId: member.id } })
                      .then(() => getMembers({ data: { orgId } }))
                      .then(setMembers)
                      .catch((error: unknown) => toast.error(errText(error)))
                  }
                >
                  Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {canWrite ? (
          <form
            className="grid gap-2 md:grid-cols-[1fr_8rem_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              inviteMember({ data: { orgId, email, role } })
                .then(() => getMembers({ data: { orgId } }))
                .then((next) => {
                  setMembers(next);
                  setEmail("");
                  toast.success("Member added");
                })
                .catch((error: unknown) => toast.error(errText(error)));
            }}
          >
            <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email of an existing account" />
            <Select value={role} onChange={(event) => setRole(event.target.value as "admin" | "member")}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </Select>
            <Button type="submit">Add</Button>
          </form>
        ) : null}
      </section>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          createOrg({ data: { name: newOrg } })
            .then(async (created) => {
              await refresh();
              setOrgId(created.id);
              setNewOrg("");
              toast.success("Workspace created");
            })
            .catch((error: unknown) => toast.error(errText(error)));
        }}
      >
        <h2 className="font-medium">New workspace</h2>
        <Input value={newOrg} onChange={(event) => setNewOrg(event.target.value)} placeholder="Workspace name" />
        <Button type="submit">Create workspace</Button>
      </form>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          authClient
            .changePassword({ currentPassword, newPassword, revokeOtherSessions: true })
            .then(({ error }) => {
              if (error) throw new Error(error.message ?? "Could not change password");
              setCurrentPassword("");
              setNewPassword("");
              toast.success("Password updated");
            })
            .catch((error: unknown) => toast.error(errText(error)));
        }}
      >
        <h2 className="font-medium">Password</h2>
        <p className="text-sm text-muted-foreground">
          Email reset is not available. This updates the password for an email account.
        </p>
        <Input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Current password" />
        <Input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="New password" minLength={8} />
        <Button type="submit" variant="secondary">
          Change password
        </Button>
      </form>
      <section className="space-y-3">
        <h2 className="font-medium">API keys</h2>
        <p className="text-sm text-muted-foreground">
          Keys are hashed. The full value is shown once. They are for your records; the widget never uses them.
        </p>
        {freshKey ? <p className="break-all rounded-md border border-border p-3 font-mono text-xs">{freshKey}</p> : null}
        <ul className="space-y-2 text-sm">
          {keys.map((key) => (
            <li key={key.id} className="flex items-center justify-between gap-3">
              <span>
                {key.name} · {key.prefix}… {key.revokedAt ? "(revoked)" : ""}
              </span>
              {!key.revokedAt ? (
                <button
                  type="button"
                  className="text-destructive"
                  onClick={() =>
                    dropKey({ data: { keyId: key.id } })
                      .then(() => fetchKeys({ data: { orgId } }))
                      .then(setKeys)
                      .catch((error: unknown) => toast.error(errText(error)))
                  }
                >
                  Revoke
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {canWrite ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              issueKey({ data: { orgId, name: keyName } })
                .then(async (created) => {
                  setFreshKey(created.secret);
                  setKeys(await fetchKeys({ data: { orgId } }));
                })
                .catch((error: unknown) => toast.error(errText(error)));
            }}
          >
            <Input value={keyName} onChange={(event) => setKeyName(event.target.value)} />
            <Button type="submit" variant="secondary">
              Create key
            </Button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
