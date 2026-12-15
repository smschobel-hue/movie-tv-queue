import { currentMember } from "../../../lib/member";
import { sql } from "../../../lib/db";

export const dynamic = "force-dynamic";

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

const validToken = value => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export async function GET(request) {
  const token = new URL(request.url).searchParams.get("invite");
  if (token !== null) {
    if (!validToken(token)) return reply({ valid: false });
    const [{ valid }] = await sql`
      SELECT EXISTS (SELECT 1 FROM queue_invitations WHERE token=${token}::uuid
        AND accepted_at IS NULL AND expires_at>now()) AS valid
    `;
    return reply({ valid });
  }
  const member = await currentMember();
  if (!member) return reply({ error: "Sign in first." }, 401);
  if (member.role !== "admin") return reply({ error: "Admin access required." }, 403);
  const members = await sql`
    SELECT a.id, a.display_name AS name, m.role, u.email, i.sent_at, i.accepted_at
    FROM queue_memberships m JOIN queue_accounts a ON a.id=m.account_id
    LEFT JOIN neon_auth."user" u ON u.id::text=a.identity_subject
    LEFT JOIN queue_invitations i ON i.accepted_by=a.id
    WHERE m.group_id='shared' ORDER BY m.role, a.display_name
  `;
  const invitations = await sql`
    SELECT email, role, token, sent_at, expires_at, expires_at<=now() AS expired
    FROM queue_invitations WHERE accepted_at IS NULL ORDER BY email
  `;
  return reply({ members, invitations });
}

export async function POST(request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return reply({ error: "Request origin rejected" }, 403);
  }
  const member = await currentMember();
  if (!member) return reply({ error: "Sign in first." }, 401);
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "join" && member.role !== "admin") return reply({ error: "Admin access required." }, 403);
  let target = typeof body?.target === "string" ? body.target.trim() : "";
  if (!target || target.length > (action === "join" ? 100 : 254)) return reply({ error: "Check the name or address." }, 400);
  if (["invite", "cancel", "sent"].includes(action)) {
    target = target.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) return reply({ error: "Enter a valid email address." }, 400);
  }
  if (["invite", "change"].includes(action) && !["viewer", "editor"].includes(body.role)) {
    return reply({ error: "Choose Editor or Read-Only." }, 400);
  }
  const token = validToken(body?.token) ? body.token : null;
  if (["join", "sent", "cancel"].includes(action) && !token) {
    return reply({ error: "Open a current invitation link or ask your Admin for a new one." }, 400);
  }
  const [{ result }] = await sql`
    SELECT queue_manage_member_v2(${member.issuer}, ${member.subject}, ${member.email},
      ${action}, ${target}, ${body.role ?? null}, ${token}::uuid) AS result
  `;
  if (action === "invite" && validToken(result)) return reply({ invitation: { token: result } });
  return result === "ok" ? reply({ ok: true }) : reply({ error: result }, 403);
}
