import { Link, Route, Routes } from 'react-router-dom';
import { Header } from './components/Header';
import { ErrorNotice, Loading } from './components/Status';
import { CustomerProvider } from './components/CustomerProvider';
import { useCustomer } from './hooks/customer-context';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { SendMoneyPage } from './pages/send/SendMoneyPage';
import { TransactionPage } from './pages/TransactionPage';

function Pages() {
  const { current, loading, error } = useCustomer();

  if (error) return <ErrorNotice message={error} />;
  if (loading) return <Loading />;
  if (!current)
    return (
      <p className="muted">
        No accounts found. Run the seed script to create some.
      </p>
    );

  return (
    <Routes key={current.id}>
      <Route path="/" element={<HomePage />} />
      <Route path="/send" element={<SendMoneyPage />} />
      <Route path="/history" element={<HistoryPage />} />
      <Route path="/transactions/:reference" element={<TransactionPage />} />
      <Route
        path="*"
        element={
          <p>
            Page not found. <Link to="/">Go home</Link>
          </p>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <CustomerProvider>
      <Header />
      <main className="container">
        <Pages />
      </main>
    </CustomerProvider>
  );
}
