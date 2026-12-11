import { Suspense } from "react";
import { ProfileForm } from "@/app/ui/profile-form";
import { WorkspaceShell } from "@/app/ui/workspace-shell";
import { getInvestorProfile } from "@/lib/database";
import { requireRole } from "@/lib/session";
export default function ProfilePage() { return <Suspense fallback={<div className="content">Loading profile...</div>}><InvestorProfile /></Suspense>; }

async function InvestorProfile() {
  const session = await requireRole("investor");
  const profile = await getInvestorProfile(session.userId);
  return <WorkspaceShell email={session.email} role="investor"><main className="content">
    <div className="section-heading"><div><span className="eyebrow">Investor workspace</span><h1 className="page-title">Your profile</h1><p className="page-subtitle">Manage the details attached to your portfolio account.</p></div><span className="status-badge status-connected"><span className="source-dot" /> Account linked</span></div>
    <ProfileForm initialProfile={profile} />
  </main></WorkspaceShell>;
}