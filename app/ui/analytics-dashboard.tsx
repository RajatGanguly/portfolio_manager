"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowDownRight, Landmark, Search, ShieldAlert, Sparkles } from "lucide-react";
import { Button, FieldLabel, Input, Panel, Select } from "@/app/ui/primitives";
import type { VarMetrics } from "@/lib/databricks";

const money = (value: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0, notation: "compact" }).format(value);

export function AnalyticsDashboard({ metrics, accountNo, confidence, horizon }: { metrics: VarMetrics; accountNo: string; confidence: "95" | "99"; horizon: "1" | "10" }) {
  const varFactor = metrics.source === "sample" ? (confidence === "99" ? 1.35 : 1) * (horizon === "10" ? 3.16 : 1) : 1;
  const assetClassVar = metrics.assetClassVar.map((item) => ({ ...item, value: item.value * varFactor }));
  const history = metrics.history.map((item) => ({ ...item, var: item.var * varFactor }));
  const kpis = [
    { label: "Total portfolio value", value: money(metrics.totalPortfolioValue), note: "Across all asset classes", icon: Landmark },
    { label: `Diversified VaR · ${confidence}%`, value: money(metrics.diversifiedVar * varFactor), note: `${horizon}-day holding period`, icon: ShieldAlert },
    { label: "Standalone VaR sum", value: money(metrics.standaloneVar * varFactor), note: "Before diversification", icon: Activity },
    { label: "Diversification benefit", value: money(metrics.diversificationBenefit * varFactor), note: "Risk offset across holdings", icon: Sparkles },
  ];
  return <main className="content">
    <div className="analytics-header"><div><span className="eyebrow">Portfolio manager</span><h1 className="page-title">Risk overview</h1><p className="page-subtitle">Monitor value at risk and portfolio exposure across asset classes.</p></div><span className="data-source"><span className="source-dot" style={{ background: metrics.source === "databricks" ? "#14785a" : undefined }} />{metrics.source === "databricks" ? "Databricks connected" : "Sample data"}</span></div>
    <form action="/analytics" className="panel filter-bar" method="get">
      <div className="form-field search-field"><FieldLabel htmlFor="accountNo">Investor account number</FieldLabel><Input defaultValue={accountNo === "demo" ? "" : accountNo} id="accountNo" name="accountNo" placeholder="Search account number" /></div>
      <div className="form-field"><FieldLabel htmlFor="confidence">Confidence</FieldLabel><Select defaultValue={confidence} id="confidence" name="confidence"><option value="95">95%</option><option value="99">99%</option></Select></div>
      <div className="form-field"><FieldLabel htmlFor="horizon">Horizon</FieldLabel><Select defaultValue={horizon} id="horizon" name="horizon"><option value="1">1-day</option><option value="10">10-day</option></Select></div>
      <Button type="submit"><Search size={14} /> Apply</Button>
    </form>
    <div className="kpi-grid">{kpis.map(({ label, value, note, icon: Icon }) => <Panel className="kpi-card" key={label}><div className="kpi-heading"><span>{label}</span><span className="kpi-icon"><Icon size={14} /></span></div><div className="kpi-value">{value}</div><div className="kpi-foot">{note}</div></Panel>)}</div>
    <div className="chart-grid">
      <Panel className="chart-panel"><div className="chart-heading"><div><h2>VaR by asset class</h2><p>{confidence}% confidence · {horizon}-day · $ thousands</p></div><span className="kpi-icon"><ArrowDownRight size={15} /></span></div><div className="chart-wrap short"><ResponsiveContainer height="100%" width="100%"><BarChart data={assetClassVar} margin={{ top: 8, right: 3, left: -18, bottom: 0 }}><CartesianGrid stroke="#e6ebf2" vertical={false} /><XAxis axisLine={false} dataKey="assetClass" tick={{ fill: "#718097", fontSize: 10 }} tickLine={false} tickMargin={10} /><YAxis axisLine={false} tick={{ fill: "#718097", fontSize: 10 }} tickLine={false} /><Tooltip contentStyle={{ border: "1px solid #dce3ec", borderRadius: 6, fontSize: 11 }} formatter={(value) => [`$${Number(value)}k`, "VaR"]} /><Bar dataKey="value" fill="#14785a" maxBarSize={38} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Panel>
      <Panel className="chart-panel"><div className="chart-heading"><div><h2>Historical VaR vs actual P&amp;L</h2><p>Daily values · $ thousands</p></div><div className="chart-legend"><span className="legend-item"><span className="legend-dot" /> VaR</span><span className="legend-item"><span className="legend-dot coral" /> Actual P&amp;L</span></div></div><div className="chart-wrap"><ResponsiveContainer height="100%" width="100%"><LineChart data={history} margin={{ top: 14, right: 8, left: -12, bottom: 0 }}><CartesianGrid stroke="#e6ebf2" vertical={false} /><XAxis axisLine={false} dataKey="date" tick={{ fill: "#718097", fontSize: 9 }} tickLine={false} tickMargin={10} /><YAxis axisLine={false} tick={{ fill: "#718097", fontSize: 9 }} tickLine={false} /><Tooltip contentStyle={{ border: "1px solid #dce3ec", borderRadius: 6, fontSize: 11 }} formatter={(value) => [`$${Number(value)}k`]} /><Line dataKey="var" dot={false} name="VaR" stroke="#14785a" strokeWidth={2.5} type="monotone" /><Line dataKey="pnl" dot={false} name="Actual P&L" stroke="#c98b32" strokeWidth={1.8} type="monotone" /></LineChart></ResponsiveContainer></div></Panel>
    </div>
    {metrics.notice && <p className="empty-note" role="status">{metrics.notice}</p>}
  </main>;
}