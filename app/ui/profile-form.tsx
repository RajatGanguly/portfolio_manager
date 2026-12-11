"use client";

import { useActionState, useRef, useState } from "react";
import { Check, Copy, ShieldCheck } from "lucide-react";
import { saveInvestorProfile, type ProfileState } from "@/app/actions/profile";
import type { InvestorProfile } from "@/lib/database";
import { Button, FieldLabel, Input, Select } from "@/app/ui/primitives";

export function ProfileForm({ initialProfile }: { initialProfile: InvestorProfile | null }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(saveInvestorProfile, {});
  const [copied, setCopied] = useState(false);
  const accountNumberRef = useRef<HTMLInputElement>(null);
  const profile = initialProfile;
  async function copyAccountNumber() {
    const accountNumber = accountNumberRef.current?.value;
    if (!accountNumber) return;
    let copiedToClipboard = false;
    try {
      await navigator.clipboard.writeText(accountNumber);
      copiedToClipboard = true;
    } catch {
      const input = accountNumberRef.current;
      if (!input) return;
      input.focus();
      input.select();
      copiedToClipboard = document.execCommand("copy");
      input.setSelectionRange(input.value.length, input.value.length);
    }
    if (!copiedToClipboard) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }
  return <div className="profile-grid">
    <form action={action} className="panel form-panel">
      <h2 className="panel-title">Personal details</h2><p className="panel-copy">Your account number is the key used to match your portfolio across asset databases.</p>
      {state.message && <p className="saved-message" role="status">{state.message}</p>}{state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="two-column">
        <div className="form-field"><FieldLabel htmlFor="fullName">Full name</FieldLabel><Input autoComplete="name" defaultValue={profile?.fullName ?? ""} id="fullName" maxLength={50} name="fullName" placeholder="Your full name" required /></div>
        <div className="form-field"><FieldLabel htmlFor="email">Email address</FieldLabel><Input autoComplete="email" defaultValue={profile?.email ?? ""} id="email" name="email" placeholder="you@company.com" required type="email" /></div>
        <div className="form-field"><FieldLabel htmlFor="phone">Phone</FieldLabel><Input autoComplete="tel" defaultValue={profile?.phone ?? ""} id="phone" name="phone" placeholder="+91 98765 43210" required type="tel" /></div>
        <div className="form-field"><FieldLabel htmlFor="currency">Base currency</FieldLabel><Select defaultValue={profile?.currency ?? "USD"} id="currency" name="currency"><option value="INR">INR · Indian Rupee</option><option value="USD">USD · US Dollar</option></Select></div>
      </div>
      <div className="form-field"><FieldLabel htmlFor="accountNumber">Account number</FieldLabel><div className="account-input-row"><Input autoComplete="off" defaultValue={profile?.accountNumber ?? ""} id="accountNumber" name="accountNumber" readOnly ref={accountNumberRef} required /><button aria-label="Copy account number" className="secondary-button" onClick={copyAccountNumber} title="Copy account number" type="button">{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy"}</button></div><span style={{ color: "#87948e", fontSize: 10 }}>Generated on signup and used as the primary key in the portfolio database.</span></div>
      <Button disabled={pending} type="submit">{pending ? "Saving..." : "Save profile"}<ShieldCheck size={15} /></Button>
    </form>
    <aside className="panel profile-aside"><div className="profile-aside-icon"><ShieldCheck size={19} /></div><h3>Portfolio account</h3><p>Your account number is linked to the local portfolio database and is used to associate trade records with your investor profile.</p><div style={{ marginTop: 16 }}><span className="status-badge status-connected"><span className="source-dot" /> Linked</span></div></aside>
  </div>;
}