import { currentMember } from "../../../lib/member";
import { sql } from "../../../lib/db";

export const dynamic = "force-dynamic";

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const member = await currentMember();
  if (!member) return reply({ error: "Sign in first." }, 401);
  if (member.role !== "admin") return reply({ error: "Admin access required." }, 403);
  const members = await sql`
    SELECT a.id, a.display_name AS name, m.role, u.email
    FROM queue_memberships m JOIN queue_accounts a ON a.id=m.account_id
    LEFT JOIN neon_auth."user" u ON u.id::text=a.identity_subject
    WHERE m.group_id='shared' ORDER BY m.role, a.display_name
  `;
  const invitations = await sql`
    SELECT email, role, expires_at FROM queue_invitations WHERE expires_at>now() ORDER BY email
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
  if (["invite", "cancel"].includes(action)) {
    target = target.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) return reply({ error: "Enter a valid email address." }, 400);
  }
  if (["invite", "change"].includes(action) && !["viewer", "editor"].includes(body.role)) {
    return reply({ error: "Choose Editor or Read-Only." }, 400);
  }
  const [{ result }] = await sql`
    SELECT queue_manage_member(${member.issuer}, ${member.subject}, ${member.email},
      ${action}, ${target}, ${body.role ?? null}) AS result
  `;
  return result === "ok" ? reply({ ok: true }) : reply({ error: result }, 403);
}
