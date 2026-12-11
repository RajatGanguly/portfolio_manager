# Northstar Risk

Portfolio risk workspace built with the Next.js App Router, Tailwind CSS, and Recharts.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Sign-up stores a salted scrypt password hash in MySQL. Investor signup creates a linked `accounts` record with a generated `ACC-######` account number; manager signup does not create an investor account.

## Environment

Copy `.env.example` to `.env.local`, configure the MySQL connection, and set `SESSION_SECRET` to a unique random secret of at least 32 bytes.

After the supplied `create_table.sql` has created and seeded the trading tables, run `app/ignore/add_app_users.sql` once. It adds authentication without dropping existing trade data. Do not rerun the supplied seed script against a database containing data because its initial `DROP TABLE` statements are destructive.

## API

- `POST /api/auth/signup` — create an investor or portfolio manager; investors receive an account number.
- `POST /api/auth/login` — verify credentials and set the signed HTTP-only session cookie.
- `POST /api/auth/logout` — clear the session.
- `GET /api/profile` and `PUT /api/profile` — read or update the signed-in investor profile.
- `GET /api/investments` — return trade statistics for the investor account in the session.

Investor statistics are derived from the five trade tables and show trade counts, asset classes, currencies, and recent trade notionals. Notionals remain in their trade currencies; the schema does not contain prices or daily valuations, so these are not represented as market value, VaR, or P&L.

For live portfolio-manager VaR data, set `DATABRICKS_VAR_METRICS_URL` to a server-side endpoint that accepts `accountNo`, `confidence`, and `horizon` query parameters, and set `DATABRICKS_TOKEN`. Without both values, the manager dashboard displays labeled sample data. The endpoint must return `totalPortfolioValue`, `diversifiedVar`, `standaloneVar`, `diversificationBenefit`, `assetClassVar` (array of `{ assetClass, value }`), and `history` (array of `{ date, var, pnl }`).
