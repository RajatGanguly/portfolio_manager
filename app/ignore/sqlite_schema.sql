PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
    account_number TEXT PRIMARY KEY,
    desk_name TEXT NOT NULL,
    base_currency TEXT NOT NULL CHECK (length(base_currency) = 3),
    book_type TEXT NOT NULL CHECK (book_type IN ('TRADING', 'BANKING')),
    insert_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('INVESTOR', 'PORTFOLIO_MANAGER')),
    full_name TEXT NOT NULL,
    phone TEXT,
    account_number TEXT UNIQUE REFERENCES accounts(account_number),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oltp_equity_trades (
    trade_id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_number TEXT NOT NULL REFERENCES accounts(account_number),
    ticker TEXT NOT NULL,
    exchange TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    quantity REAL NOT NULL,
    execution_price REAL NOT NULL,
    currency TEXT NOT NULL,
    beta REAL,
    insert_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_eq_acc_time ON oltp_equity_trades(account_number, insert_time);

CREATE TABLE IF NOT EXISTS oltp_fixed_income_trades (
    trade_id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_number TEXT NOT NULL REFERENCES accounts(account_number),
    isin TEXT NOT NULL,
    issuer_rating TEXT,
    notional_amount REAL NOT NULL,
    clean_price REAL NOT NULL,
    coupon_rate REAL NOT NULL,
    maturity_date TEXT NOT NULL,
    modified_duration REAL,
    currency TEXT NOT NULL,
    insert_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_fi_acc_time ON oltp_fixed_income_trades(account_number, insert_time);

CREATE TABLE IF NOT EXISTS oltp_fx_trades (
    trade_id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_number TEXT NOT NULL REFERENCES accounts(account_number),
    currency_pair TEXT NOT NULL,
    base_notional REAL NOT NULL,
    contract_rate REAL NOT NULL,
    value_date TEXT NOT NULL,
    instrument_type TEXT NOT NULL CHECK (instrument_type IN ('SPOT', 'FORWARD')),
    insert_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_fx_acc_time ON oltp_fx_trades(account_number, insert_time);

CREATE TABLE IF NOT EXISTS oltp_commodity_trades (
    trade_id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_number TEXT NOT NULL REFERENCES accounts(account_number),
    commodity_code TEXT NOT NULL,
    contract_month TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    lots REAL NOT NULL,
    contract_multiplier REAL NOT NULL,
    trade_price REAL NOT NULL,
    currency TEXT NOT NULL,
    insert_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_comm_acc_time ON oltp_commodity_trades(account_number, insert_time);

CREATE TABLE IF NOT EXISTS oltp_options_trades (
    trade_id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_number TEXT NOT NULL REFERENCES accounts(account_number),
    underlying_asset TEXT NOT NULL,
    option_type TEXT NOT NULL CHECK (option_type IN ('CALL', 'PUT')),
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    contracts REAL NOT NULL,
    strike_price REAL NOT NULL,
    expiry_date TEXT NOT NULL,
    implied_vol REAL NOT NULL,
    delta REAL,
    gamma REAL,
    vega REAL,
    currency TEXT NOT NULL,
    insert_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_opt_acc_time ON oltp_options_trades(account_number, insert_time);