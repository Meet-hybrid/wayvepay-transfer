import { Link } from 'react-router-dom';
import type { HistoryEntry } from '../api/types';
import { formatDateTime, formatMoney } from '../lib/format';

export function TransactionList({ entries }: { entries: HistoryEntry[] }) {
  if (entries.length === 0) {
    return <p className="muted">No transactions yet.</p>;
  }

  return (
    <ul className="transactions">
      {entries.map((entry) => {
        const outgoing = entry.direction === 'DEBIT';
        const failed = entry.status === 'FAILED';
        return (
          <li key={entry.reference}>
            <Link
              to={`/transactions/${entry.reference}`}
              className="transactions__row"
            >
              <span
                className={`transactions__icon ${outgoing ? 'is-out' : 'is-in'}`}
                aria-hidden
              >
                {outgoing ? '↑' : '↓'}
              </span>
              <span className="transactions__main">
                <span className="transactions__title">
                  {outgoing ? 'To' : 'From'} {entry.counterparty.accountName}
                </span>
                <span className="transactions__meta">
                  {formatDateTime(entry.createdAt)}
                  {failed && (
                    <span className="badge badge--failed">Failed</span>
                  )}
                </span>
              </span>
              <span
                className={`transactions__amount ${failed ? 'is-failed' : outgoing ? 'is-out' : 'is-in'}`}
              >
                {outgoing ? '−' : '+'}
                {formatMoney(entry.amount, entry.currency)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
