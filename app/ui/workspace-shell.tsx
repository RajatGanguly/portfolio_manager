import Link from "next/link";
import { BriefcaseBusiness, ChartNoAxesCombined, CircleHelp, Leaf, UserRound } from "lucide-react";
import { logout } from "@/app/actions/auth";
import type { UserRole } from "@/lib/session";

export function WorkspaceShell({ role, email, children }: { role: UserRole; email: string; children: React.ReactNode }) {
  const manager = role === "manager";
  return <div className="app-shell">
    <aside className="sidebar">
      <Link className="brand-mark" href={manager ? "/analytics" : "/profile"}><span className="brand-symbol"><Leaf size={18} strokeWidth={2.2} /></span><span>Ganguly <span style={{ fontWeight: 400, color: "#a8c0b5" }}>Finance</span></span></Link>
      <div className="sidebar-caption">Workspace</div>
      <nav aria-label="Primary navigation">{manager ? <Link aria-current="page" className="nav-link" href="/analytics"><ChartNoAxesCombined size={16} /> Risk analytics</Link> : <><Link className="nav-link" href="/profile"><UserRound size={16} /> Profile</Link><Link className="nav-link" href="/investments"><ChartNoAxesCombined size={16} /> Investments</Link></>}</nav>
      <div className="sidebar-foot"><CircleHelp size={15} style={{ verticalAlign: "-3px", marginRight: 6 }} /> Risk intelligence workspace<br />Account data is encrypted at rest.</div>
    </aside>
    <div className="workspace">
      <header className="topbar"><span className="topbar-user"><span className="avatar">{email.slice(0, 1).toUpperCase()}</span><span>{email}</span></span><form action={logout}><button className="secondary-button" type="submit"><BriefcaseBusiness size={14} /> Sign out</button></form></header>
      {children}
    </div>
  </div>;
}