import { NextResponse } from "next/server";
import { getInvestorStatistics } from "@/lib/database";
import { apiError } from "@/lib/api-response";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.role !== "investor") return NextResponse.json({ error: "Investor role required." }, { status: 403 });
  if (!session.accountNumber) return NextResponse.json({ error: "Investor account number is missing." }, { status: 409 });
  try {
    const statistics = await getInvestorStatistics(session.accountNumber);
    return statistics ? NextResponse.json({ statistics }) : NextResponse.json({ error: "Investor account not found." }, { status: 404 });
  } catch (error) { return apiError(error); }
}