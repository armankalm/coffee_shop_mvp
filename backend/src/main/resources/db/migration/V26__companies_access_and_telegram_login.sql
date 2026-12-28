-- A company is a network (group) of coffee shops. Staff work for one network and see only its shops.
-- A shop without a network is visible to super admins only.
CREATE TABLE companies (
    id             BIGSERIAL    PRIMARY KEY,
    name           VARCHAR(255) NOT NULL UNIQUE,
    blocked_at     TIMESTAMPTZ,
    blocked_reason VARCHAR(500),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE coffee_shops ADD COLUMN company_id BIGINT REFERENCES companies (id);
ALTER TABLE users        ADD COLUMN company_id BIGINT REFERENCES companies (id);

-- Everything that existed before companies belongs to one default company.
INSERT INTO companies (name)
SELECT 'Coffee Shop' WHERE EXISTS (SELECT 1 FROM coffee_shops)
                        OR EXISTS (SELECT 1 FROM users u JOIN ref_user_roles r ON r.id = u.role_id WHERE r.code <> 'USER');
UPDATE coffee_shops SET company_id = (SELECT id FROM companies WHERE name = 'Coffee Shop');
UPDATE users SET company_id = (SELECT id FROM companies WHERE name = 'Coffee Shop')
WHERE role_id IN (SELECT id FROM ref_user_roles WHERE code <> 'USER');

-- TRUE: the staff member works in every shop of the network; FALSE: only in user_assigned_shops.
ALTER TABLE users ADD COLUMN all_network_shops BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users u SET all_network_shops = TRUE
WHERE u.role_id IN (SELECT id FROM ref_user_roles WHERE code = 'ADMIN');

CREATE INDEX idx_coffee_shops_company_id ON coffee_shops (company_id);
CREATE INDEX idx_users_company_id ON users (company_id);

-- Account blocking, optional password sign-in, and session revocation (bumping token_version
-- invalidates every token issued earlier).
ALTER TABLE users ADD COLUMN blocked_at               TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN password_hash            VARCHAR(60);
ALTER TABLE users ADD COLUMN password_failed_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN password_locked_until    TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN token_version            INT NOT NULL DEFAULT 0;

INSERT INTO ref_user_roles (code, name_ru, name_en, permissions)
SELECT 'SUPER_ADMIN', 'Супер-администратор', 'Super admin', '*'
WHERE NOT EXISTS (SELECT 1 FROM ref_user_roles WHERE code = 'SUPER_ADMIN');

-- One-time browser sign-in confirmed in the Telegram bot. Only a hash of the token is stored.
CREATE TABLE telegram_login_tokens (
    token_hash    VARCHAR(64)  PRIMARY KEY,
    telegram_id   BIGINT,
    telegram_name VARCHAR(255),
    confirmed_at  TIMESTAMPTZ,
    expires_at    TIMESTAMPTZ  NOT NULL
);
CREATE INDEX idx_telegram_login_tokens_expires_at ON telegram_login_tokens (expires_at);
