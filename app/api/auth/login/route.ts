import { NextResponse } from "next/server";
import { authenticateUser } from "@/lib/database";
import { apiError } from "@/lib/api-response";
import { assertSessionConfiguration, writeSession } from "@/lib/session";

export async function POST(request: Request) {
  try {
    try {
      assertSessionConfiguration();
    } catch (error) {
      const reason = error instanceof Error ? error.message : "SESSION_SECRET is not configured.";
      return NextResponse.json({ error: `${reason} Configure it in Vercel and redeploy.` }, { status: 503 });
    }
    const body = await request.json() as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    const user = await authenticateUser(email, password);
    if (!user || (body.role !== undefined && body.role !== user.role)) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    await writeSession(user);
    return NextResponse.json({ user: { userId: user.userId, email: user.email, role: user.role, accountNumber: user.accountNumber } });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    return apiError(error);
  }
}