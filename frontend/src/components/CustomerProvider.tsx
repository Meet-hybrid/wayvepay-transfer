import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../api/endpoints';
import { CustomerContext } from '../hooks/customer-context';
import { useAsync } from '../hooks/useAsync';

const STORAGE_KEY = 'wayvepay.accountId';

export function CustomerProvider({ children }: { children: ReactNode }) {
  const {
    data: accounts = [],
    loading,
    error,
  } = useAsync(api.listAccounts, 'accounts');
  const [selectedId, setSelectedId] = useState(() =>
    localStorage.getItem(STORAGE_KEY),
  );

  const current =
    accounts.find((account) => account.id === selectedId) ?? accounts[0];

  useEffect(() => {
    if (current) localStorage.setItem(STORAGE_KEY, current.id);
  }, [current]);

  return (
    <CustomerContext.Provider
      value={{
        accounts,
        current,
        select: setSelectedId,
        loading,
        error: error?.message,
      }}
    >
      {children}
    </CustomerContext.Provider>
  );
}
