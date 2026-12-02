CREATE TABLE users (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text        NOT NULL CHECK (length(trim(name)) > 0),
    email       text        NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_key ON users (lower(email));

-- Balances are integers in the currency's minor unit (kobo for NGN).
CREATE TABLE accounts (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid        NOT NULL REFERENCES users (id),
    account_number  char(10)    NOT NULL UNIQUE CHECK (account_number ~ '^[0-9]{10}$'),
    balance         bigint      NOT NULL DEFAULT 0 CHECK (balance >= 0),
    currency        char(3)     NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX accounts_user_id_idx ON accounts (user_id);

CREATE TABLE transactions (
    id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    reference             text        NOT NULL UNIQUE,
    sender_account_id     uuid        NOT NULL REFERENCES accounts (id),
    recipient_account_id  uuid        NOT NULL REFERENCES accounts (id),
    amount                bigint      NOT NULL CHECK (amount > 0),
    currency              char(3)     NOT NULL,
    status                text        NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
    failure_code          text,
    idempotency_key       text,
    request_fingerprint   text,
    created_at            timestamptz NOT NULL DEFAULT now(),
    CHECK (sender_account_id <> recipient_account_id),
    CHECK ((status = 'FAILED') = (failure_code IS NOT NULL)),
    CHECK ((idempotency_key IS NULL) = (request_fingerprint IS NULL)),
    CONSTRAINT transactions_idempotency_key_unique UNIQUE (sender_account_id, idempotency_key)
);

CREATE INDEX transactions_sender_idx    ON transactions (sender_account_id, created_at DESC);
CREATE INDEX transactions_recipient_idx ON transactions (recipient_account_id, created_at DESC);
