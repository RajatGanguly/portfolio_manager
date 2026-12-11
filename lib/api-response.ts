import { NextResponse } from "next/server";
import { DatabaseError } from "@/lib/database";

export function apiError(error: unknown) {
  if (error instanceof DatabaseError) return NextResponse.json({ error: error.message }, { status: error.status });
  return NextResponse.json({ error: "The request could not be completed." }, { status: 500 });
}