import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("RC5 invitation cancellation, resend, and role acceptance", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE SCHEMA neon_auth;
      CREATE TABLE neon_auth."user" (id text PRIMARY KEY, email text);
    `);
    for (const path of [
      "../db/005_rc5_group_membership.sql",
      "../migrations/006-queue-invitations.sql",
      "../migrations/007-invitation-status.sql",
    ]) {
      await db.exec(await readFile(new URL(path, import.meta.url), "utf8"));
    }

    await db.exec(`
      INSERT INTO queue_accounts(identity_issuer, identity_subject, display_name)
        VALUES ('test', 'admin-id', 'Admin');
      INSERT INTO queue_memberships(group_id, account_id, role)
        SELECT 'shared', id, 'admin' FROM queue_accounts;
      INSERT INTO queue_invitations(email,role) VALUES ('legacy@example.test','viewer');
    `);
    await db.exec(await readFile(new URL("../migrations/007-invitation-status.sql", import.meta.url), "utf8"));
    const admin = ["admin-id", "admin@example.test"];
    const email = "member@example.test";
    const guest = ["member-id", email];
    const manage = async ([id, address], action, target, role = null, token = null) => {
      const { rows } = await db.query(
        "SELECT queue_manage_member_v2('test', $1, $2, $3, $4, $5, $6) AS result",
        [id, address, action, target, role, token],
      );
      return rows[0].result;
    };
    const viewer = await manage(admin, "invite", email, "viewer");
    assert.match(viewer, /^[0-9a-f-]{36}$/);
    assert.equal(await manage(admin, "sent", email, null, viewer), "ok");
    assert.equal(await manage(admin, "cancel", email, null, viewer), "ok");
    const editor = await manage(admin, "invite", email, "editor");
    assert.notEqual(editor, viewer);
    assert.match(await manage(guest, "join", "Guest", null, viewer), /new invitation/);
    assert.match(await manage(["other-id", "other@example.test"], "join", "Other", null, editor), /new invitation/);
    assert.match(await manage(admin, "invite", email, "viewer"), /already exists/);
    assert.equal(await manage(admin, "sent", email, null, editor), "ok");
    assert.equal(await manage(admin, "sent", email, null, editor), "ok");
    assert.equal(await manage(guest, "join", "Guest", null, editor), "ok");
    assert.match(await manage(guest, "join", "Guest", null, editor), /Already a member/);

    const { rows: [entry] } = await db.query(`
      SELECT m.role, i.accepted_at, cardinality(i.sent_at) AS sends
      FROM queue_invitations i JOIN queue_memberships m ON m.account_id=i.accepted_by
      WHERE email=$1
    `, [email]);
    assert.equal(entry.role, "editor");
    assert.equal(entry.sends, 2);
    assert.ok(entry.accepted_at);
  } finally {
    await db.close();
  }
});
