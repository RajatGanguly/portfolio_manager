import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createClient } from "@libsql/client";
import mysql from "mysql2/promise";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");
loadEnvConfig(process.cwd());

const source = await mysql.createConnection({
  host: process.env.MYSQL_SOURCE_HOST ?? process.env.DB_HOST,
  port: Number(process.env.MYSQL_SOURCE_PORT ?? process.env.DB_PORT ?? 3306),
  user: process.env.MYSQL_SOURCE_USER ?? process.env.DB_USER,
  password: process.env.MYSQL_SOURCE_PASSWORD ?? process.env.DB_PASSWORD,
  database: process.env.MYSQL_SOURCE_DATABASE ?? process.env.DB_NAME,
  dateStrings: true,
});

const remoteUrl = process.env.TURSO_DATABASE_URL;
const localPath = resolve(process.cwd(), "data", "portfolio.db");
if (!remoteUrl) mkdirSync(resolve(process.cwd(), "data"), { recursive: true });
const target = createClient({
  url: remoteUrl ?? `file:${localPath}`,
  ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}),
});

const tables = [
  { name: "accounts", key: "account_number", columns: ["account_number", "desk_name", "base_currency", "book_type", "insert_time"] },
  { name: "app_users", key: "user_id", columns: ["user_id", "email", "password_hash", "role", "full_name", "phone", "account_number", "created_at"] },
  { name: "oltp_equity_trades", key: "trade_id", columns: ["trade_id", "account_number", "ticker", "exchange", "side", "quantity", "execution_price", "currency", "beta", "insert_time"] },
  { name: "oltp_fixed_income_trades", key: "trade_id", columns: ["trade_id", "account_number", "isin", "issuer_rating", "notional_amount", "clean_price", "coupon_rate", "maturity_date", "modified_duration", "currency", "insert_time"] },
  { name: "oltp_fx_trades", key: "trade_id", columns: ["trade_id", "account_number", "currency_pair", "base_notional", "contract_rate", "value_date", "instrument_type", "insert_time"] },
  { name: "oltp_commodity_trades", key: "trade_id", columns: ["trade_id", "account_number", "commodity_code", "contract_month", "side", "lots", "contract_multiplier", "trade_price", "currency", "insert_time"] },
  { name: "oltp_options_trades", key: "trade_id", columns: ["trade_id", "account_number", "underlying_asset", "option_type", "side", "contracts", "strike_price", "expiry_date", "implied_vol", "delta", "gamma", "vega", "currency", "insert_time"] },
];

function valueForSqlite(value) {
  if (value instanceof Date) return value.toISOString().replace("T", " ").replace("Z", "");
  if (Buffer.isBuffer(value)) return new Uint8Array(value);
  return value;
}

try {
  await target.executeMultiple(readFileSync(resolve("app", "ignore", "sqlite_schema.sql"), "utf8"));
  for (const table of tables) {
    const columns = table.columns.map((column) => `\`${column}\``).join(", ");
    const [rows] = await source.query(`SELECT ${columns} FROM \`${table.name}\` ORDER BY \`${table.key}\``);
    const updates = table.columns.filter((column) => column !== table.key).map((column) => `\`${column}\` = excluded.\`${column}\``).join(", ");
    const statement = `INSERT INTO \`${table.name}\` (${columns}) VALUES (${table.columns.map(() => "?").join(", ")}) ON CONFLICT(\`${table.key}\`) DO UPDATE SET ${updates}`;
    const transaction = await target.transaction("write");
    try {
      for (const row of rows) await transaction.execute({ sql: statement, args: table.columns.map((column) => valueForSqlite(row[column])) });
      await transaction.commit();
    } finally {
      transaction.close();
    }
    const result = await target.execute(`SELECT COUNT(*) AS count FROM \`${table.name}\``);
    console.log(`${table.name}: copied ${rows.length}; target has ${result.rows[0].count}`);
  }
} finally {
  target.close();
  await source.end();
}