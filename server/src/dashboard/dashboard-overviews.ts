import type { FinancialAccountsService } from '../financial-accounts/financial-accounts.service';
import type { GoalRecord } from '../goals/goal.types';
import { sumCashAmounts } from '../transactions/financial-movement';

export function getAccountOverview(accounts: Awaited<ReturnType<FinancialAccountsService['findAll']>>) {
  const rows = accounts.filter((account) => account.isActive !== false).map((account) => {
    const value = account.currentBalance === undefined ? account.openingBalance : account.currentBalance;
    return { id: account.id, name: account.displayName || account.institutionName || account.name || 'Account',
      currency: account.currency || null, balance: value != null && Number.isFinite(Number(value)) ? Number(value) : null };
  });
  const totals = new Map<string, number>();
  const unavailable = new Set<string>();
  for (const row of rows) {
    if (!row.currency) continue;
    if (row.balance == null || row.balance < 0) unavailable.add(row.currency);
    else totals.set(row.currency, sumCashAmounts([totals.get(row.currency) ?? 0, row.balance])!);
  }
  return { rows: rows.map((row) => ({ ...row,
    percentage: row.balance != null && row.currency && !unavailable.has(row.currency) && (totals.get(row.currency) ?? 0) > 0
      ? row.balance / totals.get(row.currency)! * 100 : null,
  })).sort((left, right) => {
    if ((left.balance == null) !== (right.balance == null)) return left.balance == null ? 1 : -1;
    // Equal balances retain account-read order; unrendered transaction counts are no longer loaded for ties.
    return (right.balance ?? 0) - (left.balance ?? 0);
  }) };
}

export function getGoalsOverview(goals: GoalRecord[]) {
  const ratio = (goal: GoalRecord) => Number(goal.targetAmount || 0) > 0
    ? Number(goal.currentAmount || 0) / Number(goal.targetAmount || 0) : 0;
  const known = (value: number) => value != null && Number.isFinite(value) ? value : null;
  return {
    totalCount: goals.length,
    activeCount: goals.filter((goal) => !Number(goal.targetAmount || 0) ||
      Number(goal.currentAmount || 0) < Number(goal.targetAmount || 0)).length,
    rows: [...goals].sort((left, right) => ratio(right) - ratio(left)).slice(0, 3).map((goal) => {
      const current = known(goal.currentAmount);
      const target = known(goal.targetAmount);
      return { id: goal.id, name: goal.name, icon: goal.icon, deadline: goal.deadline,
        current, target, progress: current != null && target != null && target > 0
          ? Math.max(0, Math.min(100, Math.round(current / target * 100))) : null };
    }),
  };
}
