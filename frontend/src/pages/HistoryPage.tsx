import { useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { Pagination } from '../components/Pagination';
import { Card, ErrorNotice, Loading } from '../components/Status';
import { TransactionList } from '../components/TransactionList';
import { useAsync } from '../hooks/useAsync';
import { useCustomer } from '../hooks/customer-context';

const PAGE_SIZE = 10;

export function HistoryPage() {
  const { current } = useCustomer();
  const accountId = current!.id;
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const history = useAsync(
    () => api.getHistory(accountId, page, PAGE_SIZE),
    `${accountId}:${page}`,
  );

  return (
    <Card title="Transaction history">
      {history.error && (
        <ErrorNotice message={history.error.message} onRetry={history.reload} />
      )}
      {history.loading && !history.data && <Loading />}
      {history.data && (
        <>
          <TransactionList entries={history.data.data} />
          <Pagination
            page={page}
            totalPages={history.data.pagination.totalPages}
            onChange={(next) => setParams({ page: String(next) })}
          />
        </>
      )}
    </Card>
  );
}
