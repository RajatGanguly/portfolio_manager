"use server";

import { redirect } from "next/navigation";
import { authenticateUser, DatabaseError, registerUser } from "@/lib/database";
import { assertSessionConfiguration, clearSession, writeSession } from "@/lib/session";

export type AuthState = { error?: string };

export async function authenticate(_previousState: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "");
  const mode = String(formData.get("mode") ?? "login");
  const fullName = String(formData.get("fullName") ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (role !== "investor" && role !== "manager") return { error: "Choose an account role." };
  if (mode !== "login" && mode !== "signup") return { error: "Invalid authentication request." };
  if (mode === "signup" && (fullName.length < 2 || fullName.length > 50)) return { error: "Enter a name between 2 and 50 characters." };
  try {
    assertSessionConfiguration();
  } catch (error) {
    const reason = error instanceof Error ? error.message : "SESSION_SECRET is not configured.";
    return { error: `${reason} Set SESSION_SECRET in Vercel to a random value of at least 32 bytes, then redeploy.` };
  }

  let user;
  try {
    user = mode === "signup"
      ? await registerUser({ email, password, role, fullName })
      : await authenticateUser(email, password);
  } catch (error) {
    if (error instanceof DatabaseError) return { error: error.message };
    return { error: "The account service is unavailable. Check the database settings and try again." };
  }
  if (!user) return { error: "Email or password is incorrect." };
  if (user.role !== role) return { error: "Choose the role associated with this account." };
  await writeSession(user);
  redirect(user.role === "manager" ? "/analytics" : "/profile");
}

export async function logout() {
  await clearSession();
  redirect("/login");
}