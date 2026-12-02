import { createContext, useContext } from 'react';
import type { AccountSummary } from '../api/types';

export interface CustomerContextValue {
  accounts: AccountSummary[];
  current: AccountSummary | undefined;
  select: (accountId: string) => void;
  loading: boolean;
  error: string | undefined;
}

export const CustomerContext = createContext<CustomerContextValue | null>(null);

export function useCustomer(): CustomerContextValue {
  const value = useContext(CustomerContext);
  if (!value)
    throw new Error('useCustomer must be used inside CustomerProvider');
  return value;
}
