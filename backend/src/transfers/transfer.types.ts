export type TransferStatus = 'SUCCESS' | 'FAILED';

export type FailureCode = 'INSUFFICIENT_FUNDS' | 'CURRENCY_MISMATCH';

export interface AccountRow {
  id: string;
  balance: number;
  currency: string;
}

export interface TransactionRow {
  id: string;
  reference: string;
  sender_account_id: string;
  recipient_account_id: string;
  amount: number;
  currency: string;
  status: TransferStatus;
  failure_code: FailureCode | null;
  idempotency_key: string | null;
  request_fingerprint: string | null;
  created_at: Date;
}

export interface TransactionDetailsRow extends TransactionRow {
  sender_account_number: string;
  sender_name: string;
  recipient_account_number: string;
  recipient_name: string;
}

export interface TransferRequest {
  senderAccountId: string;
  recipientAccountId: string;
  amount: number;
  idempotencyKey?: string;
  requestFingerprint?: string;
}

export interface NewTransaction extends TransferRequest {
  currency: string;
  status: TransferStatus;
  failureCode?: FailureCode;
}
