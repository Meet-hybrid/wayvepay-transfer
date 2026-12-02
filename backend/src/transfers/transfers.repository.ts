import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { ulid } from 'ulid';
import { DatabaseService } from '../database/database.service.js';
import {
  AccountRow,
  NewTransaction,
  TransactionDetailsRow,
  TransactionRow,
} from './transfer.types.js';

type Executor = Pick<PoolClient, 'query'>;

const TRANSACTION_COLUMNS = `id, reference, sender_account_id, recipient_account_id, amount, currency,
  status, failure_code, idempotency_key, request_fingerprint, created_at`;

@Injectable()
export class TransfersRepository {
  constructor(private readonly db: DatabaseService) {}

  async lockAccount(
    client: Executor,
    accountId: string,
  ): Promise<AccountRow | undefined> {
    const { rows } = await client.query<AccountRow>(
      'SELECT id, balance, currency FROM accounts WHERE id = $1 FOR UPDATE',
      [accountId],
    );
    return rows[0];
  }

  async debit(
    client: Executor,
    accountId: string,
    amount: number,
  ): Promise<void> {
    const result = await client.query(
      `UPDATE accounts SET balance = balance - $2, updated_at = now()
       WHERE id = $1 AND balance >= $2`,
      [accountId, amount],
    );
    if (result.rowCount !== 1) {
      throw new Error(`Debit of account ${accountId} did not apply`);
    }
  }

  async credit(
    client: Executor,
    accountId: string,
    amount: number,
  ): Promise<void> {
    const result = await client.query(
      'UPDATE accounts SET balance = balance + $2, updated_at = now() WHERE id = $1',
      [accountId, amount],
    );
    if (result.rowCount !== 1) {
      throw new Error(`Credit of account ${accountId} did not apply`);
    }
  }

  async insertTransaction(
    client: Executor,
    transaction: NewTransaction,
  ): Promise<TransactionRow> {
    const { rows } = await client.query<TransactionRow>(
      `INSERT INTO transactions (reference, sender_account_id, recipient_account_id, amount, currency,
         status, failure_code, idempotency_key, request_fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING ${TRANSACTION_COLUMNS}`,
      [
        `TRX-${ulid()}`,
        transaction.senderAccountId,
        transaction.recipientAccountId,
        transaction.amount,
        transaction.currency,
        transaction.status,
        transaction.failureCode ?? null,
        transaction.idempotencyKey ?? null,
        transaction.requestFingerprint ?? null,
      ],
    );
    return rows[0];
  }

  async recordFailedAttempt(
    transaction: NewTransaction,
  ): Promise<TransactionRow> {
    return this.db.transaction((client) =>
      this.insertTransaction(client, transaction),
    );
  }

  async findByReference(
    reference: string,
  ): Promise<TransactionDetailsRow | undefined> {
    const rows = await this.db.query<TransactionDetailsRow>(
      `SELECT t.id, t.reference, t.sender_account_id, t.recipient_account_id, t.amount, t.currency,
              t.status, t.failure_code, t.idempotency_key, t.request_fingerprint, t.created_at,
              s.account_number AS sender_account_number, su.name AS sender_name,
              r.account_number AS recipient_account_number, ru.name AS recipient_name
       FROM transactions t
       JOIN accounts s ON s.id = t.sender_account_id
       JOIN users su ON su.id = s.user_id
       JOIN accounts r ON r.id = t.recipient_account_id
       JOIN users ru ON ru.id = r.user_id
       WHERE t.reference = $1`,
      [reference],
    );
    return rows[0];
  }

  async findByIdempotencyKey(
    senderAccountId: string,
    key: string,
  ): Promise<TransactionRow | undefined> {
    const rows = await this.db.query<TransactionRow>(
      `SELECT ${TRANSACTION_COLUMNS} FROM transactions
       WHERE sender_account_id = $1 AND idempotency_key = $2`,
      [senderAccountId, key],
    );
    return rows[0];
  }
}
