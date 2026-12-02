import { Link, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { Card, ErrorNotice, Loading } from '../components/Status';
import { useAsync } from '../hooks/useAsync';
import { useCustomer } from '../hooks/customer-context';
import { formatDateTime, formatMoney } from '../lib/format';

const FAILURE_REASONS: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'Insufficient balance',
  CURRENCY_MISMATCH: 'The accounts use different currencies',
};

export function TransactionPage() {
  const { reference = '' } = useParams();
  const { current } = useCustomer();
  const transfer = useAsync(() => api.getTransfer(reference), reference);

  if (transfer.error) {
    return (
      <ErrorNotice message={transfer.error.message} onRetry={transfer.reload} />
    );
  }
  if (!transfer.data) {
    return <Loading />;
  }

  const t = transfer.data;
  const sent = t.senderAccountId === current?.id;
  const succeeded = t.status === 'SUCCESS';

  return (
    <Card
      title="Transaction details"
      action={<Link to="/history">Back to history</Link>}
    >
      <div className="receipt">
        <p className={`receipt__amount ${succeeded ? '' : 'is-failed'}`}>
          {sent ? '−' : '+'}
          {formatMoney(t.amount, t.currency)}
        </p>
        <span
          className={`badge ${succeeded ? 'badge--success' : 'badge--failed'}`}
        >
          {succeeded ? 'Successful' : 'Failed'}
        </span>
      </div>
      <dl className="details">
        <dt>Reference</dt>
        <dd className="mono">{t.reference}</dd>
        <dt>Date</dt>
        <dd>{formatDateTime(t.createdAt)}</dd>
        <dt>From</dt>
        <dd>
          {t.sender.accountName}{' '}
          <span className="muted">· {t.sender.accountNumber}</span>
        </dd>
        <dt>To</dt>
        <dd>
          {t.recipient.accountName}{' '}
          <span className="muted">· {t.recipient.accountNumber}</span>
        </dd>
        {t.failureReason && (
          <>
            <dt>Reason</dt>
            <dd>{FAILURE_REASONS[t.failureReason] ?? t.failureReason}</dd>
          </>
        )}
      </dl>
    </Card>
  );
}
