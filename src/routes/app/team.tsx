import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/keel/workspace";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import {
  cancelTeamInvitation,
  changeMemberRole,
  dropMember,
  getInvitations,
  getMembers,
  inviteMember,
} from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Member, Role, WorkspaceInvitation } from "@/lib/keel/types";

export const Route = createFileRoute("/app/team")({ component: TeamPage });

function TeamPage() {
  const { workspace, orgId } = useWorkspace();
  const org = workspace.orgs.find((item) => item.id === orgId);

  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [loading, setLoading] = useState(true);

  // Invite Form State
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);

  const userRole = org?.role ?? "member";
  const canManageTeam = userRole === "owner" || userRole === "admin";
  const isOwner = userRole === "owner";

  async function loadData() {
    setLoading(true);
    try {
      const [mList, iList] = await Promise.all([
        getMembers({ data: { orgId } }),
        getInvitations({ data: { orgId } }),
      ]);
      setMembers(mList);
      setInvitations(iList);
    } catch (error: unknown) {
      toast.error(errText(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [orgId]);

  async function handleSendInvite(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await inviteMember({
        data: { orgId, email: email.trim(), role },
      });
      setEmail("");
      setLastInviteLink(res.inviteUrl ?? null);
      toast.success(`Invitation sent to ${res.email}`);
      await loadData();
    } catch (error: unknown) {
      toast.error(errText(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleChangeRole(memberId: string, newRole: Role) {
    try {
      await changeMemberRole({ data: { orgId, memberId, role: newRole } });
      toast.success("Member role updated");
      await loadData();
    } catch (error: unknown) {
      toast.error(errText(error));
    }
  }

  async function handleRemoveMember(memberId: string, name: string) {
    if (!confirm(`Are you sure you want to remove ${name} from this workspace?`)) return;
    try {
      await dropMember({ data: { orgId, memberId } });
      toast.success("Member removed");
      await loadData();
    } catch (error: unknown) {
      toast.error(errText(error));
    }
  }

  async function handleCancelInvite(invitationId: string) {
    try {
      await cancelTeamInvitation({ data: { orgId, invitationId } });
      toast.success("Invitation canceled");
      await loadData();
    } catch (error: unknown) {
      toast.error(errText(error));
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <h1 className="font-display text-4xl tracking-tight">Team & Access</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage workspace members, roles, and invitation access for {org?.name ?? "your workspace"}.
        </p>
      </div>

      {/* Invite Member Section */}
      {canManageTeam ? (
        <section className="space-y-4 rounded-xl border border-border p-5 bg-card">
          <div>
            <h2 className="text-lg font-medium">Invite Team Member</h2>
            <p className="text-sm text-muted-foreground">
              Send an invitation link to grant access to this workspace.
            </p>
          </div>
          <form className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]" onSubmit={handleSendInvite}>
            <div className="space-y-1">
              <Label htmlFor="invite-email" className="sr-only">Email address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="invite-role" className="sr-only">Role</Label>
              <Select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
                {isOwner ? <option value="owner">Owner</option> : null}
              </Select>
            </div>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Inviting..." : "Send Invite"}
            </Button>
          </form>

          {lastInviteLink ? (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm space-y-1">
              <p className="font-medium text-foreground">Invitation Link Generated:</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={lastInviteLink}
                  className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs font-mono select-all"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-8 text-xs shrink-0"
                  onClick={() => {
                    navigator.clipboard.writeText(lastInviteLink);
                    toast.success("Invitation link copied to clipboard");
                  }}
                >
                  Copy Link
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Members Table */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Workspace Members</h2>
          <span className="text-xs font-medium text-muted-foreground">{members.length} members</span>
        </div>

        {loading ? (
          <div className="space-y-2">
            <div className="h-12 w-full animate-pulse rounded-md bg-muted" />
            <div className="h-12 w-full animate-pulse rounded-md bg-muted" />
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {members.map((member) => {
                  const isSelf = member.userId === workspace.userId;
                  const targetIsOwner = member.role === "owner";
                  const canChangeThisMember =
                    canManageTeam &&
                    !isSelf &&
                    (!targetIsOwner || isOwner);

                  return (
                    <tr key={member.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {member.displayName}
                          {isSelf ? <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-normal text-primary">You</span> : null}
                        </div>
                        <div className="text-xs text-muted-foreground">{member.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        {canChangeThisMember ? (
                          <Select
                            className="h-8 w-28 text-xs"
                            value={member.role}
                            onChange={(e) => handleChangeRole(member.id, e.target.value as Role)}
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                            {isOwner ? <option value="owner">Owner</option> : null}
                          </Select>
                        ) : (
                          <span
                            className={
                              member.role === "owner"
                                ? "inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                : member.role === "admin"
                                ? "inline-flex items-center rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-500/20"
                                : "inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                            }
                          >
                            {member.role}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canChangeThisMember ? (
                          <button
                            type="button"
                            className="text-xs text-destructive hover:underline font-medium"
                            onClick={() => handleRemoveMember(member.id, member.displayName)}
                          >
                            Remove
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Invitations Table */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Invitations</h2>
          <span className="text-xs font-medium text-muted-foreground">{invitations.length} invitations</span>
        </div>

        {invitations.length === 0 ? (
          <p className="rounded-xl border border-border p-6 text-center text-sm text-muted-foreground">
            No active or past invitations found.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-3">Invited Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{inv.email}</div>
                      {inv.invitedByName ? (
                        <div className="text-xs text-muted-foreground">Invited by {inv.invitedByName}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span className="capitalize text-xs font-medium">{inv.role}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          inv.status === "pending"
                            ? "inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : inv.status === "accepted"
                            ? "inline-flex items-center rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-400"
                            : "inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                        }
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      {canManageTeam && inv.status === "pending" ? (
                        <button
                          type="button"
                          className="text-xs text-destructive hover:underline font-medium"
                          onClick={() => handleCancelInvite(inv.id)}
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
