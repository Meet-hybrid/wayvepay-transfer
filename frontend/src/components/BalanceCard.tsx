import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Account } from '../api/types';
import { formatMoney } from '../lib/format';

export function BalanceCard({ account }: { account: Account }) {
  const [copied, setCopied] = useState(false);

  const copyAccountNumber = async () => {
    await navigator.clipboard.writeText(account.accountNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="balance">
      <p className="balance__label">Available balance</p>
      <p className="balance__amount">
        {formatMoney(account.balance, account.currency)}
      </p>
      <div className="balance__details">
        <div>
          <span className="balance__name">{account.accountName}</span>
          <button
            type="button"
            className="balance__number"
            onClick={copyAccountNumber}
            title="Copy account number"
          >
            {account.accountNumber} · {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <Link to="/send" className="button button--light">
          Send money
        </Link>
      </div>
    </section>
  );
}
