import { GoalTrackingMode } from '@prisma/client';

export function resolveGoalTransactionDelta(
  transaction: { type?: string; amount?: number | null },
  trackingMode: GoalTrackingMode = GoalTrackingMode.SAVINGS,
): number {
  const amount = Number(transaction.amount || 0);
  if (trackingMode === GoalTrackingMode.PURCHASE) {
    if (transaction.type === 'EXPENSE') return amount;
    if (transaction.type === 'INCOME') return -amount;
    return 0;
  }
  return transaction.type === 'EXPENSE' ? -amount : amount;
}