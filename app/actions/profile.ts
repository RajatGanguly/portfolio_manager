"use server";

import { updateInvestorProfile } from "@/lib/database";
import { requireRole, writeSession } from "@/lib/session";

export type ProfileState = { error?: string; message?: string };

export async function saveInvestorProfile(_previousState: ProfileState, formData: FormData): Promise<ProfileState> {
  const session = await requireRole("investor");
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const currency = String(formData.get("currency") ?? "");
  const accountNumber = String(formData.get("accountNumber") ?? "").trim();
  if (fullName.length < 2 || fullName.length > 50) return { error: "Enter a name between 2 and 50 characters." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!/^\+?[0-9 ()-]{7,20}$/.test(phone)) return { error: "Enter a valid phone number." };
  if (currency !== "INR" && currency !== "USD") return { error: "Choose INR or USD as your base currency." };
  if (!session.accountNumber || accountNumber !== session.accountNumber) return { error: "The generated account number cannot be changed." };
  try {
    await updateInvestorProfile({ userId: session.userId, accountNumber, email, fullName, phone, currency });
    await writeSession({ userId: session.userId, email, role: "investor", fullName, accountNumber });
    return { message: "Profile saved to your portfolio account." };
  } catch {
    return { error: "Could not save your profile. Check the database connection and try again." };
  }
}