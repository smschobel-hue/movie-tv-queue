import { getAuth } from "./auth/server";
import { sql } from "./db";

export async function currentMember() {
  const { data: session } = await getAuth().getSession();
  const user = session?.user;
  if (!user?.id || !user.emailVerified || !user.email) return null;
  const issuer = process.env.NEON_AUTH_BASE_URL;
  const [account] = await sql`
    SELECT a.display_name, m.role FROM queue_accounts a
    LEFT JOIN queue_memberships m ON m.account_id=a.id AND m.group_id='shared'
    WHERE a.identity_issuer=${issuer} AND a.identity_subject=${user.id}
  `;
  return { issuer, subject: user.id, email: user.email.trim().toLowerCase(),
    name: account?.display_name, role: account?.role };
}

export function denyAccess(member, write = false) {
  if (!member) return Response.json({ error: "Sign in to open the queue." }, { status: 401 });
  const roles = write ? ["admin", "editor"] : ["admin", "editor", "viewer"];
  if (!roles.includes(member.role)) {
    return Response.json({ error: "You do not have access to this action." }, { status: 403 });
  }
}
