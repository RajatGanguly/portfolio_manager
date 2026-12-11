USE portfolio_manager;

CREATE TABLE IF NOT EXISTS app_users (
    user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('INVESTOR', 'PORTFOLIO_MANAGER') NOT NULL,
    full_name VARCHAR(50) NOT NULL,
    phone VARCHAR(32) NULL,
    account_number VARCHAR(20) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE KEY uq_app_users_email (email),
    UNIQUE KEY uq_app_users_account (account_number),
    CONSTRAINT fk_app_users_account FOREIGN KEY (account_number)
        REFERENCES accounts(account_number)
) ENGINE=InnoDB;