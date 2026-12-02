import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useCustomer } from '../hooks/customer-context';

export function Header() {
  const { accounts, current, select } = useCustomer();
  const navigate = useNavigate();

  return (
    <header className="header">
      <div className="header__inner">
        <Link to="/" className="header__brand">
          Wayvepay
        </Link>
        <nav className="header__nav">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/send">Send</NavLink>
          <NavLink to="/history">History</NavLink>
        </nav>
        {accounts.length > 0 && (
          <label className="header__customer">
            <span>Signed in as</span>
            <select
              value={current?.id}
              onChange={(event) => {
                select(event.target.value);
                navigate('/');
              }}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.accountName}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </header>
  );
}
