# Wayvepay Transfer

A small money transfer app. Customers can send naira to other Wayvepay accounts, check their balance, and see their transaction history.

- **Backend:** NestJS (TypeScript), PostgreSQL 17, raw SQL through `pg`
- **Frontend:** React 19 with TypeScript, Vite, React Router
- **Tests:** Vitest and Supertest, run against a real PostgreSQL database

```
backend/    NestJS API, SQL migrations, seed script, tests
frontend/   React app
docker-compose.yml
```

## Running with Docker

You need Docker with Compose. From the project root:

```bash
docker compose up --build
```

(On the older standalone Compose v1, use `docker-compose up --build`.)

| What | Where |
|---|---|
| Web app | http://localhost:8080 |
| API | http://localhost:3000 |
| PostgreSQL | `localhost:5434`, user, password and database all `wayvepay` |

When the API container starts, it runs the migrations and then seeds four customers. Both steps are safe to repeat, so restarting the stack does not duplicate data.

| Customer | Starting balance |
|---|---|
| Adaeze Okafor | ₦100,000 |
| Tunde Bakare | ₦50,000 |
| Chioma Eze | ₦250,000 |
| Musa Ibrahim | ₦5,000 |

Account numbers are generated randomly when the data is seeded. The app shows them, and `GET /accounts` lists them.

To start again with fresh data, run `docker compose down -v` and then bring the stack up again.

## Running without Docker (development)

You need Node.js 22.18 or later (the migration and seed scripts are TypeScript, run directly by Node) and a PostgreSQL database. The simplest way to get the database is to start only that service from the compose file:

```bash
docker compose up -d db
```

On its first start, this container also creates the `wayvepay_test` database used by the tests.

**Backend**

```bash
cd backend
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run start:dev          # http://localhost:3000
```

**Frontend**

```bash
cd frontend
cp .env.example .env
npm install
npm run dev                # http://localhost:5173
```

### Environment variables

| Variable | Used by | Example |
|---|---|---|
| `PORT` | backend | `3000` |
| `DATABASE_URL` | backend | `postgres://wayvepay:wayvepay@localhost:5434/wayvepay` |
| `TEST_DATABASE_URL` | backend tests | `postgres://wayvepay:wayvepay@localhost:5434/wayvepay_test` |
| `CORS_ORIGIN` | backend | Comma-separated list of origins allowed to call the API |
| `VITE_API_URL` | frontend | `http://localhost:3000`. Set at build time. |

## Tests

The tests need PostgreSQL running, as described above. They migrate the `wayvepay_test` database and clear it between tests. Your development data is never touched.

```bash
cd backend
npm run test:e2e   # API tests against a real database
npm test           # unit tests
npm run lint
```

The end-to-end tests go through HTTP into a real database, so they check the SQL, the locks and the constraints, not mocks. They cover:

- a successful transfer: both balances change and a transaction record is created
- amounts in kobo, such as ₦0.10 + ₦0.20, with no floating-point drift
- insufficient funds, different currencies, unknown accounts, sending to yourself, and invalid input
- **rollback:** a database trigger makes the credit step fail. The test then checks that the sender was not debited and no successful transaction was recorded
- **idempotency:**
  - retrying a request returns the original transfer
  - 5 identical requests sent at the same time move money once
  - reusing a key for a different transfer is rejected
  - a declined transfer replays as declined
- **concurrency:**
  - 2 transfers of ₦80,000 and ₦70,000 race against a ₦100,000 balance, and exactly one succeeds
  - 40 transfers run at the same time in both directions between two accounts, and they finish with no deadlock and no lost money
- the account endpoints: lookup, balance, and paginated history

The frontend is type-checked and linted: `cd frontend && npm run build && npm run lint`.

## API

The base URL is `http://localhost:3000`. Amounts are in naira, with at most 2 decimal places.

### `POST /transfers`

Moves money from one account to another.

```http
POST /transfers
Content-Type: application/json
Idempotency-Key: 6a1f0c3e-7d5b-4c8e-9a2f-1b3c4d5e6f70

{
  "senderAccountId": "4480d761-26ee-4a67-8d01-a15f0f2afba3",
  "recipientAccountId": "19b0d906-0ed5-4407-ada6-b19bbdf6ac46",
  "amount": 20000
}
```

```json
201 Created
{ "success": true, "reference": "TRX-01M8VY3AFCRGYVV38QBV1W7X5S", "status": "SUCCESS" }
```

The `Idempotency-Key` header is optional but recommended. It can be 1 to 100 characters: letters, digits, `-`, `_`, `.` and `:`. If a request is sent again with the same key and body, the API does not repeat the transfer. It returns the original result with status `200` and the header `Idempotent-Replayed: true`.

**Validation rules:**
- Both account ids must be UUIDs, and they must be different.
- `amount` must be a number greater than 0, with at most 2 decimals and no more than ₦1,000,000,000.

### `GET /transfers/:reference`

```json
{
  "reference": "TRX-01M8VY3AFCRGYVV38QBV1W7X5S",
  "senderAccountId": "4480d761-…",
  "recipientAccountId": "19b0d906-…",
  "amount": 20000,
  "currency": "NGN",
  "status": "SUCCESS",
  "createdAt": "2026-12-02T17:51:05.694Z",
  "sender": { "accountNumber": "1387859509", "accountName": "Adaeze Okafor" },
  "recipient": { "accountNumber": "3217357529", "accountName": "Tunde Bakare" }
}
```

For a declined attempt, `status` is `FAILED` and there is also a `failureReason` field (`INSUFFICIENT_FUNDS` or `CURRENCY_MISMATCH`).

### `GET /accounts`

Lists every account (`id`, `accountNumber`, `accountName`, `currency`). The frontend uses it for the customer picker.

### `GET /accounts/:id`

Returns `id`, `accountNumber`, `accountName`, `email`, `balance`, `currency` and `createdAt`.

### `GET /accounts/:id/balance`

```json
{ "accountId": "4480d761-…", "balance": 80000, "currency": "NGN" }
```

### `GET /accounts/lookup?accountNumber=3217357529`

Finds an account by its 10-digit number. The frontend uses it to show the recipient's name before you confirm. It returns `id`, `accountNumber`, `accountName` and `currency`.

### `GET /accounts/:id/transactions?page=1&limit=20`

Returns the account's transactions, newest first. `limit` defaults to 20 and can be at most 100.

```json
{
  "data": [
    {
      "reference": "TRX-01M8VY3AFCRGYVV38QBV1W7X5S",
      "direction": "DEBIT",
      "amount": 20000,
      "currency": "NGN",
      "status": "SUCCESS",
      "counterparty": { "accountId": "19b0d906-…", "accountNumber": "3217357529", "accountName": "Tunde Bakare" },
      "createdAt": "2026-12-02T17:51:05.694Z"
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 5, "totalPages": 1 }
}
```

`direction` is from this account's point of view: `DEBIT` for money out and `CREDIT` for money in. Failed attempts appear only in the sender's history. The recipient never received anything, so they don't see them.

### Errors

Every error has the same shape:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "amount must be greater than zero",
    "details": [{ "field": "amount", "message": "amount must be greater than zero" }]
  }
}
```

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_REQUEST` | The body, query, path parameter or `Idempotency-Key` is invalid, or the sender and recipient are the same |
| 404 | `ACCOUNT_NOT_FOUND` | The sender, recipient or looked-up account does not exist |
| 404 | `TRANSFER_NOT_FOUND` | No transfer has this reference |
| 404 | `NOT_FOUND` | Unknown route |
| 409 | `DUPLICATE_REQUEST` | The `Idempotency-Key` was already used for a different transfer from this sender |
| 422 | `INSUFFICIENT_FUNDS` | The sender's balance is too low |
| 422 | `CURRENCY_MISMATCH` | The two accounts use different currencies |
| 500 | `TRANSFER_FAILED` | Something failed during the transfer. Everything was rolled back and no money moved |
| 500 | `INTERNAL_ERROR` | Any other unexpected error |

Declined transfers (422) are still recorded. Their response also includes `reference` and `status: "FAILED"`, so they can be looked up later.

## How a transfer works

Everything happens inside a single database transaction:

1. `BEGIN`
2. Lock both account rows with `SELECT … FOR UPDATE`, **always in ascending id order**.
3. Check that both accounts exist, that they use the same currency, and that the sender has enough money.
4. Debit the sender with `UPDATE … SET balance = balance - $2 WHERE id = $1 AND balance >= $2`, and credit the recipient.
5. Insert the transaction record.
6. `COMMIT`. If any step fails, `ROLLBACK`, so either everything happens or nothing does.

**Why this design:**
- **Row locks** make two transfers from the same account wait for each other. Without them, both could read ₦100,000, both could pass the balance check, and the account would end up overdrawn. The race test checks this.
- **Lock order:** without it, a transfer A→B and a transfer B→A could each lock one row and wait forever for the other. Locking in a fixed order removes that deadlock. The 40-transfer test checks this.
- **Defence in depth:** the debit's `WHERE balance >= $2`, plus `CHECK (balance >= 0)` on the table, mean that even a bug in the application code cannot make a balance negative.
- **Money is stored as `BIGINT` kobo**, never as floats. The API takes and returns naira, and the conversion happens once, at the edge.

If the balance is too low or the currencies differ, the transaction is rolled back first. Only then is a `FAILED` row written, so the failed attempt is still visible.

### Idempotency

A mobile client may send a transfer, lose its connection, and not know whether the transfer went through. Retrying must not charge the customer twice.

- The key is stored on the transaction row. A unique constraint on `(sender_account_id, idempotency_key)` enforces it in the database, not only in code. That means two identical requests arriving at the same moment cannot both succeed: the second one hits the constraint and gets the first one's result back.
- A SHA-256 fingerprint of sender, recipient and amount is stored with the key. If the same key arrives with a different body, the API rejects it with `409` instead of quietly returning an unrelated transfer.
- The frontend creates one key each time the user reaches the review screen. If a request fails without an answer (a network error or a 5xx), the user can retry with the same key.

## Database

Migrations are plain SQL files in `backend/db/migrations`. A small runner applies them in order and records each one in a `schema_migrations` table. Each migration runs in its own transaction, and an advisory lock stops two runners from migrating at the same time.

| Table | Purpose and rules |
|---|---|
| `users` | Customer name and email. Emails are unique regardless of case. |
| `accounts` | One per user. Has a 10-digit `account_number` (unique), a `balance` in kobo with `CHECK (balance >= 0)`, and a `currency`. |
| `transactions` | One row per transfer attempt. Rules: `reference` is unique, `amount > 0`, sender ≠ recipient, `status` is `SUCCESS` or `FAILED`, `failure_code` is set only when the attempt failed, and the idempotency key is unique per sender. |

Indexes on `(sender_account_id, created_at DESC)` and `(recipient_account_id, created_at DESC)` support the history query.

References look like `TRX-01M8VY3AFCRGYVV38QBV1W7X5S`. The part after `TRX-` is a ULID, so references are unique, hard to guess, and sort by time.

I used raw SQL instead of an ORM because the important parts here are the exact locking and update statements. I wanted them visible and easy to review, not generated.

## Diagrams

UML diagrams are in `docs/diagrams/`. Open them with draw.io (the desktop app or app.diagrams.net).

| File | Shows |
|---|---|
| `class-diagram.drawio` | Two pages: the domain model (User, Account, Transaction), and the NestJS classes from controller to database |
| `usecase-diagram.drawio` | The Customer, the Operator and PostgreSQL as actors, with include and extend relationships |
| `activity-diagram.drawio` | Sending money across four swimlanes (Customer, Web app, API, Database), including the rollback, replay and retry branches |

## Frontend

- **Home:** balance, account number (tap to copy), and the last 5 transactions
- **Send money:**
  - enter an account number and the recipient's name appears
  - enter an amount
  - review, then confirm
  - see the result and the reference
- **History:** all transactions with pagination. **Details:** one transaction by reference.

The "Signed in as" menu picks which customer you are acting as. This stands in for real authentication (see the limitations below).

Requests in flight are cancelled or ignored when the page changes, and the Confirm button cannot send twice. Network failures leave you on the review screen so you can retry safely.

## Assumptions

- All accounts are in NGN. Currency is still stored and checked, so a transfer between different currencies is rejected instead of being converted.
- Amounts are sent and returned in naira (major units), with up to 2 decimal places.
- Each user has one account.
- A single transfer is capped at ₦1,000,000,000 as a sanity limit. Real limits would depend on KYC tier and are out of scope.
- Idempotency keys are scoped to the sender, so two customers can use the same key independently.
- A declined transfer is recorded only when both accounts exist, because the transaction row references both of them. An unknown account returns 404 and nothing is stored.

## Known limitations

- **No authentication.** Anyone who can reach the API can send money from any account by passing its id. In a real system, the sender would come from the authenticated session, not from the request body.
- **No rate limiting**, and no daily or KYC transfer limits.
- History uses offset pagination. For very large histories, cursor pagination on `(created_at, id)` would be faster and stable while new rows are being added.
- One currency. There is no foreign exchange.
- There is no admin side for creating customers or funding accounts. Data comes from the seed script.
- The frontend creates idempotency keys with `crypto.randomUUID()`. Browsers only provide it on `localhost` or over HTTPS.

## What I would add next

- Authentication, with the sender taken from the token, and authorisation checks on every account endpoint
- Rate limits and per-customer transfer limits
- A double-entry ledger table, so balances can be rebuilt and audited from entries
- Cursor-based pagination
- Structured logging with request ids, and metrics on transfer outcomes and lock wait times
