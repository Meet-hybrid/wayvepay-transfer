import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import type { AccountSummary } from '../../api/types';

type Lookup =
  | { state: 'idle' }
  | { state: 'searching' }
  | { state: 'found'; account: AccountSummary }
  | { state: 'error'; message: string };

export function useRecipientLookup(accountNumber: string): Lookup {
  const [result, setResult] = useState<{
    accountNumber: string;
    lookup: Lookup;
  }>();
  const complete = /^\d{10}$/.test(accountNumber);

  useEffect(() => {
    if (!complete) return;
    const controller = new AbortController();
    api
      .lookupAccount(accountNumber, controller.signal)
      .then((account) =>
        setResult({ accountNumber, lookup: { state: 'found', account } }),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          error instanceof ApiError && error.code === 'ACCOUNT_NOT_FOUND'
            ? 'No Wayvepay account has this number'
            : 'Could not check this account number. Try again.';
        setResult({ accountNumber, lookup: { state: 'error', message } });
      });
    return () => controller.abort();
  }, [accountNumber, complete]);

  if (!complete) return { state: 'idle' };
  if (result?.accountNumber !== accountNumber) return { state: 'searching' };
  return result.lookup;
}
