import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ApiError } from '../common/api-error.js';
import { toMajorUnits, toMinorUnits } from '../common/money.js';
import { DatabaseService } from '../database/database.service.js';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import {
  AccountRow,
  FailureCode,
  TransactionDetailsRow,
  TransactionRow,
  TransferRequest,
} from './transfer.types.js';
import { TransfersRepository } from './transfers.repository.js';

const IDEMPOTENCY_CONSTRAINT = 'transactions_idempotency_key_unique';

const FAILURE_MESSAGES: Record<FailureCode, string> = {
  INSUFFICIENT_FUNDS: 'Insufficient account balance',
  CURRENCY_MISMATCH: 'Sender and recipient accounts use different currencies',
};

class TransferDeclined extends Error {
  constructor(
    readonly code: FailureCode,
    readonly currency: string,
  ) {
    super(code);
  }
}

export interface TransferOutcome {
  transaction: TransactionRow;
  replayed: boolean;
}

@Injectable()
export class TransfersService {
  private readonly logger = new Logger(TransfersService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly repository: TransfersRepository,
  ) {}

  async transfer(
    dto: CreateTransferDto,
    idempotencyKey?: string,
  ): Promise<TransferOutcome> {
    if (dto.senderAccountId === dto.recipientAccountId) {
      throw new ApiError(
        'INVALID_REQUEST',
        'Sender and recipient accounts must be different',
        HttpStatus.BAD_REQUEST,
      );
    }

    const amount = toMinorUnits(dto.amount);
    const fingerprint = idempotencyKey
      ? this.fingerprint(dto.senderAccountId, dto.recipientAccountId, amount)
      : undefined;

    if (idempotencyKey) {
      const previous = await this.repository.findByIdempotencyKey(
        dto.senderAccountId,
        idempotencyKey,
      );
      if (previous) {
        return this.replay(previous, fingerprint!);
      }
    }

    const request: TransferRequest = {
      senderAccountId: dto.senderAccountId,
      recipientAccountId: dto.recipientAccountId,
      amount,
      idempotencyKey,
      requestFingerprint: fingerprint,
    };

    try {
      const transaction = await this.db.transaction(async (client) => {
        // Lock both rows in a fixed order so that opposite transfers between the
        // same two accounts cannot deadlock each other.
        const locked = new Map<string, AccountRow>();
        for (const id of [
          request.senderAccountId,
          request.recipientAccountId,
        ].sort()) {
          const account = await this.repository.lockAccount(client, id);
          if (account) locked.set(id, account);
        }
        const sender = locked.get(request.senderAccountId);
        const recipient = locked.get(request.recipientAccountId);

        if (!sender || !recipient) {
          throw new ApiError(
            'ACCOUNT_NOT_FOUND',
            `${sender ? 'Recipient' : 'Sender'} account not found`,
            HttpStatus.NOT_FOUND,
          );
        }
        if (sender.currency !== recipient.currency) {
          throw new TransferDeclined('CURRENCY_MISMATCH', sender.currency);
        }
        if (sender.balance < amount) {
          throw new TransferDeclined('INSUFFICIENT_FUNDS', sender.currency);
        }

        await this.repository.debit(client, sender.id, amount);
        await this.repository.credit(client, recipient.id, amount);
        return this.repository.insertTransaction(client, {
          ...request,
          currency: sender.currency,
          status: 'SUCCESS',
        });
      });
      return { transaction, replayed: false };
    } catch (error) {
      if (error instanceof TransferDeclined) {
        return this.recordDeclined(request, error);
      }
      if (this.isIdempotencyConflict(error)) {
        return this.replayExisting(
          request.senderAccountId,
          idempotencyKey!,
          fingerprint!,
        );
      }
      if (error instanceof ApiError) {
        throw error;
      }
      this.logger.error(
        `Transfer failed and was rolled back: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw new ApiError(
        'TRANSFER_FAILED',
        'The transfer could not be completed. No money was moved.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async findByReference(reference: string): Promise<TransactionDetailsRow> {
    const transaction = await this.repository.findByReference(reference);
    if (!transaction) {
      throw new ApiError(
        'TRANSFER_NOT_FOUND',
        `No transfer with reference ${reference}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return transaction;
  }

  private async recordDeclined(
    request: TransferRequest,
    declined: TransferDeclined,
  ): Promise<TransferOutcome> {
    try {
      const attempt = await this.repository.recordFailedAttempt({
        ...request,
        currency: declined.currency,
        status: 'FAILED',
        failureCode: declined.code,
      });
      throw this.declinedError(attempt);
    } catch (error) {
      if (this.isIdempotencyConflict(error)) {
        return this.replayExisting(
          request.senderAccountId,
          request.idempotencyKey!,
          request.requestFingerprint!,
        );
      }
      throw error;
    }
  }

  private async replayExisting(
    senderAccountId: string,
    key: string,
    fingerprint: string,
  ): Promise<TransferOutcome> {
    const previous = await this.repository.findByIdempotencyKey(
      senderAccountId,
      key,
    );
    if (!previous) {
      throw new ApiError(
        'TRANSFER_FAILED',
        'The transfer could not be completed. No money was moved.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return this.replay(previous, fingerprint);
  }

  private replay(
    previous: TransactionRow,
    fingerprint: string,
  ): TransferOutcome {
    if (previous.request_fingerprint !== fingerprint) {
      throw new ApiError(
        'DUPLICATE_REQUEST',
        'This Idempotency-Key was already used for a different transfer',
        HttpStatus.CONFLICT,
        undefined,
        { reference: previous.reference },
      );
    }
    return this.throwIfFailed({ transaction: previous, replayed: true });
  }

  private throwIfFailed(outcome: TransferOutcome): TransferOutcome {
    if (outcome.transaction.status === 'FAILED') {
      throw this.declinedError(outcome.transaction);
    }
    return outcome;
  }

  private declinedError(transaction: TransactionRow): ApiError {
    const code = transaction.failure_code!;
    return new ApiError(
      code,
      FAILURE_MESSAGES[code],
      HttpStatus.UNPROCESSABLE_ENTITY,
      undefined,
      {
        reference: transaction.reference,
        status: transaction.status,
      },
    );
  }

  private isIdempotencyConflict(error: unknown): boolean {
    const pgError = error as { code?: string; constraint?: string };
    return (
      pgError.code === '23505' && pgError.constraint === IDEMPOTENCY_CONSTRAINT
    );
  }

  private fingerprint(
    senderAccountId: string,
    recipientAccountId: string,
    amount: number,
  ): string {
    return createHash('sha256')
      .update(`${senderAccountId}:${recipientAccountId}:${amount}`)
      .digest('hex');
  }
}

export function toTransferResponse(transaction: TransactionDetailsRow) {
  return {
    reference: transaction.reference,
    senderAccountId: transaction.sender_account_id,
    recipientAccountId: transaction.recipient_account_id,
    amount: toMajorUnits(transaction.amount),
    currency: transaction.currency,
    status: transaction.status,
    ...(transaction.failure_code
      ? { failureReason: transaction.failure_code }
      : {}),
    createdAt: transaction.created_at.toISOString(),
    sender: {
      accountNumber: transaction.sender_account_number,
      accountName: transaction.sender_name,
    },
    recipient: {
      accountNumber: transaction.recipient_account_number,
      accountName: transaction.recipient_name,
    },
  };
}
