"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowDownRight, BadgeAlert, ChartNoAxesCombined, Search, ShieldAlert, Sparkles } from "lucide-react";
import { Button, FieldLabel, Input, Panel, Select } from "@/app/ui/primitives";
import type { DatabricksMetricsResult } from "@/lib/databricks";

const money = (value: number | null, currency: string) => value === null
  ? "Not available"
  : new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0, notation: "compact" }).format(value);

export function AnalyticsDashboard({ metrics, accountNo, confidence, horizon }: { metrics: DatabricksMetricsResult | null; accountNo: string; confidence: "95" | "99"; horizon: "1" | "10" }) {
  const gold = metrics?.status === "ready" ? metrics.metrics : null;
  const currency = gold?.account.baseCurrency ?? "USD";
  const assetClassVar = gold?.assetClassVar.map((item) => ({
    ...item,
    assetClass: item.assetClass.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
  })) ?? [];
  const pricedCoverage = gold?.account.totalPositionCount
    ? gold.account.pricedPositionCount / gold.account.totalPositionCount * 100
    : null;
  const kpis = gold ? [
    { label: `Diversified VaR · ${confidence}%`, value: money(gold.diversifiedVar, currency), note: `Derived from ${horizon}-day portfolio P&L`, icon: ShieldAlert },
    { label: "Standalone VaR sum", value: money(gold.standaloneVar, currency), note: "Sum of asset-class VaR estimates", icon: Activity },
    { label: "Diversification benefit", value: money(gold.diversificationBenefit, currency), note: "Standalone less diversified VaR", icon: Sparkles },
    { label: "Priced position coverage", value: pricedCoverage === null ? "Not available" : `${pricedCoverage.toFixed(1)}%`, note: `${gold.account.pricedPositionCount} of ${gold.account.totalPositionCount} positions priced`, icon: ChartNoAxesCombined },
  ] : [];
  const sourceLabel = metrics?.status === "ready"
    ? "Databricks gold layer"
    : metrics?.status === "unconfigured"
      ? "Databricks not configured"
      : metrics?.status === "error"
        ? "Databricks unavailable"
        : "Enter an account number";

  return <main className="content">
    <div className="analytics-header"><div><span className="eyebrow">Portfolio manager</span><h1 className="page-title">Gold-layer insights</h1><p className="page-subtitle">VaR and portfolio coverage derived from Databricks account scenarios.</p></div><span className="data-source"><span className="source-dot" style={{ background: metrics?.status === "ready" ? "#14785a" : undefined }} />{sourceLabel}</span></div>
    <form action="/analytics" className="panel filter-bar" method="get">
      <div className="form-field search-field"><FieldLabel htmlFor="accountNo">Investor account number</FieldLabel><Input defaultValue={accountNo === "demo" ? "" : accountNo} id="accountNo" name="accountNo" placeholder="Search account number" /></div>
      <div className="form-field"><FieldLabel htmlFor="confidence">Confidence</FieldLabel><Select defaultValue={confidence} id="confidence" name="confidence"><option value="95">95%</option><option value="99">99%</option></Select></div>
      <div className="form-field"><FieldLabel htmlFor="horizon">Horizon</FieldLabel><Select defaultValue={horizon} id="horizon" name="horizon"><option value="1">1-day</option><option value="10">10-day</option></Select></div>
      <Button type="submit"><Search size={14} /> Apply</Button>
    </form>
    {!accountNo && <Panel className="analytics-empty"><div className="analytics-empty-icon"><Search size={17} /></div><h2>Look up an investor portfolio</h2><p>Enter an account number to query VaR scenarios and position coverage from the Databricks gold layer.</p></Panel>}
    {metrics && metrics.status !== "ready" && <section className="panel analytics-empty" role="status"><div className="analytics-empty-icon"><BadgeAlert size={17} /></div><h2>{metrics.status === "not-found" ? "Account not found" : metrics.status === "unconfigured" ? "Databricks connection required" : "Could not load gold-layer data"}</h2><p>{metrics.notice}</p></section>}
    {gold && <>
      <div className="account-context"><span><strong>{gold.account.deskName}</strong> · {gold.account.bookType}</span><span>{gold.account.baseCurrency} base currency</span><span>{gold.scenarioCount.toLocaleString()} portfolio observations</span></div>
      <div className="kpi-grid">{kpis.map(({ label, value, note, icon: Icon }) => <Panel className="kpi-card" key={label}><div className="kpi-heading"><span>{label}</span><span className="kpi-icon"><Icon size={14} /></span></div><div className="kpi-value">{value}</div><div className="kpi-foot">{note}</div></Panel>)}</div>
      <div className="chart-grid">
        <Panel className="chart-panel"><div className="chart-heading"><div><h2>VaR by asset class</h2><p>{confidence}% confidence · {horizon}-day · {currency}</p></div><span className="kpi-icon"><ArrowDownRight size={15} /></span></div>
          {assetClassVar.length ? <div className="chart-wrap short"><ResponsiveContainer height="100%" width="100%"><BarChart data={assetClassVar} margin={{ top: 8, right: 3, left: -18, bottom: 48 }}><CartesianGrid stroke="#e6ebf2" vertical={false} /><XAxis axisLine={false} dataKey="assetClass" interval={0} angle={-22} height={62} textAnchor="end" tick={{ fill: "#718097", fontSize: 9 }} tickLine={false} tickMargin={8} /><YAxis axisLine={false} tick={{ fill: "#718097", fontSize: 10 }} tickLine={false} /><Tooltip contentStyle={{ border: "1px solid #dce3ec", borderRadius: 6, fontSize: 11 }} formatter={(value) => [money(Number(value), currency), "VaR"]} /><Bar dataKey="value" fill="#14785a" maxBarSize={38} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p className="chart-empty">No P&amp;L scenarios for this horizon.</p>}
        </Panel>
        <Panel className="chart-panel"><div className="chart-heading"><div><h2>Historical portfolio VaR vs P&amp;L</h2><p>Rolling 20-observation VaR · {currency}</p></div><div className="chart-legend"><span className="legend-item"><span className="legend-dot" /> VaR</span><span className="legend-item"><span className="legend-dot coral" /> Portfolio P&amp;L</span></div></div>
          {gold.history.length ? <div className="chart-wrap"><ResponsiveContainer height="100%" width="100%"><LineChart data={gold.history} margin={{ top: 14, right: 8, left: -12, bottom: 0 }}><CartesianGrid stroke="#e6ebf2" vertical={false} /><XAxis axisLine={false} dataKey="date" tick={{ fill: "#718097", fontSize: 9 }} tickLine={false} tickMargin={10} /><YAxis axisLine={false} tick={{ fill: "#718097", fontSize: 9 }} tickLine={false} /><Tooltip contentStyle={{ border: "1px solid #dce3ec", borderRadius: 6, fontSize: 11 }} formatter={(value) => [money(Number(value), currency)]} /><Line dataKey="var" dot={false} name="VaR" stroke="#14785a" strokeWidth={2.5} type="monotone" /><Line dataKey="pnl" dot={false} name="Portfolio P&L" stroke="#c98b32" strokeWidth={1.8} type="monotone" /></LineChart></ResponsiveContainer></div> : <p className="chart-empty">No dated P&amp;L scenarios are available.</p>}
        </Panel>
      </div>
      <p className="metrics-method">VaR is calculated as the positive loss at the selected empirical P&amp;L quantile. Diversification benefit is standalone VaR less portfolio VaR. Market value is not available in the supplied gold schema.</p>
    </>}
  </main>;
}