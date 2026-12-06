import dayjs from 'dayjs';
import { useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import TransactionsAddEditDrawer from './TransactionsAddEditDrawer';
import { useSaveTransaction, useTransactionReferenceData } from '../useTransactions';
import { GoalTrackingMode, type GoalRecord } from '../../goals/goal.types';
import type { TransactionRecord, TransactionSavePayload } from '../transaction.types';
import { useNotificationStore } from '../../../store/notificationStore';
import investmentApi from '../../investments/api/investments.api';
import { recordInvestmentContribution } from '../../investments/api/contributionPlans.api';

interface TransactionCreateDrawerProps {
  open: boolean;
  goal?: GoalRecord | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function TransactionCreateDrawer({ open, goal, onClose, onSaved }: TransactionCreateDrawerProps) {
  const references = useTransactionReferenceData(open);
  const save = useSaveTransaction();
  const queryClient = useQueryClient();
  const pushNotification = useNotificationStore((state) => state.pushNotification);
  const activityRequest = useRef({ signature: '', requestId: '' });
  const canLinkInvestment = Boolean(goal) && goal?.trackingMode !== GoalTrackingMode.PURCHASE;
  const investmentsQuery = useQuery({
    queryKey: ['investments', 'goal-link-options'],
    queryFn: () => investmentApi.getAll({ page: 1, limit: 100 }),
    enabled: open && canLinkInvestment,
  });
  const investmentOptions = useMemo(
    () => (investmentsQuery.data?.data || [])
      .filter((item) => String(item.status || '').toLowerCase() !== 'closed' && item.accountId != null)
      .map((item) => ({ id: item.id, name: item.name })),
    [investmentsQuery.data],
  );
  const initialValues = useMemo<Partial<TransactionRecord> | null>(() => goal ? {
    goalId: String(goal._id || goal.id),
    type: goal.trackingMode === GoalTrackingMode.PURCHASE ? 'EXPENSE' : 'TRANSFER',
    category: goal.category || goal.categoryLabelSnapshot || '',
  } : null, [goal]);

  const submit = async (payload: TransactionSavePayload) => {
    if (!references.data || references.isError) return 'Transaction reference data is unavailable. Please reopen the drawer to retry.';
    try {
      if (payload.investmentId) {
        const transactionDate = dayjs(payload.date).format('YYYY-MM-DD');
        const signature = JSON.stringify([payload.investmentId, payload.goalId, payload.amount, transactionDate, payload.notes]);
        if (activityRequest.current.signature !== signature) {
          activityRequest.current = { signature, requestId: crypto.randomUUID() };
        }
        await recordInvestmentContribution({
          requestId: activityRequest.current.requestId,
          investmentId: String(payload.investmentId),
          goalId: Number(payload.goalId),
          amount: Number(payload.amount),
          transactionDate,
          notes: payload.notes || undefined,
        });
        activityRequest.current = { signature: '', requestId: '' };
        await Promise.all(['transactions', 'goals', 'investments', 'investment-events', 'dashboard']
          .map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      } else {
        await save.mutateAsync({ payload, selectedTransaction: null });
      }
      pushNotification({ type: 'success', message: 'Transaction added successfully' });
      onSaved();
      return null;
    } catch (error: unknown) {
      const runtimeError = error as { response?: { data?: { message?: string | string[] } }; message?: string };
      const detail = runtimeError.response?.data?.message || runtimeError.message || 'Failed to add transaction';
      const message = Array.isArray(detail) ? detail[0] : detail;
      pushNotification({ type: 'error', message });
      return message;
    }
  };

  return <TransactionsAddEditDrawer
    open={open}
    onClose={onClose}
    onSubmit={submit}
    initialValues={initialValues}
    categories={references.data?.categories || []}
    goals={references.data?.goals || []}
    investments={canLinkInvestment ? investmentOptions : []}
    submitting={save.isPending}
    submitDisabled={references.isPending || references.isError}
    onRetry={references.isError ? () => { void references.refetch(); } : undefined}
    submitError={references.isError ? 'Failed to load transaction reference data' : ''}
  />;
}