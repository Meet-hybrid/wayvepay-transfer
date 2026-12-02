export interface AccountSummary {
  id: string;
  accountNumber: string;
  accountName: string;
  currency: string;
}

export interface Account extends AccountSummary {
  email: string;
  balance: number;
  createdAt: string;
}

export type TransferStatus = 'SUCCESS' | 'FAILED';

export interface HistoryEntry {
  reference: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  currency: string;
  status: TransferStatus;
  failureReason?: string;
  counterparty: {
    accountId: string;
    accountNumber: string;
    accountName: string;
  };
  createdAt: string;
}

export interface Page<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface Party {
  accountNumber: string;
  accountName: string;
}

export interface Transfer {
  reference: string;
  senderAccountId: string;
  recipientAccountId: string;
  amount: number;
  currency: string;
  status: TransferStatus;
  failureReason?: string;
  createdAt: string;
  sender: Party;
  recipient: Party;
}

export interface TransferReceipt {
  success: true;
  reference: string;
  status: TransferStatus;
}
