import { useState, type FormEvent } from 'react';
import type { Account, AccountSummary } from '../../api/types';
import { formatMoney, parseAmount } from '../../lib/format';
import { useRecipientLookup } from './useRecipientLookup';

export interface TransferDraft {
  recipient: AccountSummary;
  amount: number;
}

interface TransferFormProps {
  sender: Account;
  initial?: TransferDraft;
  onContinue: (draft: TransferDraft) => void;
}

export function TransferForm({
  sender,
  initial,
  onContinue,
}: TransferFormProps) {
  const [accountNumber, setAccountNumber] = useState(
    initial?.recipient.accountNumber ?? '',
  );
  const [amountInput, setAmountInput] = useState(
    initial ? String(initial.amount) : '',
  );
  const [submitted, setSubmitted] = useState(false);
  const lookup = useRecipientLookup(accountNumber);

  const recipient = lookup.state === 'found' ? lookup.account : undefined;
  const amount = parseAmount(amountInput);

  const recipientError =
    accountNumber.length > 0 && accountNumber.length < 10
      ? 'Account numbers have 10 digits'
      : lookup.state === 'error'
        ? lookup.message
        : recipient?.id === sender.id
          ? 'You cannot send money to your own account'
          : recipient && recipient.currency !== sender.currency
            ? `This account holds ${recipient.currency}, yours holds ${sender.currency}`
            : undefined;

  const amountError =
    amountInput === ''
      ? 'Enter an amount'
      : amount === undefined
        ? 'Enter a valid amount with at most 2 decimal places'
        : amount <= 0
          ? 'Amount must be greater than zero'
          : amount > sender.balance
            ? `You can send up to ${formatMoney(sender.balance, sender.currency)}`
            : undefined;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (recipient && amount !== undefined && !recipientError && !amountError) {
      onContinue({ recipient, amount });
    }
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <label className="field">
        <span className="field__label">Recipient account number</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          placeholder="0123456789"
          maxLength={10}
          value={accountNumber}
          onChange={(event) =>
            setAccountNumber(event.target.value.replace(/\D/g, ''))
          }
          aria-invalid={Boolean(recipientError)}
        />
        {lookup.state === 'searching' && (
          <span className="field__hint">Checking account…</span>
        )}
        {recipient && !recipientError && (
          <span className="field__success">{recipient.accountName}</span>
        )}
        {recipientError && (
          <span className="field__error">{recipientError}</span>
        )}
        {submitted && !recipient && !recipientError && (
          <span className="field__error">
            Enter the recipient's account number
          </span>
        )}
      </label>

      <label className="field">
        <span className="field__label">Amount ({sender.currency})</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={amountInput}
          onChange={(event) => setAmountInput(event.target.value)}
          aria-invalid={submitted && Boolean(amountError)}
        />
        <span className="field__hint">
          Available: {formatMoney(sender.balance, sender.currency)}
        </span>
        {submitted && amountError && (
          <span className="field__error">{amountError}</span>
        )}
      </label>

      <button
        type="submit"
        className="button"
        disabled={lookup.state === 'searching'}
      >
        Continue
      </button>
    </form>
  );
}
