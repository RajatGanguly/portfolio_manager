import "server-only";

export type Confidence = "95" | "99";
export type Horizon = "1" | "10";

export type GoldMetrics = {
  account: {
    accountNumber: string;
    deskName: string;
    bookType: string;
    baseCurrency: string;
    pricedPositionCount: number;
    unpricedPositionCount: number;
    totalPositionCount: number;
  };
  confidence: Confidence;
  horizon: Horizon;
  scenarioCount: number;
  diversifiedVar: number | null;
  standaloneVar: number | null;
  diversificationBenefit: number | null;
  assetClassVar: { assetClass: string; value: number }[];
  history: { date: string; var: number | null; pnl: number }[];
};

export type DatabricksMetricsResult =
  | { status: "ready"; metrics: GoldMetrics; notice?: string }
  | { status: "not-found" | "unconfigured" | "error"; notice: string };

type StatementResponse = {
  statement_id?: string;
  status?: { state?: string; error?: { message?: string } };
  manifest?: { schema?: { columns?: { name: string }[] }; truncated?: boolean };
  result?: { data_array?: (string | null)[][] };
};

type ScenarioRow = { scenario_date: string | null; asset_class: string | null; pnl_base_currency: string | null };
type AccountRow = {
  account_number: string;
  desk_name: string;
  book_type: string;
  base_currency: string;
  priced_position_count: string;
  unpriced_position_count: string;
  total_position_count: string;
};
type JoinedGoldRow = AccountRow & ScenarioRow;

const query = `
SELECT
  a.account_number AS account_number,
  a.desk_name AS desk_name,
  a.book_type AS book_type,
  a.base_currency AS base_currency,
  a.priced_position_count AS priced_position_count,
  a.unpriced_position_count AS unpriced_position_count,
  a.total_position_count AS total_position_count,
  s.scenario_date AS scenario_date,
  s.asset_class AS asset_class,
  s.pnl_base_currency AS pnl_base_currency
FROM (
  SELECT account_number, desk_name, book_type, base_currency,
         priced_position_count, unpriced_position_count, total_position_count
  FROM portfolio_manager.gold.gold_account_historical_var
  WHERE account_number = :summary_account
) a
LEFT JOIN (
  SELECT account_number, scenario_date, asset_class, pnl_base_currency
  FROM portfolio_manager.gold.gold_account_var_scenarios
  WHERE account_number = :scenario_account AND horizon_days = :horizon_days
) s ON a.account_number = s.account_number
ORDER BY s.scenario_date ASC, s.asset_class ASC
LIMIT 10000`;

function parseNumber(value: string | null | undefined) {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function calculateVaR(pnls: number[], confidence: Confidence): number | null {
  if (!pnls.length) return null;
  const sorted = [...pnls].sort((a, b) => a - b);
  const position = (1 - Number(confidence) / 100) * (sorted.length - 1);
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const fraction = position - lowerIndex;
  const lowerTail = sorted[lowerIndex] + (sorted[upperIndex] - sorted[lowerIndex]) * fraction;
  return Math.max(0, -lowerTail);
}

function rowsFromResponse(response: StatementResponse): Record<string, string | null>[] {
  const columns = response.manifest?.schema?.columns?.map((column) => column.name) ?? [];
  return (response.result?.data_array ?? []).map((values) =>
    Object.fromEntries(columns.map((column, index) => [column, values[index] ?? null])) as Record<string, string | null>,
  );
}

async function submitStatement(host: string, token: string, warehouseId: string, accountNo: string, horizon: Horizon) {
  const endpoint = new URL("/api/2.0/sql/statements", host);
  const response = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      statement: query,
      warehouse_id: warehouseId,
      wait_timeout: "5s",
      on_wait_timeout: "CONTINUE",
      disposition: "INLINE",
      format: "JSON_ARRAY",
      row_limit: 10000,
      parameters: [
        { name: "summary_account", value: accountNo, type: "STRING" },
        { name: "scenario_account", value: accountNo, type: "STRING" },
        { name: "horizon_days", value: horizon, type: "INT" },
      ],
    }),
  });
  const body = await response.json() as StatementResponse;
  if (!response.ok) throw new Error(`Databricks returned HTTP ${response.status}.`);
  if (body.status?.state === "FAILED") throw new Error(body.status.error?.message ?? "Databricks query failed.");
  if (body.status?.state === "SUCCEEDED") return body;
  if (!body.statement_id) throw new Error("Databricks did not return a statement ID.");

  const statusUrl = new URL(`/api/2.0/sql/statements/${encodeURIComponent(body.statement_id)}`, host);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const statusResponse = await fetch(statusUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: { Authorization: `Bearer ${token}` },
    });
    const statusBody = await statusResponse.json() as StatementResponse;
    if (!statusResponse.ok) throw new Error(`Databricks status request returned HTTP ${statusResponse.status}.`);
    if (statusBody.status?.state === "FAILED") throw new Error(statusBody.status.error?.message ?? "Databricks query failed.");
    if (statusBody.status?.state === "SUCCEEDED") return statusBody;
  }
  throw new Error("Databricks query is still running; retry in a moment.");
}

export async function getDatabricksVarMetrics(accountNo: string, filters: { confidence: Confidence; horizon: Horizon }): Promise<DatabricksMetricsResult> {
  const hostValue = process.env.DATABRICKS_HOST;
  const httpPath = process.env.DATABRICKS_HTTP_PATH;
  const token = process.env.DATABRICKS_TOKEN;
  if (!hostValue || !httpPath || !token) {
    return { status: "unconfigured", notice: "Set DATABRICKS_HOST, DATABRICKS_HTTP_PATH, and DATABRICKS_TOKEN in the deployment environment." };
  }

  try {
    const host = new URL(hostValue).origin;
    const warehouseId = httpPath.match(/\/warehouses\/([^/?]+)/)?.[1];
    if (!warehouseId) return { status: "unconfigured", notice: "DATABRICKS_HTTP_PATH must include /sql/.../warehouses/<warehouse-id>." };

    const statement = await submitStatement(host, token, warehouseId, accountNo, filters.horizon);
    const rows = rowsFromResponse(statement) as unknown as JoinedGoldRow[];
    if (!rows.length) return { status: "not-found", notice: `No gold-layer account summary found for ${accountNo}.` };

    const first = rows[0];
    const account: GoldMetrics["account"] = {
      accountNumber: first.account_number,
      deskName: first.desk_name,
      bookType: first.book_type,
      baseCurrency: first.base_currency,
      pricedPositionCount: parseNumber(first.priced_position_count),
      unpricedPositionCount: parseNumber(first.unpriced_position_count),
      totalPositionCount: parseNumber(first.total_position_count),
    };

    const scenarios = rows.filter((row) => row.scenario_date && row.asset_class && row.pnl_base_currency !== null).map((row) => ({
      date: String(row.scenario_date),
      assetClass: String(row.asset_class),
      pnl: parseNumber(row.pnl_base_currency),
    }));
    const portfolioTotalsByDate = new Map<string, number>();
    const componentsByDate = new Map<string, number>();
    const pnlByAssetClass = new Map<string, number[]>();
    for (const scenario of scenarios) {
      if (scenario.assetClass.toLowerCase() === "portfolio_total") {
        portfolioTotalsByDate.set(scenario.date, scenario.pnl);
        continue;
      }
      componentsByDate.set(scenario.date, (componentsByDate.get(scenario.date) ?? 0) + scenario.pnl);
      pnlByAssetClass.set(scenario.assetClass, [...(pnlByAssetClass.get(scenario.assetClass) ?? []), scenario.pnl]);
    }

    const portfolioPnlByDate = portfolioTotalsByDate.size ? portfolioTotalsByDate : componentsByDate;
    const dailyPnl = [...portfolioPnlByDate.entries()].sort(([firstDate], [secondDate]) => firstDate.localeCompare(secondDate)).map(([date, pnl]) => ({ date, pnl }));
    const assetClassVar = [...pnlByAssetClass.entries()].map(([assetClass, pnls]) => ({ assetClass, value: calculateVaR(pnls, filters.confidence) ?? 0 }));
    const diversifiedVar = calculateVaR(dailyPnl.map((item) => item.pnl), filters.confidence);
    const standaloneVar = assetClassVar.length ? assetClassVar.reduce((sum, item) => sum + item.value, 0) : null;
    const history = dailyPnl.map((item, index) => ({
      date: item.date,
      pnl: item.pnl,
      var: calculateVaR(dailyPnl.slice(Math.max(0, index - 19), index + 1).map((point) => point.pnl), filters.confidence),
    }));

    return {
      status: "ready",
      metrics: {
        account,
        confidence: filters.confidence,
        horizon: filters.horizon,
        scenarioCount: dailyPnl.length,
        diversifiedVar,
        standaloneVar,
        diversificationBenefit: diversifiedVar === null || standaloneVar === null ? null : standaloneVar - diversifiedVar,
        assetClassVar,
        history,
      },
      ...(statement.manifest?.truncated ? { notice: "Scenario result was truncated at 10,000 rows; narrow the source query for a complete VaR estimate." } : {}),
    };
  } catch (error) {
    return { status: "error", notice: error instanceof Error ? error.message : "Unable to read Databricks gold-layer data." };
  }
}