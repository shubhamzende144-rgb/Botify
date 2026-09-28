import { createHash, randomBytes } from "node:crypto";
import { getSql, type Sql } from "../db.ts";
import { AppError } from "./errors.ts";
import { id } from "./ids.ts";
import type { InvitationDetails, Role, WorkspaceInvitation } from "./types.ts";
import { audit, db, requireOrg } from "./access.server.ts";

export async function createInvitation(
  actorId: string,
  orgId: string,
  emailInput: string,
  role: Role,
  originUrl?: string,
): Promise<WorkspaceInvitation> {
  const org = await requireOrg(actorId, orgId, "admin");
  const email = emailInput.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new AppError("A valid email address is required");
  }

  if (role === "owner" && org.role !== "owner") {
    throw new AppError("Only a workspace owner can invite another owner", 403);
  }

  const database = await db();

  // Check if the user is already a member of this workspace
  const existingMember = await database<{ id: string }>`
    select m.id
    from organization_members m
    join "user" u on u.id = m.user_id
    where m.organization_id = ${orgId} and lower(u.email) = ${email}
  `;
  if (existingMember[0]) {
    throw new AppError("That user is already a member of this workspace");
  }

  // Generate a secure random token and store ONLY its SHA-256 hash
  const rawToken = `inv_${randomBytes(24).toString("hex")}`;
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const invId = id("inv");
  const pendingExisting = await database<{ id: string }>`
    select id from workspace_invitations
    where organization_id = ${orgId} and lower(email) = ${email} and status = 'pending'
  `;

  if (pendingExisting[0]) {
    await database`
      update workspace_invitations
      set role = ${role},
          token_hash = ${tokenHash},
          invited_by = ${actorId},
          status = 'pending',
          expires_at = ${expiresAt}::timestamptz,
          updated_at = now()
      where id = ${pendingExisting[0].id}
    `;
  } else {
    await database`
      insert into workspace_invitations (
        id, organization_id, email, role, token_hash, invited_by, status, expires_at
      ) values (
        ${invId}, ${orgId}, ${email}, ${role}, ${tokenHash}, ${actorId}, 'pending', ${expiresAt}::timestamptz
      )
    `;
  }

  await audit(database, {
    organizationId: orgId,
    actorId,
    action: "invitation.create",
    target: email,
    detail: role,
  });

  const baseUrl = originUrl ?? (typeof process !== "undefined" ? process.env.BETTER_AUTH_URL : "") ?? "";
  const cleanBase = baseUrl ? baseUrl.replace(/\/+$/, "") : "";
  const inviteUrl = cleanBase ? `${cleanBase}/accept-invite?token=${rawToken}` : `/accept-invite?token=${rawToken}`;

  // Log invitation link dispatch for audit record
  console.log(`[invitation] Invitation link generated for ${email} for org ${orgId} with role ${role}. Admin must share this manually. Link: ${inviteUrl}`);

  return {
    id: pendingExisting[0]?.id ?? invId,
    organizationId: orgId,
    email,
    role,
    status: "pending",
    expiresAt,
    createdAt: new Date().toISOString(),
    invitedBy: actorId,
    inviteUrl,
  };
}

export async function listInvitations(actorId: string, orgId: string): Promise<WorkspaceInvitation[]> {
  await requireOrg(actorId, orgId, "member");
  const database = await db();

  // Auto-expire outdated pending invitations
  await database`
    update workspace_invitations
    set status = 'expired', updated_at = now()
    where organization_id = ${orgId}
      and status = 'pending'
      and expires_at < now()
  `;

  const rows = await database<{
    id: string;
    organization_id: string;
    email: string;
    role: string;
    status: string;
    expires_at: string;
    created_at: string;
    invited_by: string;
    invited_by_name: string | null;
  }>`
    select i.id, i.organization_id, i.email, i.role, i.status,
           i.expires_at::text as expires_at, i.created_at::text as created_at,
           i.invited_by, u.name as invited_by_name
    from workspace_invitations i
    left join "user" u on u.id = i.invited_by
    where i.organization_id = ${orgId}
    order by i.created_at desc
  `;

  return rows.map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    email: row.email,
    role: (row.role === "owner" || row.role === "admin" ? row.role : "member") as Role,
    status: (row.status === "accepted" || row.status === "expired" || row.status === "canceled" ? row.status : "pending") as WorkspaceInvitation["status"],
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    invitedBy: row.invited_by,
    invitedByName: row.invited_by_name ?? undefined,
  }));
}

export async function cancelInvitation(actorId: string, orgId: string, invitationId: string) {
  const org = await requireOrg(actorId, orgId, "admin");
  const database = await db();

  const rows = await database<{ id: string; role: string; email: string }>`
    select id, role, email from workspace_invitations
    where id = ${invitationId} and organization_id = ${orgId}
  `;
  const invite = rows[0];
  if (!invite) throw new AppError("Invitation not found", 404);

  if (invite.role === "owner" && org.role !== "owner") {
    throw new AppError("Only an owner can cancel an owner invitation", 403);
  }

  await database`
    update workspace_invitations
    set status = 'canceled', updated_at = now()
    where id = ${invitationId}
  `;

  await audit(database, {
    organizationId: orgId,
    actorId,
    action: "invitation.cancel",
    target: invite.email,
  });
}

export async function getInvitationDetails(rawToken: string): Promise<InvitationDetails> {
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const database = await db();

  const rows = await database<{
    id: string;
    organization_id: string;
    organization_name: string;
    email: string;
    role: string;
    status: string;
    expires_at: string;
    invited_by_name: string | null;
  }>`
    select i.id, i.organization_id, o.name as organization_name,
           i.email, i.role, i.status, i.expires_at::text as expires_at,
           u.name as invited_by_name
    from workspace_invitations i
    join organizations o on o.id = i.organization_id
    left join "user" u on u.id = i.invited_by
    where i.token_hash = ${tokenHash}
  `;

  const invite = rows[0];
  if (!invite) throw new AppError("Invitation not found or invalid link", 404);

  const isExpired = new Date(invite.expires_at).getTime() < Date.now();
  let currentStatus = invite.status;

  if (isExpired && currentStatus === "pending") {
    currentStatus = "expired";
    await database`
      update workspace_invitations set status = 'expired', updated_at = now() where id = ${invite.id}
    `;
  }

  return {
    id: invite.id,
    organizationId: invite.organization_id,
    organizationName: invite.organization_name,
    email: invite.email,
    role: (invite.role === "owner" || invite.role === "admin" ? invite.role : "member") as Role,
    status: (currentStatus === "accepted" || currentStatus === "expired" || currentStatus === "canceled" ? currentStatus : "pending") as InvitationDetails["status"],
    expiresAt: invite.expires_at,
    invitedByName: invite.invited_by_name ?? "Workspace Admin",
  };
}

export async function acceptInvitation(userId: string, rawToken: string): Promise<{ organizationId: string; organizationName: string }> {
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const database = await db();

  const inviteRows = await database<{
    id: string;
    organization_id: string;
    organization_name: string;
    email: string;
    role: string;
    status: string;
    expires_at: string;
  }>`
    select i.id, i.organization_id, o.name as organization_name,
           i.email, i.role, i.status, i.expires_at::text as expires_at
    from workspace_invitations i
    join organizations o on o.id = i.organization_id
    where i.token_hash = ${tokenHash}
  `;

  const invite = inviteRows[0];
  if (!invite) throw new AppError("Invalid or expired invitation token", 404);

  if (invite.status === "accepted") {
    throw new AppError("This invitation has already been accepted");
  }
  if (invite.status === "canceled") {
    throw new AppError("This invitation has been canceled");
  }

  const isExpired = new Date(invite.expires_at).getTime() < Date.now();
  if (isExpired || invite.status === "expired") {
    await database`
      update workspace_invitations set status = 'expired', updated_at = now() where id = ${invite.id}
    `;
    throw new AppError("This invitation link has expired");
  }

  // Ensure user profile exists
  const users = await database<{ email: string; name: string }>`
    select email, name from "user" where id = ${userId}
  `;
  const user = users[0];
  if (!user) throw new AppError("Authenticated user account not found", 401);

  if (!user.email || user.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new AppError(`You must sign in with ${invite.email} to accept this invitation.`);
  }

  const display = user.name?.trim() || user.email?.split("@")[0] || "Member";
  await database`
    insert into profiles (user_id, display_name, platform_role)
    values (${userId}, ${display}, 'user')
    on conflict (user_id) do nothing
  `;

  // Check if user is already a member
  const existingMem = await database<{ id: string; role: string }>`
    select id, role from organization_members
    where organization_id = ${invite.organization_id} and user_id = ${userId}
  `;

  if (existingMem[0]) {
    // Already in org, update role if needed
    await database`
      update organization_members
      set role = ${invite.role}
      where id = ${existingMem[0].id}
    `;
  } else {
    // Add user as new member
    await database`
      insert into organization_members (id, organization_id, user_id, role)
      values (${id("mem")}, ${invite.organization_id}, ${userId}, ${invite.role})
    `;
  }

  // Mark invitation as accepted
  await database`
    update workspace_invitations
    set status = 'accepted', updated_at = now()
    where id = ${invite.id}
  `;

  await audit(database, {
    organizationId: invite.organization_id,
    actorId: userId,
    action: "invitation.accept",
    target: invite.email,
    detail: invite.role,
  });

  return {
    organizationId: invite.organization_id,
    organizationName: invite.organization_name,
  };
}
