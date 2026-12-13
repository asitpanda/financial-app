import { getInvestmentCategoryOptions, normalizeInvestmentForUi } from '../../utils/investmentHelpers';
import { CHART_SERIES_FALLBACK_COLOR, getStableSeriesColorMap } from '../../colors';
import type { CategoryRecord } from '../categories/categories.types';
import type { GoalRecord } from '../goals/goal.types';
import type { TransactionRecord } from '../transactions/transaction.types';
import type { InvestmentDashboardWidgetResponse } from '../investments/types/investment.types';
import type {
  DashboardAccountOverviewRow,
  DashboardCategoryPieItem,
  DashboardInvestmentActionItem,
  DashboardInvestmentSummary,
  DashboardMonthlySummary,
  DashboardPageData,
  DashboardInvestmentRecord,
} from './dashboard.types';
const getTransactionDate = (transaction: TransactionRecord) =>
  new Date(transaction.date || transaction.createdAt || Date.now());

export const getDashboardCashSummary = (
  accounts: DashboardPageData['accounts'],
  unavailable = false,
) => {
  const eligibleAccounts = accounts.filter((account) => account.isActive !== false);
  const currencies = new Set(eligibleAccounts.map((account) => account.currency).filter(Boolean));
  const currency = currencies.size === 1 ? [...currencies][0] : undefined;
  if (unavailable || currencies.size > 1 || eligibleAccounts.some((account) => !account.currency)) {
    return {
      balance: null,
      currency,
      unavailableReason: unavailable
        ? 'Account balances could not be loaded.'
        : 'Account balances cannot be combined without a verified common currency.',
    };
  }
  const balances = eligibleAccounts.map((account) => {
    const value = account.currentBalance ?? account.openingBalance;
    return value == null ? NaN : Number(value);
  });
  if (balances.some((balance) => !Number.isFinite(balance))) {
    return { balance: null, currency, unavailableReason: 'An account balance is unavailable.' };
  }
  return { balance: balances.reduce((sum, balance) => sum + balance, 0), currency, unavailableReason: '' };
};

export const getDashboardFinancialPosition = (
  cashSummary: ReturnType<typeof getDashboardCashSummary>,
  analytics?: InvestmentDashboardWidgetResponse,
) => {
  const lifetime = analytics?.lifetimePerformance?.length === 1 ? analytics.lifetimePerformance[0] : null;
  const currency = lifetime?.currency ?? analytics?.responseContext.currency;
  const portfolioValue = lifetime?.currentValue ?? null;
  const compatibleCurrency = !cashSummary.currency || cashSummary.currency === currency;
  return {
    currency,
    portfolioValue,
    profitLoss: lifetime?.profitLoss ?? null,
    returnPercentage: lifetime?.returnPercentage ?? null,
    compatibleCurrency,
    overallWealth: cashSummary.balance != null && portfolioValue != null && compatibleCurrency
      ? cashSummary.balance + portfolioValue
      : null,
  };
};

export const getDashboardRetirementBucketSummary = (
  cashSummary: ReturnType<typeof getDashboardCashSummary>,
  analytics?: InvestmentDashboardWidgetResponse,
) => {
  const bucket = analytics?.widgets.assetTypePerformance?.rows.find((row) => (row.assetType || row.key).toUpperCase() === 'RETIREMENT');
  const position = getDashboardFinancialPosition(cashSummary, analytics);
  const corpus = bucket?.currentValue;
  const canCalculateShare = corpus != null && Number.isFinite(corpus) && corpus >= 0 &&
    position.overallWealth != null && Number.isFinite(position.overallWealth) && position.overallWealth > 0 &&
    position.compatibleCurrency && position.currency === analytics?.responseContext.currency;
  const share = canCalculateShare ? (corpus / position.overallWealth!) * 100 : null;
  const schedule = analytics?.widgets.contributionSchedule;
  const payments = schedule?.nextMonthScheduledPayments;
  let monthlyPlannedFunding: number | null = null;
  if (bucket && analytics?.responseContext.currency && Array.isArray(bucket.investmentIds) && Array.isArray(payments)) {
    const retirementIds = new Set(bucket.investmentIds.map(String));
    const retirementPayments = payments.filter((payment) => retirementIds.has(String(payment.investmentId)));
    if (retirementPayments.every((payment) => payment.amount != null && Number.isFinite(payment.amount) && payment.amount >= 0)) {
      const total = retirementPayments.reduce((sum, payment) => sum + payment.amount, 0);
      monthlyPlannedFunding = Number.isFinite(total) ? total : null;
    }
  }
  return {
    bucket,
    monthlyPlannedFunding,
    fundingMonth: schedule?.nextMonth,
    wealthShare: share != null && Number.isFinite(share) ? share : null,
  };
};

export const getDashboardCashOutlook = (
  cashSummary: ReturnType<typeof getDashboardCashSummary>,
  analytics?: InvestmentDashboardWidgetResponse,
) => {
  const schedule = analytics?.widgets.contributionSchedule;
  const currency = analytics?.responseContext.currency;
  const knownAmount = (value: number | null | undefined) => value != null && Number.isFinite(value) && value >= 0 ? value : null;
  const remaining = schedule?.quality === 'complete' ? knownAmount(schedule.cashNeeded) : null;
  const overdue = schedule?.quality === 'complete' && schedule.arrears != null && schedule.overdue != null
    ? knownAmount(schedule.arrears + schedule.overdue) : null;
  const compatible = !cashSummary.currency || cashSummary.currency === currency;
  const unavailableReason = cashSummary.unavailableReason || (!analytics ? 'Investment schedules could not be loaded.'
    : !compatible ? 'Cash and scheduled payments use different currencies.'
      : cashSummary.balance == null || !Number.isFinite(cashSummary.balance) ? 'Current cash balance is unavailable.'
        : remaining == null ? 'Outstanding scheduled amounts are incomplete.' : '');
  return {
    currency, month: schedule?.month, nextMonth: schedule?.nextMonth,
    cashBalance: cashSummary.balance, cashCurrency: cashSummary.currency,
    remaining, overdue, nextMonthNeeded: knownAmount(schedule?.nextMonthCashNeeded),
    cashAfterCommitments: !unavailableReason && cashSummary.balance != null && remaining != null
      ? cashSummary.balance - remaining : null,
    expectedMaturities: knownAmount(analytics?.widgets.kpis.upcomingMaturity.value),
    unrecordedMaturities: analytics?.widgets.kpis.upcomingMaturity.unrecordedCount ?? 0,
    unavailableReason,
  };
};

export type DashboardMovementPeriod = 'thisMonth' | 'lastMonth' | 'all';

export const getDashboardFinancialMovementSummary = (
  transactions: TransactionRecord[],
  accounts: DashboardPageData['accounts'],
  period: DashboardMovementPeriod = 'thisMonth',
  unavailable = false,
  asOf = new Date(),
  timezone = 'Asia/Kolkata',
) => {
  const monthParts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(asOf);
  const year = Number(monthParts.find((part) => part.type === 'year')?.value);
  const month = Number(monthParts.find((part) => part.type === 'month')?.value);
  const monthKey = new Date(Date.UTC(year, month - (period === 'lastMonth' ? 2 : 1), 1)).toISOString().slice(0, 7);
  const totals = { income: 0, expense: 0, investmentContributions: 0, investmentReceipts: 0, internalTransfers: 0 };
  const accountsById = new Map(accounts.map((account) => [String(account.id), account]));
  const currencies = new Set<string>();
  let transactionCount = 0;
  let unavailableReason = unavailable ? 'Financial movement data could not be loaded.' : '';
  transactions.forEach((transaction) => {
    const date = new Date(transaction.date);
    if (!transaction.date || !Number.isFinite(date.getTime())) {
      unavailableReason ||= 'Recorded activity contains missing or invalid dates.';
      return;
    }
    if (date > asOf) return;
    const transactionMonth = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(date);
    const activityMonth = `${transactionMonth.find((part) => part.type === 'year')?.value}-${transactionMonth.find((part) => part.type === 'month')?.value}`;
    if (period !== 'all' && activityMonth !== monthKey) return;
    transactionCount += 1;
    const amount = transaction.amount;
    const source = transaction.sourceAccountId != null ? accountsById.get(String(transaction.sourceAccountId)) : undefined;
    const destination = transaction.destinationAccountId != null ? accountsById.get(String(transaction.destinationAccountId)) : undefined;
    if (amount == null || !Number.isFinite(amount) || amount < 0 ||
      (transaction.sourceAccountId != null && !source?.currency) ||
      (transaction.destinationAccountId != null && !destination?.currency) || (!source && !destination)) {
      unavailableReason ||= 'Recorded activity is missing a valid amount or a verifiable account currency.';
      return;
    }
    if (source?.currency) currencies.add(source.currency);
    if (destination?.currency) currencies.add(destination.currency);
    if (transaction.type === 'INCOME' && destination && !source) totals.income += amount;
    else if (transaction.type === 'EXPENSE' && source && !destination) totals.expense += amount;
    else if (transaction.type === 'INVESTMENT' && source && !destination) totals.investmentContributions += amount;
    else if (transaction.type === 'INVESTMENT' && destination && !source) totals.investmentReceipts += amount;
    else if (transaction.type === 'TRANSFER' && source && destination) totals.internalTransfers += amount;
    else unavailableReason ||= 'Recorded activity has unsupported account movement links.';
  });
  if (currencies.size > 1) unavailableReason = 'Financial movements cannot be combined across currencies without verified conversion.';
  const currency = currencies.size === 1 ? [...currencies][0] : undefined;
  return {
    month: period === 'all' ? null : monthKey, currency, transactionCount, unavailableReason,
    income: unavailableReason ? null : totals.income,
    expense: unavailableReason ? null : totals.expense,
    investmentContributions: unavailableReason ? null : totals.investmentContributions,
    investmentReceipts: unavailableReason ? null : totals.investmentReceipts,
    internalTransfers: unavailableReason ? null : totals.internalTransfers,
    netCashMovement: unavailableReason ? null : totals.income + totals.investmentReceipts - totals.expense - totals.investmentContributions,
  };
};

export const getDashboardRetirementSummary = (analytics?: InvestmentDashboardWidgetResponse) => {
  const assets = analytics?.widgets.assets;
  const holdings = (assets ?? []).filter((investment) =>
    (investment.assetType || investment.type || '').toUpperCase() === 'RETIREMENT' &&
    investment.status !== 'closed' && investment.accountingTreatment !== 'PROTECTION_EXPENSE');
  const currencies = new Set(holdings.map((investment) => investment.currency || analytics?.responseContext.currency));
  const unavailableReason = !Array.isArray(assets) ? 'Retirement holdings could not be loaded.'
    : currencies.size > 1 || currencies.has(undefined) ? 'Retirement wealth requires a verified common currency.'
      : holdings.some((investment) => investment.currentValue == null || !Number.isFinite(investment.currentValue)) ? 'A retirement holding value is unavailable.' : '';
  return {
    count: holdings.length, currency: [...currencies][0] ?? analytics?.responseContext.currency,
    currentValue: unavailableReason ? null : holdings.reduce((sum, investment) => sum + investment.currentValue!, 0),
    estimated: holdings.some((investment) => /ESTIMAT|DERIVED/i.test(investment.currentValueSource ?? '')),
    unavailableReason,
  };
};

export const getDashboardAccountOverviewRows = (
  accounts: DashboardPageData['accounts'],
  transactionCountByAccountId: Record<number, number>,
) => {
  const rows = accounts
    .filter((account) => account.isActive !== false)
    .map<DashboardAccountOverviewRow>((account) => ({
      // Balance comes straight from the server (financial-accounts.currentBalance); no client-side recompute.
      id: account.id,
      name: account.displayName || account.institutionName || account.name || 'Account',
      balance: account.currentBalance == null && account.openingBalance == null
        ? NaN : Number(account.currentBalance ?? account.openingBalance),
      currency: account.currency,
      transactions: transactionCountByAccountId[Number(account.id)] || 0,
    }));
  const totalsByCurrency = new Map<string, number>();
  const unavailableCurrencies = new Set<string>();
  rows.forEach((row) => {
    if (!row.currency) return;
    if (!Number.isFinite(row.balance) || row.balance < 0) {
      unavailableCurrencies.add(row.currency);
      return;
    }
    totalsByCurrency.set(row.currency, (totalsByCurrency.get(row.currency) ?? 0) + row.balance);
  });
  return rows
    .map((row) => {
      const total = row.currency ? totalsByCurrency.get(row.currency) ?? 0 : 0;
      return {
        ...row,
        percentage: row.currency && !unavailableCurrencies.has(row.currency) && total > 0
          ? row.balance / total * 100 : null,
      };
    })
    .sort((left, right) => {
      if (Number.isFinite(left.balance) !== Number.isFinite(right.balance)) return Number.isFinite(left.balance) ? -1 : 1;
      if (right.balance !== left.balance) return right.balance - left.balance;
      return right.transactions - left.transactions;
    });
};

export const getDashboardCategoryPieData = (filteredTransactions: TransactionRecord[]) => {
  const filtered = filteredTransactions.filter((transaction) => transaction.type === 'EXPENSE');
  const byCategory = filtered.reduce<Record<string, number>>((acc, transaction) => {
    const key = transaction.category || 'Uncategorized';
    acc[key] = (acc[key] || 0) + (Number(transaction.amount) || 0);
    return acc;
  }, {});

  const categoryEntries = Object.entries(byCategory);
  const colorByCategory = getStableSeriesColorMap(
    categoryEntries.map(([name]) => name),
    'dashboard-category-pie',
  );

  const items = categoryEntries
    .map(([name, value]) => ({
      name,
      value,
      color: colorByCategory.get(name) ?? CHART_SERIES_FALLBACK_COLOR,
    }))
    .sort((left, right) => right.value - left.value);

  const total = items.reduce((sum, item) => sum + item.value, 0);
  return {
    total,
    items: items.map((item) => ({
      ...item,
      percentage: total > 0 ? item.value / total : 0,
    })) as DashboardCategoryPieItem[],
  };
};

export const getDashboardRecentTransactions = (filteredTransactions: TransactionRecord[]) => {
  return [...filteredTransactions]
    .sort((left, right) => getTransactionDate(right).valueOf() - getTransactionDate(left).valueOf())
    .slice(0, 10);
};

export const getDashboardCategoryLookup = (categories: CategoryRecord[]) => {
  const lookup = new Map<string, CategoryRecord>();

  categories.forEach((category) => {
    const keys = [category._id, category.id, category.name]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase());

    keys.forEach((key) => lookup.set(key, category));
  });

  return lookup;
};

export const getDashboardSortedGoals = (goals: GoalRecord[]) => {
  return [...goals].sort((left, right) => {
    const leftProgress =
      Number(left.targetAmount || 0) > 0
        ? Number(left.currentAmount || 0) / Number(left.targetAmount || 0)
        : 0;
    const rightProgress =
      Number(right.targetAmount || 0) > 0
        ? Number(right.currentAmount || 0) / Number(right.targetAmount || 0)
        : 0;

    return rightProgress - leftProgress;
  });
};

export const getDashboardVisibleGoals = (sortedGoals: GoalRecord[]) => sortedGoals.slice(0, 3);

export const getDashboardActiveGoalsCount = (goals: GoalRecord[]) => {
  return goals.filter((goal) => {
    const target = Number(goal.targetAmount || 0);
    const current = Number(goal.currentAmount || 0);
    return !target || current < target;
  }).length;
};

export const getDashboardMonthlySummary = (
  filteredTransactions: TransactionRecord[],
  totals: { income: number; expense: number; balance: number },
) => {
  const incomeTransactions = filteredTransactions
    .filter((transaction) => transaction.type === 'INCOME')
    .sort((left, right) => (Number(right.amount) || 0) - (Number(left.amount) || 0));
  const expenseTransactions = filteredTransactions
    .filter((transaction) => transaction.type === 'EXPENSE')
    .sort((left, right) => (Number(right.amount) || 0) - (Number(left.amount) || 0));
  const expenseDays = new Set(expenseTransactions.map((transaction) => getTransactionDate(transaction).toISOString().slice(0, 10)));
  const averageExpense = expenseDays.size > 0 ? totals.expense / expenseDays.size : 0;
  const savingsRate = totals.income > 0 ? (totals.balance / totals.income) * 100 : 0;

  return {
    highestIncome: incomeTransactions[0] || null,
    highestExpense: expenseTransactions[0] || null,
    totalTransactions: filteredTransactions.length,
    averageExpense,
    savingsRate,
  } satisfies DashboardMonthlySummary;
};

// Covers the entire investment history since there is no date filter on this screen.
export const DASHBOARD_ALL_TIME_BOUNDS = { start: new Date(0), end: new Date(8640000000000000) };

export const getDashboardInvestmentSummary = (
  investments: DashboardInvestmentRecord[],
  investmentPeriodBounds: { start: Date; end: Date },
  categoryLabelMap: Record<string, string>,
): DashboardInvestmentSummary => {
  const { start: periodStart, end: periodEnd } = investmentPeriodBounds;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // "Overdue"/"stale" are judged as of the selected period's end, capped at today so a
  // future-dated period end (e.g. the current fiscal month) doesn't hide real overdue items.
  const referenceDate = periodEnd < today ? periodEnd : today;

  const allActiveInvestments = investments.filter((investment) => investment.status === 'active');
  const periodInvestments = allActiveInvestments.filter((investment) => {
    const startDate = investment.startDate ? new Date(investment.startDate) : null;
    return !startDate || startDate <= periodEnd;
  });
  const portfolioInvestments = periodInvestments.filter(
    (investment) => (investment.accountingTreatment || 'INVESTMENT') === 'INVESTMENT',
  );

  const periodTotalInvested = portfolioInvestments.reduce(
    (sum, investment) => sum + (Number(investment.totalInvested) || 0),
    0,
  );
  const periodCurrentValue = portfolioInvestments.reduce(
    (sum, investment) => sum + (Number(investment.currentValue ?? investment.totalInvested) || 0),
    0,
  );
  const periodUnrealisedGain = periodCurrentValue - periodTotalInvested;
  const periodUnrealisedGainPct = periodTotalInvested > 0 ? (periodUnrealisedGain / periodTotalInvested) * 100 : 0;

  const categoryTotals = portfolioInvestments.reduce<Record<string, number>>((acc, investment) => {
    const key = investment.assetCategory || investment.category || 'other';
    acc[key] = (acc[key] || 0) + (Number(investment.totalInvested) || 0);
    return acc;
  }, {});
  const allocationBreakdown = Object.entries(categoryTotals)
    .map(([key, value]) => ({
      key,
      label: categoryLabelMap[key] || key,
      value,
      pct: periodTotalInvested > 0 ? (value / periodTotalInvested) * 100 : 0,
    }))
    .sort((left, right) => right.value - left.value);

  const periodActionInvestments = allActiveInvestments.filter((investment) => {
    const startDate = investment.startDate ? new Date(investment.startDate) : null;
    return !startDate || startDate <= periodEnd;
  });

  const upcomingContributions = periodActionInvestments
    .filter((investment) => {
      const dueDate = investment.activeContributionPlan?.nextDueDate;
      if (!dueDate || investment.activeContributionPlan?.isActive !== true) return false;
      const due = new Date(dueDate);
      return due >= periodStart && due <= periodEnd;
    })
    .sort(
      (left, right) =>
        new Date(left.activeContributionPlan!.nextDueDate!).valueOf() -
        new Date(right.activeContributionPlan!.nextDueDate!).valueOf(),
    );

  const overdueContributions = periodActionInvestments
    .filter((investment) => {
      if (!investment.activeContributionPlan?.nextDueDate) return false;
      if (
        !investment.activeContributionPlan?.nextDueDate ||
        investment.activeContributionPlan?.isActive !== true
      ) {
        return false;
      }
      const due = new Date(investment.activeContributionPlan.nextDueDate);
      due.setHours(0, 0, 0, 0);
      return due < referenceDate;
    })
    .sort(
      (left, right) =>
        new Date(left.activeContributionPlan!.nextDueDate!).valueOf() -
        new Date(right.activeContributionPlan!.nextDueDate!).valueOf(),
    );

  const upcomingMaturities = periodActionInvestments
    .filter((investment) => {
      if (!investment.maturityDate) return false;
      const due = new Date(investment.maturityDate);
      return due >= periodStart && due <= periodEnd;
    })
    .sort((left, right) => new Date(left.maturityDate!).valueOf() - new Date(right.maturityDate!).valueOf());

  const ninetyDaysAgo = new Date(referenceDate);
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const staleValuationCount = periodActionInvestments.filter((investment) => {
    const startDate = investment.startDate ? new Date(investment.startDate) : null;
    const isEstablished = !startDate || startDate < ninetyDaysAgo;
    if (!isEstablished) return false;
    if (!investment.lastValuationAt) return true;
    return new Date(investment.lastValuationAt) < ninetyDaysAgo;
  }).length;

  const actionItemsAll: DashboardInvestmentActionItem[] = [
    ...overdueContributions.map((investment) => ({
      id: investment.id,
      name: investment.name,
      kind: 'overdue' as const,
      date: investment.activeContributionPlan!.nextDueDate!,
      amount: Number(investment.activeContributionPlan!.amount) || 0,
    })),
    ...upcomingContributions
      .filter((investment) => !overdueContributions.find((overdue) => overdue.id === investment.id))
      .map((investment) => ({
        id: investment.id,
        name: investment.name,
        kind: 'due' as const,
        date: investment.activeContributionPlan!.nextDueDate!,
        amount: Number(investment.activeContributionPlan!.amount) || 0,
      })),
    ...upcomingMaturities.map((investment) => ({
      id: investment.id,
      name: investment.name,
      kind: 'maturing' as const,
      date: investment.maturityDate!,
      amount: Number(investment.currentValue ?? investment.totalInvested) || 0,
    })),
  ].sort((left, right) => {
    if (left.kind === 'overdue' && right.kind !== 'overdue') return -1;
    if (right.kind === 'overdue' && left.kind !== 'overdue') return 1;
    return new Date(left.date).valueOf() - new Date(right.date).valueOf();
  });

  return {
    activeCount: allActiveInvestments.length,
    periodTotalInvested,
    periodCurrentValue,
    periodUnrealisedGain,
    periodUnrealisedGainPct,
    insuranceCover: allActiveInvestments.reduce(
      (sum, investment) => sum + (Number(investment.insuranceCover) || 0),
      0,
    ),
    insuranceSavingsContribution: periodInvestments
      .filter((investment) => investment.accountingTreatment === 'INSURANCE_SAVINGS')
      .reduce((sum, investment) => sum + (Number(investment.totalInvested) || 0), 0),
    protectionExpenseTotal: periodInvestments
      .filter((investment) => investment.accountingTreatment === 'PROTECTION_EXPENSE')
      .reduce((sum, investment) => sum + (Number(investment.totalInvested) || 0), 0),
    allocationBreakdown,
    upcomingContributionAmount: upcomingContributions.reduce(
      (sum, investment) => sum + (Number(investment.activeContributionPlan!.amount) || 0),
      0,
    ),
    upcomingMaturityAmount: upcomingMaturities.reduce(
      (sum, investment) => sum + (Number(investment.currentValue ?? investment.totalInvested) || 0),
      0,
    ),
    actionItems: actionItemsAll.slice(0, 4),
    actionItemsTotalCount: actionItemsAll.length,
    staleValuationCount,
  };
};

export const getDashboardViewData = ({
  transactions,
  goals,
  categories,
  accounts,
  investments,
  taxonomyNodes,
}: DashboardPageData) => {
  const accountNameById = accounts.reduce<Record<number, string>>((acc, account) => {
    acc[Number(account.id)] = account.displayName || account.institutionName || account.name || '';
    return acc;
  }, {});

  const categoryLabelMap: Record<string, string> = {};
  getInvestmentCategoryOptions(taxonomyNodes as never[])
    .filter((option) => option.value !== 'all')
    .forEach((option) => {
      categoryLabelMap[option.value] = option.label;
    });

  return {
    accountNameById,
    categoryLabelMap,
    transactions,
    goals,
    categories,
    accounts,
    investments: investments.map((investment) => normalizeInvestmentForUi(investment as never, taxonomyNodes as never[])),
    taxonomyNodes,
  };
};
