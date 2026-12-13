import { describe, expect, it, vi } from 'vitest';
import {
  DASHBOARD_ALL_TIME_BOUNDS,
  getDashboardAccountOverviewRows,
  getDashboardCashOutlook,
  getDashboardFinancialMovementSummary,
  getDashboardRetirementSummary,
  getDashboardRetirementBucketSummary,
  getDashboardCategoryPieData,
  getDashboardCategoryLookup,
  getDashboardActiveGoalsCount,
  getDashboardInvestmentSummary,
  getDashboardMonthlySummary,
  getDashboardRecentTransactions,
  getDashboardSortedGoals,
  getDashboardVisibleGoals,
  getDashboardViewData,
} from './dashboard.selectors';

describe('dashboard.selectors', () => {
  describe('getDashboardCashOutlook', () => {
    const analytics = (cashNeeded: number | null, quality = 'complete') => ({
      responseContext: { currency: 'INR' }, widgets: {
        contributionSchedule: { month: '2026-12', nextMonth: '2027-01', cashNeeded, quality, arrears: 100, overdue: 50, nextMonthCashNeeded: 200 },
        kpis: { upcomingMaturity: { value: 300, unrecordedCount: 1 } },
      },
    });
    it('projects cash after current-month unpaid payments without adding expected receipts or subtracting arrears twice', () => {
      const result = getDashboardCashOutlook({ balance: 1000, currency: 'INR', unavailableReason: '' }, analytics(400) as never);
      expect(result).toMatchObject({ remaining: 400, overdue: 150, nextMonthNeeded: 200, expectedMaturities: 300, unrecordedMaturities: 1, cashAfterCommitments: 600, unavailableReason: '' });
    });
    it.each([{ balance: 400, expected: 0 }, { balance: 100, expected: -300 }])('preserves zero or a projected shortfall for current cash $balance', ({ balance, expected }) => {
      expect(getDashboardCashOutlook({ balance, currency: 'INR', unavailableReason: '' }, analytics(400) as never).cashAfterCommitments).toBe(expected);
    });
    it('retains zero cash when no scheduled commitments remain', () => {
      expect(getDashboardCashOutlook({ balance: 0, currency: 'INR', unavailableReason: '' }, analytics(0) as never).cashAfterCommitments).toBe(0);
    });
    it('does not calculate cash after commitments from incomplete schedules or mixed currencies', () => {
      const cash = { balance: 1000, currency: 'INR', unavailableReason: '' };
      expect(getDashboardCashOutlook(cash, analytics(0, 'incomplete') as never)).toMatchObject({ remaining: null, cashAfterCommitments: null, nextMonthNeeded: 200 });
      expect(getDashboardCashOutlook({ ...cash, currency: 'USD' }, analytics(0) as never).cashAfterCommitments).toBeNull();
      expect(getDashboardCashOutlook(cash).cashAfterCommitments).toBeNull();
      expect(getDashboardCashOutlook({ ...cash, balance: null }, analytics(400) as never).cashAfterCommitments).toBeNull();
      expect(getDashboardCashOutlook({ ...cash, balance: NaN }, analytics(400) as never).cashAfterCommitments).toBeNull();
      expect(getDashboardCashOutlook({ ...cash, unavailableReason: 'Account balances could not be loaded.' }, analytics(400) as never).cashAfterCommitments).toBeNull();
    });
  });

  describe('getDashboardFinancialMovementSummary', () => {
    const accounts = [{ id: 1, currency: 'INR' }, { id: 2, currency: 'INR' }];
    const asOf = new Date('2026-12-13T12:00:00Z');
    it('separates investment funding and receipts and cancels internal transfers from net cash movement', () => {
      const result = getDashboardFinancialMovementSummary([
        { type: 'INCOME', amount: 1000, destinationAccountId: 1, date: '2026-12-01' },
        { type: 'EXPENSE', amount: 200, sourceAccountId: 1, date: '2026-12-02' },
        { type: 'INVESTMENT', amount: 300, sourceAccountId: 1, date: '2026-12-03' },
        { type: 'INVESTMENT', amount: 50, destinationAccountId: 1, date: '2026-12-04' },
        { type: 'TRANSFER', amount: 700, sourceAccountId: 1, destinationAccountId: 2, date: '2026-12-05' },
      ] as never, accounts, 'thisMonth', false, asOf);
      expect(result).toMatchObject({ income: 1000, expense: 200, investmentContributions: 300, investmentReceipts: 50, internalTransfers: 700, netCashMovement: 550, transactionCount: 5, currency: 'INR', unavailableReason: '' });
    });
    it('filters by reporting month, handles year rollover, and excludes future activity', () => {
      const transactions = [
        { type: 'INCOME', amount: 0, destinationAccountId: 1, date: '2025-12-01' },
        { type: 'INCOME', amount: 10, destinationAccountId: 1, date: '2026-01-01' },
        { type: 'INCOME', amount: 999, destinationAccountId: 1, date: '2027-01-01' },
      ];
      expect(getDashboardFinancialMovementSummary(transactions as never, accounts, 'lastMonth', false, new Date('2026-01-13'))).toMatchObject({ month: '2025-12', income: 0, netCashMovement: 0, transactionCount: 1 });
      expect(getDashboardFinancialMovementSummary(transactions as never, accounts, 'all', false, asOf)).toMatchObject({ income: 10, transactionCount: 2 });
    });
    it.each([
      { type: 'INCOME', amount: null, destinationAccountId: 1, date: '2026-12-01' },
      { type: 'INCOME', amount: 10, destinationAccountId: 99, date: '2026-12-01' },
      { type: 'INCOME', amount: 10, date: '2026-12-01' },
      { type: 'INCOME', amount: 10, destinationAccountId: 1, date: 'invalid' },
      { type: 'EXPENSE', amount: 10, destinationAccountId: 1, date: '2026-12-01' },
    ])('keeps unsupported or missing activity unavailable instead of reporting zero: %j', (transaction) => {
      const result = getDashboardFinancialMovementSummary([transaction] as never, accounts, 'thisMonth', false, asOf);
      expect(result.netCashMovement).toBeNull();
      expect(result.unavailableReason).not.toBe('');
    });
    it('rejects cross-currency totals and exposes resource failures distinctly from no activity', () => {
      expect(getDashboardFinancialMovementSummary([{ type: 'TRANSFER', amount: 10, sourceAccountId: 1, destinationAccountId: 2, date: '2026-12-01' }] as never, [{ id: 1, currency: 'INR' }, { id: 2, currency: 'USD' }], 'all', false, asOf).netCashMovement).toBeNull();
      expect(getDashboardFinancialMovementSummary([], accounts, 'all', true, asOf).netCashMovement).toBeNull();
      expect(getDashboardFinancialMovementSummary([], accounts, 'all', false, asOf)).toMatchObject({ transactionCount: 0, netCashMovement: 0, unavailableReason: '' });
    });
  });

  describe('getDashboardRetirementBucketSummary', () => {
    const cash = { balance: 100, currency: 'INR', unavailableReason: '' };
    const analytics = {
      responseContext: { currency: 'INR' },
      lifetimePerformance: [{ currency: 'INR', currentValue: 200 }],
      widgets: {
        assetTypePerformance: { rows: [{ key: 'RETIREMENT', currentValue: 150, investmentIds: [12, 13] }] },
        contributionSchedule: {
          nextMonth: '2027-01',
          nextMonthPayments: [{ investmentId: 12, amount: 5 }],
          nextMonthScheduledPayments: [{ investmentId: 12, amount: 25 }, { investmentId: '13', amount: 50 }, { investmentId: 99, amount: 999 }],
        },
      },
    };

    it('uses full Retirement scheduled amounts and the same overall wealth as the KPI', () => {
      expect(getDashboardRetirementBucketSummary(cash, analytics as never)).toMatchObject({ monthlyPlannedFunding: 75, fundingMonth: '2027-01', wealthShare: 50 });
    });

    it('does not substitute outstanding dues when full scheduled amounts are missing', () => {
      const data = { ...analytics, widgets: { ...analytics.widgets, contributionSchedule: { nextMonth: '2027-01', nextMonthPayments: [{ investmentId: 12, amount: 5 }] } } };
      expect(getDashboardRetirementBucketSummary(cash, data as never).monthlyPlannedFunding).toBeNull();
      expect(getDashboardRetirementBucketSummary(cash).wealthShare).toBeNull();
    });

    it('preserves zero funding and zero corpus share', () => {
      const data = { ...analytics, widgets: { assetTypePerformance: { rows: [{ key: 'RETIREMENT', currentValue: 0, investmentIds: [12] }] }, contributionSchedule: { nextMonth: '2027-01', nextMonthScheduledPayments: [] } } };
      expect(getDashboardRetirementBucketSummary(cash, data as never)).toMatchObject({ monthlyPlannedFunding: 0, wealthShare: 0 });
    });

    it.each([0, -200, Number.NaN, null])('does not calculate share from an invalid overall-wealth denominator with cash %s', (balance) => {
      expect(getDashboardRetirementBucketSummary({ ...cash, balance }, { ...analytics, lifetimePerformance: [{ currency: 'INR', currentValue: 0 }] } as never).wealthShare).toBeNull();
    });

    it('rejects incompatible currencies and invalid scheduled amounts while retaining independent metrics', () => {
      expect(getDashboardRetirementBucketSummary({ ...cash, currency: 'USD' }, analytics as never)).toMatchObject({ monthlyPlannedFunding: 75, wealthShare: null });
      const data = { ...analytics, widgets: { ...analytics.widgets, contributionSchedule: { nextMonthScheduledPayments: [{ investmentId: 12, amount: Number.NaN }] } } };
      expect(getDashboardRetirementBucketSummary(cash, data as never)).toMatchObject({ monthlyPlannedFunding: null, wealthShare: 50 });
    });
  });

  describe('getDashboardRetirementSummary', () => {
    it('uses recorded retirement values without including protection, closed holdings, or other asset types', () => {
      const result = getDashboardRetirementSummary({ responseContext: { currency: 'INR' }, widgets: { assets: [
        { assetType: 'RETIREMENT', status: 'active', currentValue: 150, currentValueSource: 'DERIVED', currency: 'INR' },
        { assetType: 'RETIREMENT', status: 'closed', currentValue: 999, currency: 'INR' },
        { assetType: 'RETIREMENT', status: 'active', accountingTreatment: 'PROTECTION_EXPENSE', currentValue: 999, currency: 'INR' },
        { assetType: 'EQUITY', status: 'active', currentValue: 999, currency: 'INR' },
      ] } } as never);
      expect(result).toMatchObject({ count: 1, currentValue: 150, currency: 'INR', estimated: true, unavailableReason: '' });
    });
    it('distinguishes zero retirement holdings from missing valuations and incompatible currencies', () => {
      const analytics = { responseContext: { currency: 'INR' }, widgets: { assets: [] } };
      expect(getDashboardRetirementSummary(analytics as never).currentValue).toBe(0);
      expect(getDashboardRetirementSummary().currentValue).toBeNull();
      expect(getDashboardRetirementSummary({ ...analytics, widgets: { assets: [{ assetType: 'RETIREMENT', status: 'active' }] } } as never).currentValue).toBeNull();
      expect(getDashboardRetirementSummary({ ...analytics, widgets: { assets: [{ assetType: 'RETIREMENT', status: 'active', currentValue: 10, currency: 'USD' }, { assetType: 'RETIREMENT', status: 'active', currentValue: 10, currency: 'INR' }] } } as never).currentValue).toBeNull();
    });
  });

  describe('getDashboardAccountOverviewRows', () => {
  it('sorts account rows by balance and transaction count while preserving currency', () => {
    expect(getDashboardAccountOverviewRows([
      { id: 1, displayName: 'Savings', currentBalance: 100, currency: 'INR' },
      { id: 2, name: 'Wallet', currentBalance: 100, currency: 'USD' },
      { id: 3, name: 'Credit', currentBalance: -50, currency: 'EUR' },
    ], { 1: 1, 2: 3 })).toEqual([
      { id: 2, name: 'Wallet', balance: 100, currency: 'USD', transactions: 3, percentage: 100 },
      { id: 1, name: 'Savings', balance: 100, currency: 'INR', transactions: 1, percentage: 100 },
      { id: 3, name: 'Credit', balance: -50, currency: 'EUR', transactions: 0, percentage: null },
    ]);
  });

  it('compares balances within each currency and excludes inactive accounts', () => {
    const rows = getDashboardAccountOverviewRows([
      { id: 1, name: 'Small', currentBalance: 25, currency: 'INR' },
      { id: 2, name: 'Large', currentBalance: 75, currency: 'INR' },
      { id: 3, name: 'Dollar', currentBalance: 20, currency: 'USD' },
      { id: 4, name: 'Inactive', currentBalance: 1000, currency: 'INR', isActive: false },
    ], {});
    expect(rows.map(({ id, percentage }) => ({ id, percentage }))).toEqual([
      { id: 2, percentage: 75 }, { id: 1, percentage: 25 }, { id: 3, percentage: 100 },
    ]);
  });

  it('does not create allocation percentages from missing, negative or zero-only balances', () => {
    const rows = getDashboardAccountOverviewRows([
      { id: 1, currentBalance: 100, currency: 'INR' },
      { id: 2, currency: 'INR' },
      { id: 3, currentBalance: -10, currency: 'USD' },
      { id: 4, currentBalance: 100, currency: 'USD' },
      { id: 5, currentBalance: 0, currency: 'EUR' },
      { id: 6, currentBalance: 20 },
    ], {});
    expect(rows.every((row) => row.percentage === null)).toBe(true);
    expect(rows.find((row) => row.id === 2)?.balance).toBeNaN();
    expect(rows.find((row) => row.id === 5)?.balance).toBe(0);
  });
  });

  it('builds expense category totals and percentages while ignoring income', () => {
    const result = getDashboardCategoryPieData([
      { id: 1, type: 'EXPENSE', amount: 25, category: 'Food' },
      { id: 2, type: 'EXPENSE', amount: 75, category: 'Food' },
      { id: 3, type: 'EXPENSE', amount: 50, category: '' },
      { id: 4, type: 'INCOME', amount: 100, category: 'Salary' },
    ] as never);

    expect(result.total).toBe(150);
    expect(result.items.map(({ name, value, percentage }) => ({ name, value, percentage }))).toEqual([
      { name: 'Food', value: 100, percentage: 2 / 3 },
      { name: 'Uncategorized', value: 50, percentage: 1 / 3 },
    ]);
  });

  it('sorts recent transactions and limits them to five', () => {
    const transactions = Array.from({ length: 6 }, (_, index) => ({
      id: index,
      type: 'EXPENSE',
      amount: index,
      date: `2026-01-${String(index + 1).padStart(2, '0')}`,
    }));

    expect(getDashboardRecentTransactions(transactions as never).map((item) => item.id)).toEqual([5, 4, 3, 2, 1]);
  });

  it('indexes categories by IDs, names, and case-insensitive aliases', () => {
    const category = { id: 'cat-1', _id: 'mongo-cat-1', name: 'Groceries' };
    const lookup = getDashboardCategoryLookup([category] as never);

    expect(lookup.get('cat-1')).toBe(category);
    expect(lookup.get('mongo-cat-1')).toBe(category);
    expect(lookup.get('groceries')).toBe(category);
  });

  it('sorts goals by progress and exposes only the first three', () => {
    const goals = [
      { id: 'low', targetAmount: 100, currentAmount: 10 },
      { id: 'complete', targetAmount: 100, currentAmount: 100 },
      { id: 'mid', targetAmount: 100, currentAmount: 50 },
      { id: 'zero', targetAmount: 0, currentAmount: 20 },
    ];

    const sorted = getDashboardSortedGoals(goals as never);
    expect(sorted.map((goal) => goal.id)).toEqual(['complete', 'mid', 'low', 'zero']);
    expect(getDashboardVisibleGoals(sorted as never).map((goal) => goal.id)).toEqual(['complete', 'mid', 'low']);
    expect(getDashboardActiveGoalsCount(goals as never)).toBe(3);
  });

  it('builds view data with account aliases and safe optional collections', () => {
    const result = getDashboardViewData({
      transactions: [], goals: [], categories: [],
      accounts: [{ id: 7, displayName: 'Savings' }],
      investments: [], taxonomyNodes: [],
    } as never);

    expect(result.accountNameById).toEqual({ 7: 'Savings' });
    expect(result.categoryLabelMap).toEqual({});
    expect(result.investments).toEqual([]);
  });

  it('calculates monthly highlights without income or expense division errors', () => {
    const transactions = [
      { type: 'INCOME', amount: 200, category: 'Salary', date: '2026-01-01' },
      { type: 'EXPENSE', amount: 50, category: 'Food', date: '2026-01-01' },
      { type: 'EXPENSE', amount: 25, category: 'Travel', date: '2026-01-02' },
    ];

    expect(getDashboardMonthlySummary(transactions as never, {
      income: 200,
      expense: 75,
      balance: 125,
    })).toMatchObject({
      highestIncome: transactions[0],
      highestExpense: transactions[1],
      totalTransactions: 3,
      averageExpense: 37.5,
      savingsRate: 62.5,
    });
    expect(getDashboardMonthlySummary([], { income: 0, expense: 0, balance: 0 })).toMatchObject({
      highestIncome: null,
      highestExpense: null,
      averageExpense: 0,
      savingsRate: 0,
    });
  });

  it('summarizes active investments, excludes non-portfolio treatments, and respects active plans', () => {
    vi.setSystemTime(new Date('2026-01-15T00:00:00Z'));
    const result = getDashboardInvestmentSummary([
      {
        id: 'one', name: 'Fund', status: 'active', totalInvested: 1000, currentValue: 1200,
        assetCategory: 'equity', activeContributionPlan: { id: 'plan-1', cadenceUnit: 'month', cadenceInterval: 1, amount: 100, nextDueDate: '2026-01-20', isActive: true },
      },
      {
        id: 'paused', name: 'Paused', status: 'active', totalInvested: 500, currentValue: 500,
        assetCategory: 'debt', activeContributionPlan: { id: 'plan-2', cadenceUnit: 'month', cadenceInterval: 1, amount: 50, nextDueDate: '2026-01-10', isActive: false },
      },
      { id: 'insurance', name: 'Insurance', status: 'active', totalInvested: 300, currentValue: 300, accountingTreatment: 'INSURANCE_SAVINGS', insuranceCover: 5000 },
    ] as never, DASHBOARD_ALL_TIME_BOUNDS, { equity: 'Equity' });

    expect(result).toMatchObject({
      activeCount: 3,
      periodTotalInvested: 1500,
      periodCurrentValue: 1700,
      periodUnrealisedGain: 200,
      insuranceCover: 5000,
      insuranceSavingsContribution: 300,
      upcomingContributionAmount: 100,
    });
    expect(result.actionItems).toEqual([
      expect.objectContaining({ id: 'one', kind: 'due', amount: 100 }),
    ]);
    vi.useRealTimers();
  });

  it('handles overdue contributions, maturities, stale valuations, and capped action items', () => {
    vi.setSystemTime(new Date('2026-06-30T00:00:00Z'));
    const investments: Array<Record<string, unknown>> = Array.from({ length: 6 }, (_, index) => ({
      id: `investment-${index}`,
      name: `Investment ${index}`,
      status: 'active',
      totalInvested: 100,
      currentValue: 90,
      startDate: '2025-01-01',
      lastValuationAt: '2025-01-01',
      activeContributionPlan: {
        id: `plan-${index}`,
        cadenceUnit: 'month',
        cadenceInterval: 1,
        amount: 25,
        nextDueDate: '2026-06-01',
        isActive: true,
      },
    }));
    investments[5].maturityDate = '2026-06-15';

    const result = getDashboardInvestmentSummary(
      investments as never,
      { start: new Date('2026-01-01'), end: new Date('2026-12-31') },
      {},
    );

    expect(result.actionItemsTotalCount).toBe(7);
    expect(result.actionItems).toHaveLength(4);
    expect(result.actionItems[0]).toMatchObject({ kind: 'overdue', amount: 25 });
    expect(result.upcomingMaturityAmount).toBe(90);
    expect(result.staleValuationCount).toBe(6);
    vi.useRealTimers();
  });
});