import { NextResponse } from "next/server";
import { DatabaseError, registerUser, type UserRole } from "@/lib/database";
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
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    if (body.role !== "investor" && body.role !== "manager") return NextResponse.json({ error: "Choose an account role." }, { status: 400 });
    if (fullName.length < 2 || fullName.length > 50) return NextResponse.json({ error: "Enter a name between 2 and 50 characters." }, { status: 400 });
    const user = await registerUser({ email, password, role: body.role as UserRole, fullName });
    await writeSession(user);
    return NextResponse.json({ user: { userId: user.userId, email: user.email, role: user.role, accountNumber: user.accountNumber } }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    if (error instanceof DatabaseError) return apiError(error);
    return apiError(error);
  }
}