"use client";

import Link from "next/link";
import { ArrowRight, Leaf } from "lucide-react";
import { useActionState, useState } from "react";
import { authenticate } from "@/app/actions/auth";
import { Button, FieldLabel, Input } from "@/app/ui/primitives";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [state, action, pending] = useActionState(authenticate, {});
  const [role, setRole] = useState("investor");
  const signup = mode === "signup";
  return <main className="auth-layout">
    <aside className="auth-aside">
      <Link className="brand-mark" href="/login"><span className="brand-symbol"><Leaf size={18} /></span>Ganguly <span style={{ color: "#a8c0b5", fontWeight: 400 }}>Finance</span></Link>
      <div className="auth-aside-copy"><span className="eyebrow" style={{ color: "#b3e3c9" }}>Portfolio intelligence</span><h1>Clarity for every market.</h1><p>Understand exposure, measure downside, and make portfolio decisions with confidence.</p><div className="auth-stat"><strong>95% / 99%</strong><span>confidence levels for every risk view</span></div></div>
      <footer style={{ color: "#93ada1", fontSize: 11 }}>Ganguly Finance · Secure workspace</footer>
    </aside>
    <section className="auth-main"><div className="auth-card">
      <span className="eyebrow">{signup ? "Get started" : "Welcome back"}</span><h2>{signup ? "Create your account" : "Sign in to Ganguly Finance"}</h2><p>{signup ? "Set up your portfolio risk workspace." : "Enter your details to continue to your workspace."}</p>
      <form action={action}>
        <input name="mode" type="hidden" value={mode} />
        {signup && <div className="form-field"><FieldLabel htmlFor="fullName">Full name</FieldLabel><Input autoComplete="name" id="fullName" maxLength={50} name="fullName" placeholder="Your full name" required /></div>}
        <div className="form-field"><FieldLabel htmlFor="email">Work email</FieldLabel><Input autoComplete="email" id="email" name="email" placeholder="you@company.com" required type="email" /></div>
        <div className="form-field"><FieldLabel htmlFor="password">Password</FieldLabel><Input autoComplete={signup ? "new-password" : "current-password"} id="password" minLength={8} name="password" placeholder="At least 8 characters" required type="password" /></div>
        <div className="form-field"><span className="field-label">I am a</span><div className="role-options">
          <label className="role-choice"><input checked={role === "investor"} name="role" onChange={() => setRole("investor")} type="radio" value="investor" /> Investor</label>
          <label className="role-choice"><input checked={role === "manager"} name="role" onChange={() => setRole("manager")} type="radio" value="manager" /> Portfolio Manager</label>
        </div></div>
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
        <Button disabled={pending} style={{ width: "100%" }} type="submit">{pending ? "Opening workspace..." : signup ? "Create account" : "Sign in"}<ArrowRight size={15} /></Button>
      </form>
      <p className="form-note">Investor accounts receive a generated portfolio account number. Passwords are stored as salted scrypt hashes.</p>
      <div className="auth-switch">{signup ? "Already have an account? " : "New to Ganguly Finance? "}<Link className="text-link" href={signup ? "/login" : "/signup"}>{signup ? "Sign in" : "Create account"}</Link></div>
    </div></section>
  </main>;
}