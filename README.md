# Ganguly Finance

Portfolio risk workspace built with the Next.js App Router, Tailwind CSS, and Recharts.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Sign-up stores a salted scrypt password hash in SQLite. Investor signup creates a linked `accounts` record with a generated `ACC-######` account number; manager signup does not create an investor account.

## Environment

Copy `.env.example` to `.env.local` and set `SESSION_SECRET` to a unique random secret of at least 32 bytes. Local development uses `data/portfolio.db`, which is excluded from Git.

To copy the existing MySQL database, set the optional `MYSQL_SOURCE_*` connection variables in `.env.local` (or keep the existing `DB_*` values), then run `npm run db:migrate:mysql`. These settings are used by the one-time migration script only; the app itself does not connect to MySQL. The script copies every row from `accounts`, `app_users`, and all five trade tables into `data/portfolio.db`, preserving primary keys and password hashes. It does not modify or delete MySQL data. Do not rerun the supplied seed script against a database containing data because its initial `DROP TABLE` statements are destructive.

For Vercel, provision a Turso/libSQL database and set `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `SESSION_SECRET` in Vercel project settings. Run the same migration command with the MySQL source variables and Turso target variables configured locally to copy the data to Turso. Vercel's local filesystem is ephemeral, so the local `.db` file is not suitable as a production database.

## API

- `POST /api/auth/signup` — create an investor or portfolio manager; investors receive an account number.
- `POST /api/auth/login` — verify credentials and set the signed HTTP-only session cookie.
- `POST /api/auth/logout` — clear the session.
- `GET /api/profile` and `PUT /api/profile` — read or update the signed-in investor profile.
- `GET /api/investments` — return trade statistics for the investor account in the session.

Investor statistics are derived from the five trade tables and show trade counts, asset classes, currencies, and recent trade notionals. Notionals remain in their trade currencies; the schema does not contain prices or daily valuations, so these are not represented as market value, VaR, or P&L.

For portfolio-manager analytics, configure `DATABRICKS_HOST`, `DATABRICKS_HTTP_PATH`, and `DATABRICKS_TOKEN` locally and in Vercel. The app uses Databricks Statement Execution to query `portfolio_manager.gold.gold_account_historical_var` and `portfolio_manager.gold.gold_account_var_scenarios` by account number and horizon. VaR is calculated as the positive loss at the selected empirical P&L quantile; the supplied gold schema has no market-value column, so the dashboard shows position coverage instead of portfolio value.
