import { useMemo } from 'react';
import TransactionsAddEditDrawer from './TransactionsAddEditDrawer';
import { useSaveTransaction, useTransactionReferenceData } from '../useTransactions';
import { GoalTrackingMode, type GoalRecord } from '../../goals/goal.types';
import type { TransactionRecord, TransactionSavePayload } from '../transaction.types';
import { useNotificationStore } from '../../../store/notificationStore';

interface TransactionCreateDrawerProps {
  open: boolean;
  goal?: GoalRecord | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function TransactionCreateDrawer({ open, goal, onClose, onSaved }: TransactionCreateDrawerProps) {
  const references = useTransactionReferenceData(open);
  const save = useSaveTransaction();
  const pushNotification = useNotificationStore((state) => state.pushNotification);
  const initialValues = useMemo<Partial<TransactionRecord> | null>(() => goal ? {
    goalId: String(goal._id || goal.id),
    type: goal.trackingMode === GoalTrackingMode.PURCHASE ? 'EXPENSE' : 'TRANSFER',
    category: goal.category || goal.categoryLabelSnapshot || '',
  } : null, [goal]);

  const submit = async (payload: TransactionSavePayload) => {
    if (!references.data || references.isError) return 'Transaction reference data is unavailable. Please reopen the drawer to retry.';
    try {
      await save.mutateAsync({ payload, selectedTransaction: null });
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
    submitting={save.isPending}
    submitDisabled={references.isPending || references.isError}
    onRetry={references.isError ? () => { void references.refetch(); } : undefined}
    submitError={references.isError ? 'Failed to load transaction reference data' : ''}
  />;
}