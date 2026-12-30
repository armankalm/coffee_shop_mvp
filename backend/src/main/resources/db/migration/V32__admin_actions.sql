-- History of what staff changed in the admin screens. No foreign keys: the history outlives what it describes.
CREATE TABLE admin_actions (
    id          BIGSERIAL PRIMARY KEY,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    actor_email VARCHAR(255) NOT NULL,
    actor_name  VARCHAR(255),
    actor_role  VARCHAR(50)  NOT NULL,
    company_id  BIGINT,
    action      VARCHAR(100) NOT NULL,
    target      VARCHAR(600),
    details     TEXT NOT NULL
);
CREATE INDEX idx_admin_actions_company ON admin_actions (company_id, id);
