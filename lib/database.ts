import "server-only";

import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { createClient, type Client } from "@libsql/client";

export type UserRole = "investor" | "manager";
export type AppUser = { userId: number; email: string; role: UserRole; fullName: string; accountNumber: string | null };
export type InvestorProfile = { userId: number; email: string; fullName: string; phone: string; currency: "INR" | "USD"; accountNumber: string; bookType: "TRADING" | "BANKING" };
export type InvestorStatistics = {
  account: Pick<InvestorProfile, "accountNumber" | "currency" | "bookType">;
  tradeCount: number;
  assetClassCount: number;
  currencies: string[];
  latestActivity: string | null;
  activityByAssetClass: { assetClass: string; tradeCount: number; latestActivity: string | null }[];
  recentTrades: { assetClass: string; description: string; tradeDate: string; amount: number; currency: string }[];
};

type UserRow = { user_id: number; email: string; role: "INVESTOR" | "PORTFOLIO_MANAGER"; password_hash: string; full_name: string; account_number: string | null };
type ProfileRow = { userId: number; email: string; fullName: string; phone: string; currency: "INR" | "USD"; accountNumber: string; bookType: "TRADING" | "BANKING" };
type ActivityRow = { assetClass: string; tradeCount: number; latestActivity: string | null };
type TradeRow = { assetClass: string; description: string; tradeDate: string; amount: number; currency: string };

declare global {
  var northstarLibsqlClient: Client | undefined;
}

export class DatabaseError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "DatabaseError";
  }
}

export function getDatabase() {
  if (globalThis.northstarLibsqlClient) return globalThis.northstarLibsqlClient;
  const remoteUrl = process.env.TURSO_DATABASE_URL;
  if (process.env.VERCEL && !remoteUrl) throw new DatabaseError("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for Vercel.", 503);
  const localPath = resolve(process.cwd(), "data", "portfolio.db");
  if (!remoteUrl) mkdirSync(resolve(process.cwd(), "data"), { recursive: true });
  const client = createClient({
    url: remoteUrl ?? `file:${localPath}`,
    ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}),
    timeout: 5000,
  });
  globalThis.northstarLibsqlClient = client;
  return client;
}

function derivePassword(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await derivePassword(password, salt);
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

async function passwordMatches(password: string, stored: string) {
  const [algorithm, saltValue, keyValue] = stored.split("$");
  if (algorithm !== "scrypt" || !saltValue || !keyValue) return false;
  const expected = Buffer.from(keyValue, "base64url");
  const actual = await derivePassword(password, Buffer.from(saltValue, "base64url"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function normalizeUser(row: UserRow): AppUser {
  return { userId: row.user_id, email: row.email, role: row.role === "INVESTOR" ? "investor" : "manager", fullName: row.full_name, accountNumber: row.account_number };
}

export async function registerUser(input: { email: string; password: string; role: UserRole; fullName: string }) {
  const database = getDatabase();
  const passwordHash = await hashPassword(input.password);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const accountNumber = input.role === "investor" ? `ACC-${randomInt(100000, 1000000)}` : null;
    const transaction = await database.transaction("write");
    try {
      if (accountNumber) {
        await transaction.execute({
          sql: "INSERT INTO accounts (account_number, desk_name, base_currency, book_type) VALUES (?, ?, 'USD', 'TRADING')",
          args: [accountNumber, input.fullName.slice(0, 50)],
        });
      }
      const result = await transaction.execute({
        sql: "INSERT INTO app_users (email, password_hash, role, full_name, account_number) VALUES (?, ?, ?, ?, ?)",
        args: [input.email, passwordHash, input.role === "investor" ? "INVESTOR" : "PORTFOLIO_MANAGER", input.fullName, accountNumber],
      });
      await transaction.commit();
      return { userId: Number(result.lastInsertRowid), email: input.email, role: input.role, fullName: input.fullName, accountNumber } satisfies AppUser;
    } catch (error) {
      await transaction.rollback();
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("app_users.email")) throw new DatabaseError("An account with this email already exists.", 409);
      if (message.includes("accounts.account_number") && attempt < 5) continue;
      if (message.toLowerCase().includes("no such table")) throw new DatabaseError("Run scripts/migrate-mysql-to-libsql.mjs to initialize the database.", 503);
      throw error;
    } finally {
      transaction.close();
    }
  }
  throw new DatabaseError("Could not allocate a unique account number. Please retry.", 503);
}

export async function authenticateUser(email: string, password: string): Promise<AppUser | null> {
  const result = await getDatabase().execute({
    sql: "SELECT user_id, email, password_hash, role, full_name, account_number FROM app_users WHERE email = ? LIMIT 1",
    args: [email],
  });
  const rows = result.rows as unknown as UserRow[];
  const user = rows[0];
  if (!user || !(await passwordMatches(password, user.password_hash))) return null;
  return normalizeUser(user);
}

export async function getInvestorProfile(userId: number): Promise<InvestorProfile | null> {
  const result = await getDatabase().execute({
    sql: "SELECT u.user_id AS userId, u.email, u.full_name AS fullName, COALESCE(u.phone, '') AS phone, a.base_currency AS currency, a.account_number AS accountNumber, a.book_type AS bookType FROM app_users u JOIN accounts a ON a.account_number = u.account_number WHERE u.user_id = ? AND u.role = 'INVESTOR' LIMIT 1",
    args: [userId],
  });
  const rows = result.rows as unknown as ProfileRow[];
  const row = rows[0];
  if (!row) return null;
  return {
    userId: Number(row.userId),
    email: String(row.email),
    fullName: String(row.fullName),
    phone: String(row.phone),
    currency: row.currency,
    accountNumber: String(row.accountNumber),
    bookType: row.bookType,
  };
}

export async function updateInvestorProfile(input: { userId: number; accountNumber: string; email: string; fullName: string; phone: string; currency: "INR" | "USD" }) {
  const transaction = await getDatabase().transaction("write");
  try {
    const result = await transaction.execute({
      sql: "UPDATE app_users SET email = ?, full_name = ?, phone = ? WHERE user_id = ? AND account_number = ? AND role = 'INVESTOR'",
      args: [input.email, input.fullName, input.phone, input.userId, input.accountNumber],
    });
    if (result.rowsAffected !== 1) throw new DatabaseError("Investor account was not found.", 404);
    await transaction.execute({
      sql: "UPDATE accounts SET desk_name = ?, base_currency = ? WHERE account_number = ?",
      args: [input.fullName.slice(0, 50), input.currency, input.accountNumber],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("app_users.email")) throw new DatabaseError("That email address is already in use.", 409);
    throw error;
  } finally {
    transaction.close();
  }
}

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

export async function getInvestorStatistics(accountNumber: string): Promise<InvestorStatistics | null> {
  const database = getDatabase();
  const accountResult = await database.execute({
    sql: "SELECT account_number, base_currency, book_type FROM accounts WHERE account_number = ? LIMIT 1",
    args: [accountNumber],
  });
  const accounts = accountResult.rows as unknown as { account_number: string; base_currency: string; book_type: "TRADING" | "BANKING" }[];
  const account = accounts[0];
  if (!account) return null;

  const activitySql = `SELECT assetClass, COUNT(*) AS tradeCount, MAX(insertTime) AS latestActivity FROM (
    SELECT 'Equity' AS assetClass, insert_time AS insertTime FROM oltp_equity_trades WHERE account_number = ?
    UNION ALL SELECT 'Fixed income', insert_time FROM oltp_fixed_income_trades WHERE account_number = ?
    UNION ALL SELECT 'Foreign exchange', insert_time FROM oltp_fx_trades WHERE account_number = ?
    UNION ALL SELECT 'Commodities', insert_time FROM oltp_commodity_trades WHERE account_number = ?
    UNION ALL SELECT 'Options', insert_time FROM oltp_options_trades WHERE account_number = ?
  ) trades GROUP BY assetClass ORDER BY tradeCount DESC`;
  const activityParams = [accountNumber, accountNumber, accountNumber, accountNumber, accountNumber];
  const activityResult = await database.execute({ sql: activitySql, args: activityParams });
  const activityRows = activityResult.rows as unknown as ActivityRow[];

  const currencySql = `SELECT currency FROM (
    SELECT currency FROM oltp_equity_trades WHERE account_number = ?
    UNION SELECT currency FROM oltp_fixed_income_trades WHERE account_number = ?
    UNION SELECT substr(currency_pair, 1, instr(currency_pair, '/') - 1) AS currency FROM oltp_fx_trades WHERE account_number = ?
    UNION SELECT substr(currency_pair, instr(currency_pair, '/') + 1) AS currency FROM oltp_fx_trades WHERE account_number = ?
    UNION SELECT currency FROM oltp_commodity_trades WHERE account_number = ?
    UNION SELECT currency FROM oltp_options_trades WHERE account_number = ?
  ) currencies ORDER BY currency`;
  const currencyResult = await database.execute({ sql: currencySql, args: [...activityParams.slice(0, 2), accountNumber, accountNumber, accountNumber, accountNumber] });
  const currencyRows = currencyResult.rows as unknown as { currency: string }[];

  const recentSql = `SELECT assetClass, description, tradeDate, amount, currency FROM (
    SELECT 'Equity' AS assetClass, ticker || ' · ' || side AS description, insert_time AS tradeDate, round(quantity * execution_price, 2) AS amount, currency FROM oltp_equity_trades WHERE account_number = ?
    UNION ALL SELECT 'Fixed income', isin || ' · bond', insert_time, round(notional_amount * clean_price / 100, 2), currency FROM oltp_fixed_income_trades WHERE account_number = ?
    UNION ALL SELECT 'Foreign exchange', currency_pair || ' · ' || instrument_type, insert_time, round(base_notional, 2), substr(currency_pair, 1, 3) FROM oltp_fx_trades WHERE account_number = ?
    UNION ALL SELECT 'Commodities', commodity_code || ' · ' || side, insert_time, round(lots * contract_multiplier * trade_price, 2), currency FROM oltp_commodity_trades WHERE account_number = ?
    UNION ALL SELECT 'Options', underlying_asset || ' ' || option_type || ' · ' || side, insert_time, round(contracts * strike_price, 2), currency FROM oltp_options_trades WHERE account_number = ?
  ) recent ORDER BY tradeDate DESC LIMIT 10`;
  const recentResult = await database.execute({ sql: recentSql, args: activityParams });
  const recentRows = recentResult.rows as unknown as TradeRow[];

  const activityByAssetClass = activityRows.map((row) => ({ assetClass: row.assetClass, tradeCount: Number(row.tradeCount), latestActivity: formatDate(row.latestActivity) }));
  return {
    account: { accountNumber: account.account_number, currency: account.base_currency as "INR" | "USD", bookType: account.book_type },
    tradeCount: activityByAssetClass.reduce((sum, row) => sum + row.tradeCount, 0),
    assetClassCount: activityByAssetClass.length,
    currencies: currencyRows.map((row) => row.currency),
    latestActivity: activityByAssetClass.map((row) => row.latestActivity).filter((value): value is string => value !== null).sort().at(-1) ?? null,
    activityByAssetClass,
    recentTrades: recentRows.map((row) => ({ assetClass: row.assetClass, description: row.description, tradeDate: formatDate(row.tradeDate) ?? "", amount: Number(row.amount), currency: row.currency })),
  };
}
