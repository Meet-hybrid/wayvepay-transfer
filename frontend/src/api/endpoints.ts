import { request } from './client';
import type {
  Account,
  AccountSummary,
  HistoryEntry,
  Page,
  Transfer,
  TransferReceipt,
} from './types';

export const api = {
  listAccounts: () => request<AccountSummary[]>('/accounts'),

  getAccount: (id: string) => request<Account>(`/accounts/${id}`),

  lookupAccount: (accountNumber: string, signal?: AbortSignal) =>
    request<AccountSummary>(
      `/accounts/lookup?accountNumber=${encodeURIComponent(accountNumber)}`,
      { signal },
    ),

  getHistory: (id: string, page: number, limit: number) =>
    request<Page<HistoryEntry>>(
      `/accounts/${id}/transactions?page=${page}&limit=${limit}`,
    ),

  getTransfer: (reference: string) =>
    request<Transfer>(`/transfers/${encodeURIComponent(reference)}`),

  createTransfer: (
    body: {
      senderAccountId: string;
      recipientAccountId: string;
      amount: number;
    },
    idempotencyKey: string,
  ) =>
    request<TransferReceipt>('/transfers', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }),
};
