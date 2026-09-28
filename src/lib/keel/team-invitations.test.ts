import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "../db.ts";
import {
  acceptInvitation,
  cancelInvitation,
  createInvitation,
  getInvitationDetails,
  listInvitations,
} from "./invitations.server.ts";
import {
  ensureWorkspace,
  requireOrg,
  removeMember,
  updateMemberRole,
} from "./access.server.ts";
import { adminHome } from "./admin.server.ts";

// Helper to seed a test user into the "user" table
async function seedUser(userId: string, email: string, name: string) {
  const database = await getSql();
  await database`
    insert into "user" (id, name, email, "emailVerified")
    values (${userId}, ${name}, ${email}, true)
    on conflict (id) do nothing
  `;
}

test("Team Invitations & Access Control Test Suite", async (t) => {
  const database = await getSql();

  // Test setup IDs
  const ownerId = `usr_owner_${Date.now()}`;
  const adminId = `usr_admin_${Date.now()}`;
  const memberId = `usr_member_${Date.now()}`;
  const inviteeId = `usr_invitee_${Date.now()}`;

  const ownerEmail = `owner_${Date.now()}@example.com`;
  const adminEmail = `admin_${Date.now()}@example.com`;
  const memberEmail = `member_${Date.now()}@example.com`;
  const inviteeEmail = `invitee_${Date.now()}@example.com`;

  // 1. Seed users & create workspace for Owner
  await seedUser(ownerId, ownerEmail, "Owner User");
  await seedUser(adminId, adminEmail, "Admin User");
  await seedUser(memberId, memberEmail, "Member User");
  await seedUser(inviteeId, inviteeEmail, "Invitee User");

  const ownerWs = await ensureWorkspace(ownerId);
  const orgId = ownerWs.orgs[0]!.id;

  // Add Admin and Member to the owner's workspace
  await database`
    insert into organization_members (id, organization_id, user_id, role)
    values
      (${`mem_admin_${Date.now()}`}, ${orgId}, ${adminId}, 'admin'),
      (${`mem_member_${Date.now()}`}, ${orgId}, ${memberId}, 'member')
  `;

  await t.test("1. Successful invitation creation, hashing, listing, and details", async () => {
    const invite = await createInvitation(ownerId, orgId, inviteeEmail, "member");
    assert.equal(invite.email, inviteeEmail);
    assert.equal(invite.role, "member");
    assert.equal(invite.status, "pending");
    assert.ok(invite.inviteUrl?.includes("token=inv_"));

    // Verify raw token is NOT stored in DB (token_hash is stored instead)
    const rawToken = invite.inviteUrl!.split("token=")[1]!;
    const rawTokenInDb = await database<{ id: string }>`
      select id from workspace_invitations where token_hash = ${rawToken}
    `;
    assert.equal(rawTokenInDb.length, 0, "Raw token must NOT be stored directly in DB");

    // Fetch details via raw token
    const details = await getInvitationDetails(rawToken);
    assert.equal(details.email, inviteeEmail);
    assert.equal(details.organizationId, orgId);
    assert.equal(details.role, "member");
    assert.equal(details.status, "pending");

    // List invitations
    const list = await listInvitations(ownerId, orgId);
    assert.ok(list.some((i) => i.email === inviteeEmail));
  });

  await t.test("2. Successful invitation acceptance by invited user", async () => {
    const invite = await createInvitation(ownerId, orgId, inviteeEmail, "admin");
    const rawToken = invite.inviteUrl!.split("token=")[1]!;

    const result = await acceptInvitation(inviteeId, rawToken);
    assert.equal(result.organizationId, orgId);

    // Verify invitee is now an admin member in organization_members
    const mem = await database<{ role: string }>`
      select role from organization_members where organization_id = ${orgId} and user_id = ${inviteeId}
    `;
    assert.equal(mem[0]?.role, "admin");

    // Verify invitation status is now 'accepted'
    const details = await getInvitationDetails(rawToken);
    assert.equal(details.status, "accepted");
  });

  await t.test("3. Reused invitation token rejection", async () => {
    const email = `reused_${Date.now()}@example.com`;
    const invite = await createInvitation(ownerId, orgId, email, "member");
    const rawToken = invite.inviteUrl!.split("token=")[1]!;
    
    const newId = `usr_new_${Date.now()}`;
    await seedUser(newId, email, "Reused User");

    // First acceptance succeeds
    await acceptInvitation(newId, rawToken);

    // Second acceptance with same token fails
    await assert.rejects(
      async () => acceptInvitation(newId, rawToken),
      (err: Error) => err.message.includes("already been accepted"),
    );
  });

  await t.test("4. Expired invitation token handling", async () => {
    const expiredEmail = `expired_${Date.now()}@example.com`;
    const invite = await createInvitation(ownerId, orgId, expiredEmail, "member");
    const rawToken = invite.inviteUrl!.split("token=")[1]!;

    const expId = `usr_exp_${Date.now()}`;
    await seedUser(expId, expiredEmail, "Expired User");

    // Manually expire the invitation in DB
    await database`
      update workspace_invitations
      set expires_at = now() - interval '1 hour'
      where id = ${invite.id}
    `;

    // Attempting to accept expired invitation fails
    await assert.rejects(
      async () => acceptInvitation(expId, rawToken),
      (err: Error) => err.message.includes("expired"),
    );
  });

  await t.test("5. Unauthorized role changes & self-escalation prevention", async () => {
    const adminMem = (await database<{ id: string }>`
      select id from organization_members where organization_id = ${orgId} and user_id = ${adminId}
    `)[0]!;

    const memberMem = (await database<{ id: string }>`
      select id from organization_members where organization_id = ${orgId} and user_id = ${memberId}
    `)[0]!;

    // Admin cannot promote a member to owner
    await assert.rejects(
      async () => updateMemberRole(adminId, orgId, memberMem.id, "owner"),
      (err: Error) => err.message.includes("Only a workspace owner"),
    );

    // Admin cannot change their own role (self-role change)
    await assert.rejects(
      async () => updateMemberRole(adminId, orgId, adminMem.id, "owner"),
      (err: Error) => err.message.includes("cannot change your own role"),
    );

    // Member cannot change roles
    await assert.rejects(
      async () => updateMemberRole(memberId, orgId, adminMem.id, "member"),
      (err: Error) => err.message.includes("permission"),
    );
  });

  await t.test("6. Preventing removing or demoting the last workspace owner", async () => {
    const ownerMem = (await database<{ id: string }>`
      select id from organization_members where organization_id = ${orgId} and user_id = ${ownerId}
    `)[0]!;

    // Owner cannot demote themselves if they are the only owner
    await assert.rejects(
      async () => updateMemberRole(ownerId, orgId, ownerMem.id, "admin"),
      (err: Error) => err.message.includes("cannot change your own role") || err.message.includes("last owner"),
    );

    // Cannot remove the last owner
    await assert.rejects(
      async () => removeMember(ownerId, orgId, ownerMem.id),
      (err: Error) => err.message.includes("cannot remove yourself") || err.message.includes("last owner"),
    );
  });

  await t.test("7. Cross-workspace access prevention", async () => {
    // Create another isolated workspace owned by a separate user
    const otherOwnerId = `usr_other_${Date.now()}`;
    await seedUser(otherOwnerId, `other_${Date.now()}@example.com`, "Other Owner");
    const otherWs = await ensureWorkspace(otherOwnerId);
    const otherOrgId = otherWs.orgs[0]!.id;

    // Member of Org A cannot access or modify Org B
    await assert.rejects(
      async () => requireOrg(memberId, otherOrgId, "member"),
      (err: Error) => err.message.includes("do not have access"),
    );

    // Admin of Org A cannot invite members to Org B
    await assert.rejects(
      async () => createInvitation(adminId, otherOrgId, "cross@example.com", "member"),
      (err: Error) => err.message.includes("do not have access"),
    );
  });

  await t.test("8. Super admin platform access preservation", async () => {
    // Set ownerId as platform super_admin
    await database`
      update profiles set platform_role = 'super_admin' where user_id = ${ownerId}
    `;

    // super_admin can call platform admin endpoints
    const adminData = await adminHome(ownerId);
    assert.ok(adminData.counts);
    assert.ok(Array.isArray(adminData.organizations));

    // Regular user cannot call super_admin endpoint
    await assert.rejects(
      async () => adminHome(memberId),
      (err: Error) => err.message.includes("Only a platform admin"),
    );
  });
});
