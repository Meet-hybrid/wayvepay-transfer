import { useState } from 'react';
import { ApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import { Card, ErrorNotice, Loading } from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useCustomer } from '../../hooks/customer-context';
import { TransferForm, type TransferDraft } from './TransferForm';
import { TransferResult, type Outcome } from './TransferResult';
import { TransferReview } from './TransferReview';

type Stage =
  | { name: 'form'; draft?: TransferDraft }
  | { name: 'review'; draft: TransferDraft; idempotencyKey: string }
  | { name: 'result'; draft: TransferDraft; outcome: Outcome };

export function SendMoneyPage() {
  const { current } = useCustomer();
  const accountId = current!.id;
  const account = useAsync(() => api.getAccount(accountId), accountId);
  const [stage, setStage] = useState<Stage>({ name: 'form' });
  const [sending, setSending] = useState(false);
  const [retryError, setRetryError] = useState<string>();
  const [unconfirmed, setUnconfirmed] = useState<{
    draft: TransferDraft;
    idempotencyKey: string;
  }>();

  if (account.error)
    return (
      <ErrorNotice message={account.error.message} onRetry={account.reload} />
    );
  if (!account.data) return <Loading />;
  const sender = account.data;

  const confirm = async (draft: TransferDraft, idempotencyKey: string) => {
    setSending(true);
    setRetryError(undefined);
    try {
      const receipt = await api.createTransfer(
        {
          senderAccountId: sender.id,
          recipientAccountId: draft.recipient.id,
          amount: draft.amount,
        },
        idempotencyKey,
      );
      setUnconfirmed(undefined);
      setStage({
        name: 'result',
        draft,
        outcome: { ok: true, reference: receipt.reference },
      });
      account.reload();
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined;
      if (!apiError || apiError.isNetworkError || apiError.status >= 500) {
        // The outcome is unknown, so stay on the review screen. Retrying sends the
        // same Idempotency-Key, which cannot debit the account a second time.
        setUnconfirmed({ draft, idempotencyKey });
        setRetryError(apiError?.message ?? 'Something went wrong. Try again.');
      } else {
        setUnconfirmed(undefined);
        setStage({
          name: 'result',
          draft,
          outcome: {
            ok: false,
            message: apiError.message,
            reference: apiError.reference,
          },
        });
      }
    } finally {
      setSending(false);
    }
  };

  // After an unknown outcome, sending the same transfer again must reuse its key.
  const keyFor = (draft: TransferDraft) =>
    unconfirmed && sameTransfer(unconfirmed.draft, draft)
      ? unconfirmed.idempotencyKey
      : crypto.randomUUID();

  const title = {
    form: 'Send money',
    review: 'Review transfer',
    result: undefined,
  }[stage.name];

  return (
    <Card title={title}>
      {stage.name === 'form' && (
        <TransferForm
          sender={sender}
          initial={stage.draft}
          onContinue={(draft) =>
            setStage({ name: 'review', draft, idempotencyKey: keyFor(draft) })
          }
        />
      )}
      {stage.name === 'review' && (
        <TransferReview
          sender={sender}
          draft={stage.draft}
          sending={sending}
          error={retryError}
          onConfirm={() => confirm(stage.draft, stage.idempotencyKey)}
          onEdit={() => {
            setRetryError(undefined);
            setStage({ name: 'form', draft: stage.draft });
          }}
        />
      )}
      {stage.name === 'result' && (
        <TransferResult
          outcome={stage.outcome}
          draft={stage.draft}
          currency={sender.currency}
          onNewTransfer={() => setStage({ name: 'form' })}
        />
      )}
    </Card>
  );
}

function sameTransfer(a: TransferDraft, b: TransferDraft): boolean {
  return a.recipient.id === b.recipient.id && a.amount === b.amount;
}
