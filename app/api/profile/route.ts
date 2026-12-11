import { NextResponse } from "next/server";
import { getInvestorProfile, updateInvestorProfile } from "@/lib/database";
import { apiError } from "@/lib/api-response";
import { getSession, writeSession } from "@/lib/session";

async function investorSession() {
  const session = await getSession();
  if (!session) return { response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (session.role !== "investor") return { response: NextResponse.json({ error: "Investor role required." }, { status: 403 }) };
  return { session };
}

export async function GET() {
  const auth = await investorSession();
  if (auth.response) return auth.response;
  try {
    const profile = await getInvestorProfile(auth.session.userId);
    return profile ? NextResponse.json({ profile }) : NextResponse.json({ error: "Investor profile not found." }, { status: 404 });
  } catch (error) { return apiError(error); }
}

export async function PUT(request: Request) {
  const auth = await investorSession();
  if (auth.response) return auth.response;
  try {
    const body = await request.json() as Record<string, unknown>;
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const currency = body.currency;
    if (fullName.length < 2 || fullName.length > 50) return NextResponse.json({ error: "Enter a name between 2 and 50 characters." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    if (!/^\+?[0-9 ()-]{7,20}$/.test(phone)) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
    if (currency !== "INR" && currency !== "USD") return NextResponse.json({ error: "Choose INR or USD as your base currency." }, { status: 400 });
    if (!auth.session.accountNumber) return NextResponse.json({ error: "Investor account number is missing." }, { status: 409 });
    await updateInvestorProfile({ userId: auth.session.userId, accountNumber: auth.session.accountNumber, fullName, email, phone, currency });
    await writeSession({ userId: auth.session.userId, email, role: "investor", fullName, accountNumber: auth.session.accountNumber });
    const profile = await getInvestorProfile(auth.session.userId);
    return NextResponse.json({ profile });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    return apiError(error);
  }
}