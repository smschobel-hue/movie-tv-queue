import { createHash, timingSafeEqual } from "node:crypto";
import { getAuth } from "../../../lib/auth/server";
import { sql } from "../../../lib/db";

export const dynamic = "force-dynamic";

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const [group] = await sql`
    SELECT EXISTS (SELECT 1 FROM queue_memberships WHERE group_id = 'shared' AND role = 'admin') AS claimed
  `;
  return reply({ setupAvailable: !group.claimed });
}

export async function POST(request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return reply({ error: "Request origin rejected" }, 403);
  }
  const { data: session } = await getAuth().getSession();
  if (!session?.user?.id || session.user.emailVerified !== true) {
    return reply({ error: "Verify your email before claiming Admin access." }, 401);
  }
  const input = await request.json().catch(() => null);
  const name = typeof input?.displayName === "string" ? input.displayName.trim() : "";
  if (!name || Array.from(name).length > 100) {
    return reply({ error: "Enter a display name of up to 100 characters." }, 400);
  }
  const expected = process.env.QUEUE_ADMIN_SETUP_CODE;
  if (!expected) return reply({ error: "Admin setup is awaiting configuration." }, 503);
  const hash = value => createHash("sha256").update(value).digest();
  if (typeof input?.code !== "string" || !timingSafeEqual(hash(expected), hash(input.code))) {
    return reply({ error: "Check the setup code." }, 403);
  }
  try {
    const rows = await sql`
      WITH account AS (
        INSERT INTO queue_accounts (identity_issuer, identity_subject, display_name)
        SELECT ${process.env.NEON_AUTH_BASE_URL}, ${session.user.id}, ${name}
        WHERE NOT EXISTS (SELECT 1 FROM queue_memberships WHERE group_id = 'shared' AND role = 'admin')
        ON CONFLICT (identity_issuer, identity_subject) DO UPDATE
        SET display_name = EXCLUDED.display_name
        RETURNING id
      )
      INSERT INTO queue_memberships (group_id, account_id, role)
      SELECT 'shared', id, 'admin' FROM account
      RETURNING role
    `;
    if (rows.length) return reply({ role: "admin", displayName: name }, 201);
  } catch (error) {
    if (error.code !== "23505") throw error;
  }
  return reply({ error: "Admin setup has already been claimed." }, 409);
}
