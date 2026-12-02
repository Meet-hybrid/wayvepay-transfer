import type { Account } from '../../api/types';
import { formatMoney } from '../../lib/format';
import type { TransferDraft } from './TransferForm';

interface TransferReviewProps {
  sender: Account;
  draft: TransferDraft;
  sending: boolean;
  error?: string;
  onConfirm: () => void;
  onEdit: () => void;
}

export function TransferReview({
  sender,
  draft,
  sending,
  error,
  onConfirm,
  onEdit,
}: TransferReviewProps) {
  return (
    <div className="stack">
      <p className="review__amount">
        {formatMoney(draft.amount, sender.currency)}
      </p>
      <dl className="details">
        <dt>From</dt>
        <dd>
          {sender.accountName}{' '}
          <span className="muted">· {sender.accountNumber}</span>
        </dd>
        <dt>To</dt>
        <dd>
          {draft.recipient.accountName}{' '}
          <span className="muted">· {draft.recipient.accountNumber}</span>
        </dd>
        <dt>Balance after</dt>
        <dd>{formatMoney(sender.balance - draft.amount, sender.currency)}</dd>
      </dl>
      {error && (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      )}
      <div className="actions">
        <button
          type="button"
          className="button button--secondary"
          onClick={onEdit}
          disabled={sending}
        >
          Edit
        </button>
        <button
          type="button"
          className="button"
          onClick={onConfirm}
          disabled={sending}
        >
          {sending ? 'Sending…' : error ? 'Try again' : 'Confirm transfer'}
        </button>
      </div>
    </div>
  );
}
