import { Suspense } from "react";
import { ArrowUpRight, BarChart3, CalendarClock, Coins, Layers3 } from "lucide-react";
import { WorkspaceShell } from "@/app/ui/workspace-shell";
import { getInvestorStatistics } from "@/lib/database";
import { requireRole } from "@/lib/session";

const dateLabel = (value: string | null) => value
  ? new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value))
  : "No trade activity";

const amountLabel = (amount: number, currency: string) => new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);

export default function InvestmentsPage() {
  return <Suspense fallback={<div className="content">Loading investment activity...</div>}><InvestmentActivity /></Suspense>;
}

async function InvestmentActivity() {
  const session = await requireRole("investor");
  const statistics = session.accountNumber ? await getInvestorStatistics(session.accountNumber) : null;
  if (!statistics) return <WorkspaceShell email={session.email} role="investor"><main className="content"><h1 className="page-title">Investments unavailable</h1><p className="page-subtitle">Your investor account could not be found in the portfolio database.</p></main></WorkspaceShell>;

  const cards = [
    { label: "Trade records", value: statistics.tradeCount.toLocaleString(), detail: "Across the five trade tables", icon: BarChart3 },
    { label: "Active asset classes", value: statistics.assetClassCount.toString(), detail: "With recorded trades", icon: Layers3 },
    { label: "Trade currencies", value: statistics.currencies.length.toString(), detail: statistics.currencies.join(", ") || "None recorded", icon: Coins },
    { label: "Latest activity", value: statistics.latestActivity ? dateLabel(statistics.latestActivity) : "No activity", detail: `${statistics.account.bookType.toLowerCase()} book`, icon: CalendarClock },
  ];
  const maxTrades = Math.max(...statistics.activityByAssetClass.map((item) => item.tradeCount), 1);

  return <WorkspaceShell email={session.email} role="investor"><main className="content">
    <div className="section-heading"><div><span className="eyebrow">Investor workspace</span><h1 className="page-title">Investment activity</h1><p className="page-subtitle">Trade records associated with your portfolio account.</p></div><span className="status-badge status-connected"><span className="source-dot" /> {statistics.account.accountNumber}</span></div>
    <div className="statistics-grid">{cards.map(({ label, value, detail, icon: Icon }) => <section className="panel statistic-card" key={label}><div className="statistic-heading"><span>{label}</span><span className="kpi-icon"><Icon size={15} /></span></div><div className="statistic-value">{value}</div><div className="kpi-foot">{detail}</div></section>)}</div>
    <div className="investment-columns">
      <section className="panel investment-panel"><div className="chart-heading"><div><h2>Activity by asset class</h2><p>Recorded trade events in your account</p></div></div>
        {statistics.activityByAssetClass.length ? <div className="activity-list">{statistics.activityByAssetClass.map((item) => <div className="activity-row" key={item.assetClass}><div className="activity-row-top"><strong>{item.assetClass}</strong><span>{item.tradeCount} trades</span></div><div aria-label={`${item.assetClass}: ${item.tradeCount} trades`} className="activity-track"><span style={{ width: `${Math.max(4, item.tradeCount / maxTrades * 100)}%` }} /></div><div className="activity-date">Latest: {dateLabel(item.latestActivity)}</div></div>)}</div> : <p className="activity-empty">No trades have been recorded for this account yet.</p>}
      </section>
      <section className="panel investment-panel"><div className="chart-heading"><div><h2>Recent trades</h2><p>Most recent records · amounts stay in trade currency</p></div></div>
        {statistics.recentTrades.length ? <div className="trade-list">{statistics.recentTrades.map((trade, index) => <div className="trade-row" key={`${trade.tradeDate}-${trade.assetClass}-${index}`}><div className="trade-symbol">{trade.assetClass.slice(0, 1)}</div><div className="trade-details"><strong>{trade.description}</strong><span>{trade.assetClass} · {dateLabel(trade.tradeDate)}</span></div><div className="trade-amount">{amountLabel(trade.amount, trade.currency)}<span>{trade.currency}</span></div><ArrowUpRight aria-hidden="true" className="trade-arrow" size={14} /></div>)}</div> : <p className="activity-empty">Recent trades will appear here when activity is recorded.</p>}
      </section>
    </div>
    <p className="investment-disclaimer">Trade amounts are indicative notionals in their original currencies, not current market values. The trade schema does not include daily valuations or P&amp;L history.</p>
  </main></WorkspaceShell>;
}