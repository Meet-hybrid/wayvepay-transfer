import { Link } from 'react-router-dom';
import { api } from '../api/endpoints';
import { BalanceCard } from '../components/BalanceCard';
import { Card, ErrorNotice, Loading } from '../components/Status';
import { TransactionList } from '../components/TransactionList';
import { useAsync } from '../hooks/useAsync';
import { useCustomer } from '../hooks/customer-context';

export function HomePage() {
  const { current } = useCustomer();
  const accountId = current!.id;
  const account = useAsync(() => api.getAccount(accountId), accountId);
  const recent = useAsync(() => api.getHistory(accountId, 1, 5), accountId);

  return (
    <div className="stack">
      {account.error && (
        <ErrorNotice message={account.error.message} onRetry={account.reload} />
      )}
      {account.data ? (
        <BalanceCard account={account.data} />
      ) : (
        !account.error && <Loading />
      )}

      <Card
        title="Recent transactions"
        action={<Link to="/history">View all</Link>}
      >
        {recent.error && (
          <ErrorNotice message={recent.error.message} onRetry={recent.reload} />
        )}
        {recent.data ? (
          <TransactionList entries={recent.data.data} />
        ) : (
          !recent.error && <Loading />
        )}
      </Card>
    </div>
  );
}
