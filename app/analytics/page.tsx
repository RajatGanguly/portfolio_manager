import { Suspense } from "react";
import { AnalyticsDashboard } from "@/app/ui/analytics-dashboard";
import { WorkspaceShell } from "@/app/ui/workspace-shell";
import { getDatabricksVarMetrics, type Confidence, type Horizon } from "@/lib/databricks";
import { requireRole } from "@/lib/session";

type SearchParams = Promise<{ accountNo?: string; confidence?: string; horizon?: string }>;
export default function AnalyticsPage({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<div className="content">Loading risk metrics...</div>}><AnalyticsContent searchParams={searchParams} /></Suspense>;
}

async function AnalyticsContent({ searchParams }: { searchParams: SearchParams }) {
  const [session, params] = await Promise.all([requireRole("manager"), searchParams]);
  const accountNo = (params.accountNo ?? "").trim().slice(0, 20);
  const confidence: Confidence = params.confidence === "99" ? "99" : "95";
  const horizon: Horizon = params.horizon === "10" ? "10" : "1";
  const metrics = accountNo ? await getDatabricksVarMetrics(accountNo, { confidence, horizon }) : null;
  return <WorkspaceShell email={session.email} role="manager"><AnalyticsDashboard accountNo={accountNo} confidence={confidence} horizon={horizon} metrics={metrics} /></WorkspaceShell>;
}