import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface AccountRecord {
  id: string;
  account_number: string;
  account_name: string;
  email: string;
  balance: number;
  currency: string;
  created_at: Date;
}

export interface HistoryRecord {
  reference: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  currency: string;
  status: 'SUCCESS' | 'FAILED';
  failure_code: string | null;
  counterparty_id: string;
  counterparty_account_number: string;
  counterparty_name: string;
  created_at: Date;
}

const ACCOUNT_COLUMNS = `a.id, a.account_number, u.name AS account_name, u.email, a.balance, a.currency, a.created_at`;

// A failed attempt is only shown to the account that tried to send it.
const VISIBLE_TO_ACCOUNT = `(t.sender_account_id = $1 OR (t.recipient_account_id = $1 AND t.status = 'SUCCESS'))`;

@Injectable()
export class AccountsRepository {
  constructor(private readonly db: DatabaseService) {}

  findAll(): Promise<AccountRecord[]> {
    return this.db.query<AccountRecord>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts a JOIN users u ON u.id = a.user_id ORDER BY u.name`,
    );
  }

  async findById(id: string): Promise<AccountRecord | undefined> {
    const rows = await this.db.query<AccountRecord>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.id = $1`,
      [id],
    );
    return rows[0];
  }

  async findByAccountNumber(
    accountNumber: string,
  ): Promise<AccountRecord | undefined> {
    const rows = await this.db.query<AccountRecord>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.account_number = $1`,
      [accountNumber],
    );
    return rows[0];
  }

  async findHistory(
    accountId: string,
    limit: number,
    offset: number,
  ): Promise<{ rows: HistoryRecord[]; total: number }> {
    const [rows, [count]] = await Promise.all([
      this.db.query<HistoryRecord>(
        `SELECT t.reference, t.amount, t.currency, t.status, t.failure_code, t.created_at,
                CASE WHEN t.sender_account_id = $1 THEN 'DEBIT' ELSE 'CREDIT' END AS direction,
                c.id AS counterparty_id,
                c.account_number AS counterparty_account_number,
                u.name AS counterparty_name
         FROM transactions t
         JOIN accounts c ON c.id = CASE WHEN t.sender_account_id = $1
                                        THEN t.recipient_account_id ELSE t.sender_account_id END
         JOIN users u ON u.id = c.user_id
         WHERE ${VISIBLE_TO_ACCOUNT}
         ORDER BY t.created_at DESC, t.id DESC
         LIMIT $2 OFFSET $3`,
        [accountId, limit, offset],
      ),
      this.db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM transactions t WHERE ${VISIBLE_TO_ACCOUNT}`,
        [accountId],
      ),
    ]);
    return { rows, total: count.total };
  }
}
