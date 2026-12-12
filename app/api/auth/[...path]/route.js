import { getAuth } from "../../../../lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const endpoints = {
  GET: new Set(["get-session"]),
  POST: new Set(["email-otp/send-verification-otp", "sign-in/email-otp", "sign-out"]),
};

async function handle(request, context) {
  const { path } = await context.params;
  if (!endpoints[request.method]?.has(path.join("/"))) {
    return new Response(null, { status: 404 });
  }
  return getAuth().handler()[request.method](request, context);
}

export { handle as GET, handle as POST };
