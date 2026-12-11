import "server-only";

export type VarMetrics = {
  source: "sample" | "databricks"; totalPortfolioValue: number; diversifiedVar: number; standaloneVar: number; diversificationBenefit: number;
  assetClassVar: { assetClass: string; value: number }[]; history: { date: string; var: number; pnl: number }[]; notice?: string;
};

const demoMetrics: VarMetrics = {
  source: "sample", totalPortfolioValue: 12840000, diversifiedVar: 1240000, standaloneVar: 2080000, diversificationBenefit: 840000,
  assetClassVar: [{ assetClass: "Equity", value: 520 }, { assetClass: "Fixed income", value: 286 }, { assetClass: "Commodities", value: 198 }, { assetClass: "FX", value: 142 }, { assetClass: "Alternatives", value: 94 }],
  history: [{ date: "Nov 12", var: 1120, pnl: -340 }, { date: "Nov 13", var: 1150, pnl: 185 }, { date: "Nov 14", var: 1180, pnl: -520 }, { date: "Nov 17", var: 1160, pnl: 270 }, { date: "Nov 18", var: 1210, pnl: -160 }, { date: "Nov 19", var: 1190, pnl: 380 }, { date: "Nov 20", var: 1240, pnl: -710 }, { date: "Nov 21", var: 1220, pnl: 95 }, { date: "Nov 24", var: 1280, pnl: -260 }, { date: "Nov 25", var: 1240, pnl: 440 }, { date: "Nov 26", var: 1310, pnl: -190 }, { date: "Nov 27", var: 1240, pnl: 320 }],
};

type Filters = { confidence: "95" | "99"; horizon: "1" | "10" };
export async function getDatabricksVarMetrics(accountNo: string, filters: Filters = { confidence: "95", horizon: "1" }): Promise<VarMetrics> {
  const endpoint = process.env.DATABRICKS_VAR_METRICS_URL;
  const token = process.env.DATABRICKS_TOKEN;
  if (!endpoint || !token) return demoMetrics;
  try {
    const url = new URL(endpoint);
    url.searchParams.set("accountNo", accountNo);
    url.searchParams.set("confidence", filters.confidence);
    url.searchParams.set("horizon", filters.horizon);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Databricks returned ${response.status}`);
    const data = await response.json() as Omit<VarMetrics, "source">;
    if (!Array.isArray(data.assetClassVar) || !Array.isArray(data.history)) throw new Error("Unexpected metrics response shape");
    return { ...data, source: "databricks" };
  } catch {
    return { ...demoMetrics, notice: "Databricks could not be reached. Showing sample metrics." };
  }
}