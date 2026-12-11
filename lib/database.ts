import "server-only";

import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { createPool, type Pool, type RowDataPacket } from "mysql2/promise";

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

type UserRow = RowDataPacket & { user_id: number; email: string; role: "INVESTOR" | "PORTFOLIO_MANAGER"; password_hash: string; full_name: string; account_number: string | null };
type ProfileRow = RowDataPacket & { userId: number; email: string; fullName: string; phone: string; currency: "INR" | "USD"; accountNumber: string; bookType: "TRADING" | "BANKING" };
type ActivityRow = RowDataPacket & { assetClass: string; tradeCount: number; latestActivity: Date | string | null };
type CurrencyRow = RowDataPacket & { currency: string };
type TradeRow = RowDataPacket & { assetClass: string; description: string; tradeDate: Date | string; amount: number | string; currency: string };

declare global {
  var northstarMysqlPool: Pool | undefined;
}

export class DatabaseError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "DatabaseError";
  }
}

export function getPool() {
  if (globalThis.northstarMysqlPool) return globalThis.northstarMysqlPool;
  const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_USER || !DB_NAME) throw new DatabaseError("Configure DB_HOST, DB_USER, and DB_NAME before using the database.", 503);
  const pool = createPool({
    host: DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    user: DB_USER,
    password: DB_PASSWORD ?? "",
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true,
  });
  if (process.env.NODE_ENV !== "production") globalThis.northstarMysqlPool = pool;
  return pool;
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
  const pool = getPool();
  const passwordHash = await hashPassword(input.password);
  const connection = await pool.getConnection();
  try {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const accountNumber = input.role === "investor" ? `ACC-${randomInt(100000, 1000000)}` : null;
      try {
        await connection.beginTransaction();
        if (accountNumber) {
          await connection.execute(
            "INSERT INTO accounts (account_number, desk_name, base_currency, book_type) VALUES (?, ?, 'USD', 'TRADING')",
            [accountNumber, input.fullName.slice(0, 50)],
          );
        }
        const [result] = await connection.execute(
          "INSERT INTO app_users (email, password_hash, role, full_name, account_number) VALUES (?, ?, ?, ?, ?)",
          [input.email, passwordHash, input.role === "investor" ? "INVESTOR" : "PORTFOLIO_MANAGER", input.fullName, accountNumber],
        );
        await connection.commit();
        return { userId: (result as { insertId: number }).insertId, email: input.email, role: input.role, fullName: input.fullName, accountNumber } satisfies AppUser;
      } catch (error) {
        await connection.rollback();
        const mysqlError = error as { code?: string; message?: string };
        if (mysqlError.code === "ER_DUP_ENTRY" && mysqlError.message?.includes("uq_app_users_email")) {
          throw new DatabaseError("An account with this email already exists.", 409);
        }
        if (mysqlError.code === "ER_DUP_ENTRY" && attempt < 5) continue;
        if (mysqlError.code === "ER_NO_SUCH_TABLE") throw new DatabaseError("Run app/ignore/add_app_users.sql after creating the portfolio_manager tables.", 503);
        throw error;
      }
    }
    throw new DatabaseError("Could not allocate a unique account number. Please retry.", 503);
  } finally {
    connection.release();
  }
}

export async function authenticateUser(email: string, password: string): Promise<AppUser | null> {
  const [rows] = await getPool().execute<UserRow[]>(
    "SELECT user_id, email, password_hash, role, full_name, account_number FROM app_users WHERE email = ? LIMIT 1",
    [email],
  );
  const user = rows[0];
  if (!user || !(await passwordMatches(password, user.password_hash))) return null;
  return normalizeUser(user);
}

export async function getInvestorProfile(userId: number): Promise<InvestorProfile | null> {
  const [rows] = await getPool().execute<ProfileRow[]>(
    "SELECT u.user_id AS userId, u.email, u.full_name AS fullName, COALESCE(u.phone, '') AS phone, a.base_currency AS currency, a.account_number AS accountNumber, a.book_type AS bookType FROM app_users u JOIN accounts a ON a.account_number = u.account_number WHERE u.user_id = ? AND u.role = 'INVESTOR' LIMIT 1",
    [userId],
  );
  return rows[0] ?? null;
}

export async function updateInvestorProfile(input: { userId: number; accountNumber: string; email: string; fullName: string; phone: string; currency: "INR" | "USD" }) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      "UPDATE app_users SET email = ?, full_name = ?, phone = ? WHERE user_id = ? AND account_number = ? AND role = 'INVESTOR'",
      [input.email, input.fullName, input.phone, input.userId, input.accountNumber],
    );
    if ((result as { affectedRows: number }).affectedRows !== 1) throw new DatabaseError("Investor account was not found.", 404);
    await connection.execute("UPDATE accounts SET desk_name = ?, base_currency = ? WHERE account_number = ?", [input.fullName.slice(0, 50), input.currency, input.accountNumber]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    const mysqlError = error as { code?: string };
    if (mysqlError.code === "ER_DUP_ENTRY") throw new DatabaseError("That email address is already in use.", 409);
    throw error;
  } finally {
    connection.release();
  }
}

function formatDate(value: Date | string | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

export async function getInvestorStatistics(accountNumber: string): Promise<InvestorStatistics | null> {
  const pool = getPool();
  const [accounts] = await pool.execute<(RowDataPacket & { account_number: string; base_currency: string; book_type: "TRADING" | "BANKING" })[]>(
    "SELECT account_number, base_currency, book_type FROM accounts WHERE account_number = ? LIMIT 1", [accountNumber],
  );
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
  const [activityRows] = await pool.execute<ActivityRow[]>(activitySql, activityParams);

  const currencySql = `SELECT currency FROM (
    SELECT currency FROM oltp_equity_trades WHERE account_number = ?
    UNION SELECT currency FROM oltp_fixed_income_trades WHERE account_number = ?
    UNION SELECT SUBSTRING_INDEX(currency_pair, '/', 1) AS currency FROM oltp_fx_trades WHERE account_number = ?
    UNION SELECT SUBSTRING_INDEX(currency_pair, '/', -1) AS currency FROM oltp_fx_trades WHERE account_number = ?
    UNION SELECT currency FROM oltp_commodity_trades WHERE account_number = ?
    UNION SELECT currency FROM oltp_options_trades WHERE account_number = ?
  ) currencies ORDER BY currency`;
  const [currencyRows] = await pool.execute<CurrencyRow[]>(currencySql, [...activityParams.slice(0, 2), accountNumber, accountNumber, accountNumber, accountNumber]);

  const recentSql = `SELECT assetClass, description, tradeDate, amount, currency FROM (
    SELECT 'Equity' AS assetClass, CONCAT(ticker, ' · ', side) AS description, insert_time AS tradeDate, CAST(quantity * execution_price AS DECIMAL(20,2)) AS amount, currency FROM oltp_equity_trades WHERE account_number = ?
    UNION ALL SELECT 'Fixed income', CONCAT(isin, ' · bond'), insert_time, CAST(notional_amount * clean_price / 100 AS DECIMAL(20,2)), currency FROM oltp_fixed_income_trades WHERE account_number = ?
    UNION ALL SELECT 'Foreign exchange', CONCAT(currency_pair, ' · ', instrument_type), insert_time, CAST(base_notional AS DECIMAL(20,2)), LEFT(currency_pair, 3) FROM oltp_fx_trades WHERE account_number = ?
    UNION ALL SELECT 'Commodities', CONCAT(commodity_code, ' · ', side), insert_time, CAST(lots * contract_multiplier * trade_price AS DECIMAL(20,2)), currency FROM oltp_commodity_trades WHERE account_number = ?
    UNION ALL SELECT 'Options', CONCAT(underlying_asset, ' ', option_type, ' · ', side), insert_time, CAST(contracts * strike_price AS DECIMAL(20,2)), currency FROM oltp_options_trades WHERE account_number = ?
  ) recent ORDER BY tradeDate DESC LIMIT 10`;
  const [recentRows] = await pool.execute<TradeRow[]>(recentSql, activityParams);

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
