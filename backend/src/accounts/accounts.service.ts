import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { toMajorUnits } from '../common/money.js';
import { AccountRecord, AccountsRepository } from './accounts.repository.js';

@Injectable()
export class AccountsService {
  constructor(private readonly repository: AccountsRepository) {}

  async list() {
    const accounts = await this.repository.findAll();
    return accounts.map((account) => ({
      id: account.id,
      accountNumber: account.account_number,
      accountName: account.account_name,
      currency: account.currency,
    }));
  }

  async get(id: string) {
    return this.toAccountResponse(await this.findOrFail(id));
  }

  async balance(id: string) {
    const account = await this.findOrFail(id);
    return {
      accountId: account.id,
      balance: toMajorUnits(account.balance),
      currency: account.currency,
    };
  }

  async lookup(accountNumber: string) {
    const account = await this.repository.findByAccountNumber(accountNumber);
    if (!account) {
      throw new ApiError(
        'ACCOUNT_NOT_FOUND',
        `No account with number ${accountNumber}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return {
      id: account.id,
      accountNumber: account.account_number,
      accountName: account.account_name,
      currency: account.currency,
    };
  }

  async history(id: string, page: number, limit: number) {
    await this.findOrFail(id);
    const { rows, total } = await this.repository.findHistory(
      id,
      limit,
      (page - 1) * limit,
    );
    return {
      data: rows.map((row) => ({
        reference: row.reference,
        direction: row.direction,
        amount: toMajorUnits(row.amount),
        currency: row.currency,
        status: row.status,
        ...(row.failure_code ? { failureReason: row.failure_code } : {}),
        counterparty: {
          accountId: row.counterparty_id,
          accountNumber: row.counterparty_account_number,
          accountName: row.counterparty_name,
        },
        createdAt: row.created_at.toISOString(),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  private async findOrFail(id: string): Promise<AccountRecord> {
    const account = await this.repository.findById(id);
    if (!account) {
      throw new ApiError(
        'ACCOUNT_NOT_FOUND',
        'Account not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return account;
  }

  private toAccountResponse(account: AccountRecord) {
    return {
      id: account.id,
      accountNumber: account.account_number,
      accountName: account.account_name,
      email: account.email,
      balance: toMajorUnits(account.balance),
      currency: account.currency,
      createdAt: account.created_at.toISOString(),
    };
  }
}
