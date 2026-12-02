import { Link } from 'react-router-dom';
import { formatMoney } from '../../lib/format';
import type { TransferDraft } from './TransferForm';

export type Outcome =
  | { ok: true; reference: string }
  | { ok: false; message: string; reference?: string };

interface TransferResultProps {
  outcome: Outcome;
  draft: TransferDraft;
  currency: string;
  onNewTransfer: () => void;
}

export function TransferResult({
  outcome,
  draft,
  currency,
  onNewTransfer,
}: TransferResultProps) {
  return (
    <div className="result">
      <div
        className={`result__icon ${outcome.ok ? 'is-success' : 'is-failed'}`}
        aria-hidden
      >
        {outcome.ok ? '✓' : '!'}
      </div>
      <h2>{outcome.ok ? 'Transfer successful' : 'Transfer failed'}</h2>
      <p>
        {outcome.ok
          ? `${formatMoney(draft.amount, currency)} sent to ${draft.recipient.accountName}.`
          : outcome.message}
      </p>
      {outcome.reference && (
        <p className="mono muted">Reference: {outcome.reference}</p>
      )}
      <div className="actions">
        {outcome.reference && (
          <Link
            to={`/transactions/${outcome.reference}`}
            className="button button--secondary"
          >
            View details
          </Link>
        )}
        <button type="button" className="button" onClick={onNewTransfer}>
          {outcome.ok ? 'Send another' : 'Try a new transfer'}
        </button>
      </div>
    </div>
  );
}
