CREATE DATABASE IF NOT EXISTS portfolio_manager;
USE portfolio_manager;

-- Drop tables in reverse dependency order if re-running
DROP TABLE IF EXISTS oltp_options_trades;
DROP TABLE IF EXISTS oltp_commodity_trades;
DROP TABLE IF EXISTS oltp_fx_trades;
DROP TABLE IF EXISTS oltp_fixed_income_trades;
DROP TABLE IF EXISTS oltp_equity_trades;
DROP TABLE IF EXISTS accounts;

-- 0. Master Account Reference Table
CREATE TABLE accounts (
    account_number VARCHAR(20) PRIMARY KEY,
    desk_name VARCHAR(50) NOT NULL,
    base_currency CHAR(3) NOT NULL,
    book_type ENUM('TRADING', 'BANKING') NOT NULL,
    insert_time DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) NOT NULL
) ENGINE=InnoDB;

-- 1. Equities Positions / Trades
CREATE TABLE oltp_equity_trades (
    trade_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL,
    ticker VARCHAR(15) NOT NULL,
    exchange VARCHAR(10) NOT NULL,
    side ENUM('BUY', 'SELL') NOT NULL,
    quantity DECIMAL(18, 4) NOT NULL,
    execution_price DECIMAL(18, 6) NOT NULL,
    currency CHAR(3) NOT NULL,
    beta DECIMAL(8, 4),
    insert_time DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) NOT NULL,
    INDEX idx_eq_acc_time (account_number, insert_time),
    CONSTRAINT fk_eq_account FOREIGN KEY (account_number) REFERENCES accounts(account_number)
) ENGINE=InnoDB;

-- 2. Fixed Income (Bonds) Trades
CREATE TABLE oltp_fixed_income_trades (
    trade_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL,
    isin VARCHAR(12) NOT NULL,
    issuer_rating VARCHAR(5),
    notional_amount DECIMAL(18, 2) NOT NULL,
    clean_price DECIMAL(10, 4) NOT NULL,
    coupon_rate DECIMAL(6, 4) NOT NULL,
    maturity_date DATE NOT NULL,
    modified_duration DECIMAL(8, 4),
    currency CHAR(3) NOT NULL,
    insert_time DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) NOT NULL,
    INDEX idx_fi_acc_time (account_number, insert_time),
    CONSTRAINT fk_fi_account FOREIGN KEY (account_number) REFERENCES accounts(account_number)
) ENGINE=InnoDB;

-- 3. Foreign Exchange (FX Spot & Forwards)
CREATE TABLE oltp_fx_trades (
    trade_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL,
    currency_pair CHAR(7) NOT NULL,
    base_notional DECIMAL(18, 2) NOT NULL,
    contract_rate DECIMAL(18, 8) NOT NULL,
    value_date DATE NOT NULL,
    instrument_type ENUM('SPOT', 'FORWARD') NOT NULL,
    insert_time DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) NOT NULL,
    INDEX idx_fx_acc_time (account_number, insert_time),
    CONSTRAINT fk_fx_account FOREIGN KEY (account_number) REFERENCES accounts(account_number)
) ENGINE=InnoDB;

-- 4. Commodities Futures/Spot Trades
CREATE TABLE oltp_commodity_trades (
    trade_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL,
    commodity_code VARCHAR(15) NOT NULL,
    contract_month VARCHAR(7) NOT NULL,
    side ENUM('BUY', 'SELL') NOT NULL,
    lots DECIMAL(12, 2) NOT NULL,
    contract_multiplier DECIMAL(12, 2) NOT NULL,
    trade_price DECIMAL(18, 4) NOT NULL,
    currency CHAR(3) NOT NULL,
    insert_time DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) NOT NULL,
    INDEX idx_comm_acc_time (account_number, insert_time),
    CONSTRAINT fk_comm_account FOREIGN KEY (account_number) REFERENCES accounts(account_number)
) ENGINE=InnoDB;

-- 5. Derivatives (Options) Trades
CREATE TABLE oltp_options_trades (
    trade_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL,
    underlying_asset VARCHAR(20) NOT NULL,
    option_type ENUM('CALL', 'PUT') NOT NULL,
    side ENUM('BUY', 'SELL') NOT NULL,
    contracts DECIMAL(14, 2) NOT NULL,
    strike_price DECIMAL(18, 6) NOT NULL,
    expiry_date DATE NOT NULL,
    implied_vol DECIMAL(8, 6) NOT NULL,
    delta DECIMAL(8, 6),
    gamma DECIMAL(8, 6),
    vega DECIMAL(12, 4),
    currency CHAR(3) NOT NULL,
    insert_time DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) NOT NULL,
    INDEX idx_opt_acc_time (account_number, insert_time),
    CONSTRAINT fk_opt_account FOREIGN KEY (account_number) REFERENCES accounts(account_number)
) ENGINE=InnoDB;







-- 0. Populate 20 Master Accounts (ACC-1001 to ACC-1020)
INSERT INTO accounts (account_number, desk_name, base_currency, book_type, insert_time)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 20
)
SELECT 
    CONCAT('ACC-', 1000 + n),
    ELT(1 + (n % 4), 'Global Equities Desk', 'Global Macro & Rates', 'Multi-Asset Prop', 'EM Cross-Asset'),
    ELT(1 + (n % 3), 'USD', 'EUR', 'INR'),
    IF(n <= 18, 'TRADING', 'BANKING'),
    TIMESTAMPADD(MILLISECOND, n * 150, '2026-12-11 08:30:00.000')
FROM seq;

-- 1. Populate 120 Equity Trades across ACC-1001..ACC-1020
INSERT INTO oltp_equity_trades (account_number, ticker, exchange, side, quantity, execution_price, currency, beta, insert_time)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 120
)
SELECT 
    CONCAT('ACC-', 1001 + (n % 20)),
    ELT(1 + (n % 8), 'AAPL', 'MSFT', 'NVDA', 'RELIANCE', 'TCS', 'SAP', 'HSBA', 'SPY'),
    ELT(1 + (n % 8), 'NASDAQ', 'NASDAQ', 'NASDAQ', 'NSE', 'NSE', 'XETRA', 'LSE', 'NYSE'),
    IF(n % 3 = 0, 'SELL', 'BUY'),
    ROUND(100 + (RAND(n) * 4900), 2),
    ROUND(50 + (RAND(n * 2) * 1500), 4),
    ELT(1 + (n % 8), 'USD', 'USD', 'USD', 'INR', 'INR', 'EUR', 'GBP', 'USD'),
    ROUND(0.75 + (RAND(n * 3) * 0.85), 4),
    TIMESTAMPADD(MILLISECOND, n * 1450, '2026-12-11 09:30:00.000')
FROM seq;

-- 2. Populate 120 Fixed Income Trades across ACC-1001..ACC-1020
INSERT INTO oltp_fixed_income_trades (account_number, isin, issuer_rating, notional_amount, clean_price, coupon_rate, maturity_date, modified_duration, currency, insert_time)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 120
)
SELECT 
    CONCAT('ACC-', 1001 + ((n + 3) % 20)),
    ELT(1 + (n % 6), 'US912828YV68', 'DE0001102580', 'IN0020230085', 'GB00B24FF097', 'US037833AK68', 'XS2290544068'),
    ELT(1 + (n % 6), 'AA+', 'AAA', 'BBB-', 'AA', 'AA+', 'A-'),
    ROUND(1 + FLOOR(RAND(n) * 20)) * 500000.00,
    ROUND(94.50 + (RAND(n * 5) * 10.50), 4),
    ROUND(0.0200 + (RAND(n * 7) * 0.0550), 4),
    DATE_ADD('2028-06-15', INTERVAL (n % 12) YEAR),
    ROUND(1.80 + (RAND(n * 11) * 9.50), 4),
    ELT(1 + (n % 6), 'USD', 'EUR', 'INR', 'GBP', 'USD', 'EUR'),
    TIMESTAMPADD(MILLISECOND, n * 1620, '2026-12-11 09:31:00.000')
FROM seq;

-- 3. Populate 120 FX Trades across ACC-1001..ACC-1020
INSERT INTO oltp_fx_trades (account_number, currency_pair, base_notional, contract_rate, value_date, instrument_type, insert_time)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 120
)
SELECT 
    CONCAT('ACC-', 1001 + ((n + 7) % 20)),
    ELT(1 + (n % 5), 'USD/INR', 'EUR/USD', 'GBP/USD', 'USD/JPY', 'EUR/INR'),
    ROUND(1 + FLOOR(RAND(n) * 50)) * 100000.00,
    ELT(1 + (n % 5), 
        ROUND(84.10 + RAND(n) * 0.90, 6), 
        ROUND(1.05 + RAND(n) * 0.04, 6), 
        ROUND(1.26 + RAND(n) * 0.04, 6), 
        ROUND(151.50 + RAND(n) * 3.50, 6), 
        ROUND(89.20 + RAND(n) * 1.10, 6)
    ),
    IF(n % 2 = 0, '2026-12-15', DATE_ADD('2027-01-15', INTERVAL (n % 6) MONTH)),
    IF(n % 2 = 0, 'SPOT', 'FORWARD'),
    TIMESTAMPADD(MILLISECOND, n * 1310, '2026-12-11 09:32:00.000')
FROM seq;

-- 4. Populate 120 Commodity Trades across ACC-1001..ACC-1020
INSERT INTO oltp_commodity_trades (account_number, commodity_code, contract_month, side, lots, contract_multiplier, trade_price, currency, insert_time)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 120
)
SELECT 
    CONCAT('ACC-', 1001 + ((n + 11) % 20)),
    ELT(1 + (n % 5), 'WTI', 'BRENT', 'XAU', 'XAG', 'NG'),
    ELT(1 + (n % 4), '2027-02', '2027-04', '2027-06', '2027-09'),
    IF(n % 4 = 0, 'SELL', 'BUY'),
    ROUND(1 + FLOOR(RAND(n) * 40), 2),
    ELT(1 + (n % 5), 1000.00, 1000.00, 100.00, 5000.00, 10000.00),
    ELT(1 + (n % 5), 
        ROUND(68.50 + RAND(n) * 6.00, 4), 
        ROUND(72.10 + RAND(n) * 6.00, 4), 
        ROUND(2620.00 + RAND(n) * 80.00, 4), 
        ROUND(30.50 + RAND(n) * 3.00, 4), 
        ROUND(2.85 + RAND(n) * 0.65, 4)
    ),
    'USD',
    TIMESTAMPADD(MILLISECOND, n * 1790, '2026-12-11 09:33:00.000')
FROM seq;

-- 5. Populate 120 Options Trades across ACC-1001..ACC-1020
INSERT INTO oltp_options_trades (account_number, underlying_asset, option_type, side, contracts, strike_price, expiry_date, implied_vol, delta, gamma, vega, currency, insert_time)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 120
)
SELECT 
    CONCAT('ACC-', 1001 + ((n + 15) % 20)),
    ELT(1 + (n % 5), 'AAPL', 'SPY', 'NVDA', 'WTI', 'EUR/USD'),
    IF(n % 2 = 0, 'CALL', 'PUT'),
    IF(n % 3 = 0, 'SELL', 'BUY'),
    ROUND(5 + FLOOR(RAND(n) * 95), 2),
    ELT(1 + (n % 5), 220.00, 600.00, 140.00, 72.00, 1.06),
    DATE_ADD('2027-01-15', INTERVAL (n % 6) MONTH),
    ROUND(0.1400 + (RAND(n * 2) * 0.2500), 6),
    IF(n % 2 = 0, ROUND(0.20 + RAND(n) * 0.60, 6), ROUND(-0.60 + RAND(n) * 0.40, 6)),
    ROUND(0.0050 + (RAND(n * 3) * 0.0350), 6),
    ROUND(5.00 + (RAND(n * 4) * 45.00), 4),
    'USD',
    TIMESTAMPADD(MILLISECOND, n * 1880, '2026-12-11 09:34:00.000')
FROM seq;