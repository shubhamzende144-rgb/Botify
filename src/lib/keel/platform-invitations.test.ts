import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "../db.ts";
import {
  acceptPlatformInvitation,
  cancelPlatformInvitation,
  createPlatformInvitation,
  getPlatformInvitationDetails,
  listPlatformInvitations,
  adminHome
} from "./admin.server.ts";

// Helper to seed a test user into the "user" table
async function seedUser(userId: string, email: string, name: string) {
  const database = await getSql();
  await database`
    insert into "user" (id, name, email, "emailVerified")
    values (${userId}, ${name}, ${email}, true)
    on conflict (id) do nothing
  `;
}

test("Platform Admin Invitations Test Suite", async (t) => {
  const database = await getSql();

  // Test setup IDs
  const superAdminId = `usr_super_${Date.now()}`;
  const superAdminEmail = `super_${Date.now()}@example.com`;
  
  const inviteeId = `usr_pinvitee_${Date.now()}`;
  const inviteeEmail = `pinvitee_${Date.now()}@example.com`;
  
  const normalId = `usr_normal_${Date.now()}`;
  const normalEmail = `normal_${Date.now()}@example.com`;

  // Seed users
  await seedUser(superAdminId, superAdminEmail, "Super Admin");
  await seedUser(inviteeId, inviteeEmail, "Invitee User");
  await seedUser(normalId, normalEmail, "Normal User");

  // Make the super admin a real platform super_admin
  await database`
    insert into profiles (user_id, display_name, platform_role)
    values (${superAdminId}, 'Super Admin', 'super_admin')
    on conflict (user_id) do update set platform_role = 'super_admin'
  `;

  // Seed normal user
  await database`
    insert into profiles (user_id, display_name, platform_role)
    values (${normalId}, 'Normal', 'user')
    on conflict (user_id) do update set platform_role = 'user'
  `;

  await t.test("1. Prevent non-super-admins from inviting", async () => {
    await assert.rejects(
      async () => createPlatformInvitation(normalId, "anyone@example.com"),
      (err: Error) => err.message.includes("Only a platform admin")
    );
  });

  await t.test("2. Successful platform invitation creation, hashing, and details", async () => {
    const invite = await createPlatformInvitation(superAdminId, inviteeEmail);
    assert.equal(invite.email, inviteeEmail);
    assert.equal(invite.role, "super_admin");
    assert.equal(invite.status, "pending");
    assert.ok(invite.inviteUrl?.includes("token=pinv_"));

    // Verify raw token is NOT stored in DB (token_hash is stored instead)
    const rawToken = invite.inviteUrl!.split("token=")[1]!;
    const rawTokenInDb = await database<{ id: string }>`
      select id from platform_invitations where token_hash = ${rawToken}
    `;
    assert.equal(rawTokenInDb.length, 0, "Raw token must NOT be stored directly in DB");

    // Fetch details via raw token
    const details = await getPlatformInvitationDetails(rawToken);
    assert.equal(details.email, inviteeEmail);
    assert.equal(details.role, "super_admin");
    assert.equal(details.status, "pending");
  });

  await t.test("3. Successful platform invitation acceptance", async () => {
    const invite = await createPlatformInvitation(superAdminId, inviteeEmail);
    const rawToken = invite.inviteUrl!.split("token=")[1]!;

    await acceptPlatformInvitation(inviteeId, rawToken);

    // Verify invitee is now a super_admin in profiles
    const profile = await database<{ platform_role: string }>`
      select platform_role from profiles where user_id = ${inviteeId}
    `;
    assert.equal(profile[0]?.platform_role, "super_admin");

    // Verify invitation status is now 'accepted'
    const details = await getPlatformInvitationDetails(rawToken);
    assert.equal(details.status, "accepted");

    // Verify they can now access admin endpoints
    const data = await adminHome(inviteeId);
    assert.ok(data.health.ok);
  });

  await t.test("4. Reused platform token rejection", async () => {
    const invite = await createPlatformInvitation(superAdminId, `reuse_p_${Date.now()}@example.com`);
    const rawToken = invite.inviteUrl!.split("token=")[1]!;
    const newId = `usr_new_${Date.now()}`;
    await seedUser(newId, `reuse_p_${Date.now()}@example.com`, "New");

    await acceptPlatformInvitation(newId, rawToken);

    // Second acceptance fails
    await assert.rejects(
      async () => acceptPlatformInvitation(newId, rawToken),
      (err: Error) => err.message.includes("already been accepted")
    );
  });

  await t.test("5. Expired platform token handling", async () => {
    const invite = await createPlatformInvitation(superAdminId, `exp_p_${Date.now()}@example.com`);
    const rawToken = invite.inviteUrl!.split("token=")[1]!;
    const expId = `usr_exp_${Date.now()}`;
    await seedUser(expId, `exp_p_${Date.now()}@example.com`, "Exp");

    // Expire it
    await database`
      update platform_invitations set expires_at = now() - interval '1 hour' where id = ${invite.id}
    `;

    await assert.rejects(
      async () => acceptPlatformInvitation(expId, rawToken),
      (err: Error) => err.message.includes("expired")
    );
  });
});
