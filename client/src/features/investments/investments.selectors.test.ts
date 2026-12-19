import dayjs from 'dayjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getFilteredInvestments,
  getInvestmentContributionAllocation,
  getInvestmentContributionViewItems,
  getInvestmentDashboardKpis,
  getInvestmentHoldingPerformanceRows,
  getInvestmentMaturityLadderData,
  getInvestmentMonthlyTimeSeriesData,
  getInvestmentSelectedById,
  getInvestmentValueSourceSummary,
  getNormalizedInvestments,
  getUpcomingMaturitiesAndBenefits,
  getAnnualMaturityOutlook,
  getInsurancePositionData,
} from './investments.selectors';
import type { Investment } from './types/investment.types';

const daysFromNow = (days: number) => dayjs().add(days, 'day').format('YYYY-MM-DD');

const investment = (overrides: Partial<Investment> = {}): Investment => ({
  id: 'fund-1',
  name: 'Index fund',
  type: 'MUTUAL_FUND',
  category: 'EQUITY',
  assetType: 'MUTUAL_FUND',
  assetCategory: 'EQUITY',
  institution: 'Broker',
  totalInvested: 1000,
  currentValue: 1200,
  startDate: dayjs().subtract(6, 'month').format('YYYY-MM-DD'),
  status: 'active',
  accountingTreatment: 'INVESTMENT',
  ...overrides,
});

describe('investments.selectors', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('separates accounting treatments in dashboard KPIs', () => {
    const result = getInvestmentDashboardKpis([
      investment({ id: 'investment', totalInvested: 1000, currentValue: 1200, lastValuationAt: daysFromNow(-1) }),
      investment({
        id: 'savings',
        accountingTreatment: 'INSURANCE_SAVINGS',
        totalInvested: 300,
        currentValue: 250,
        insuranceCover: 5000,
      }),
      investment({
        id: 'protection',
        accountingTreatment: 'PROTECTION_EXPENSE',
        totalInvested: 80,
        currentValue: 0,
        insuranceCover: 10000,
      }),
    ]);

    expect(result).toMatchObject({
      totalInvestments: 3,
      totalContributions: 1300,
      totalInvested: 1000,
      totalCurrentValue: 1200,
      totalReturn: 200,
      returnPercentage: 20,
      insuranceSavingsContribution: 300,
      protectionExpenseTotal: 80,
      insuranceCover: 15000,
      insuranceCoverSavings: 5000,
      insuranceCoverProtection: 10000,
    });
  });

  it('resolves snapshots, estimates, invested-only values, and stale active values', () => {
    const result = getInvestmentValueSourceSummary([
      investment({ id: 'snapshot', valuationSnapshots: [{ id: 1, investmentId: 'snapshot', snapshotDate: daysFromNow(-1), marketValue: 1400 }] }),
      investment({ id: 'estimated', currentValue: 1100, lastValuationAt: daysFromNow(-10) }),
      investment({ id: 'invested', currentValue: 1400, lastValuationAt: daysFromNow(1) }),
      investment({ id: 'stale', currentValue: 900, lastValuationAt: daysFromNow(-91) }),
      investment({ id: 'no-value', accountingTreatment: 'INSURANCE_SAVINGS', totalInvested: 0, currentValue: 0, lastValuationAt: undefined }),
    ]);

    expect(result.snapshotBackedIds).toEqual(['snapshot']);
    expect(result.estimatedIds).toEqual(['estimated', 'stale']);
    expect(result.investedOnlyIds).toContain('invested');
    expect(result.staleValuationIds).toContain('stale');
    expect(result.insuranceSavingsWithoutValueIds).toEqual(['no-value']);
    expect(result.insuranceSavingsWithoutValueCount).toBe(1);
  });

  it('filters search, status, category, treatment, and ignores protection in allocation', () => {
    const values = [
      investment({ id: 'one', name: 'Alpha Fund', category: 'EQUITY' }),
      investment({ id: 'two', name: 'Beta Policy', category: 'LIFE', accountingTreatment: 'INSURANCE_SAVINGS' }),
      investment({ id: 'three', name: 'Alpha Cover', category: 'LIFE', accountingTreatment: 'PROTECTION_EXPENSE' }),
    ];

    expect(getFilteredInvestments(values, { search: ' alpha ', statusFilter: 'all', categoryFilter: 'all' })).toHaveLength(2);
    expect(getFilteredInvestments(values, { search: '', statusFilter: 'active', categoryFilter: 'EQUITY', treatmentFilter: 'INVESTMENT' })).toEqual([values[0]]);
    expect(getInvestmentContributionAllocation(values, [])).toEqual([
      { key: 'EQUITY', label: 'EQUITY', value: 1000, investmentIds: ['one'] },
      { key: 'LIFE', label: 'LIFE', value: 1000, investmentIds: ['two'] },
    ]);
  });

  it('normalizes investment summary fields for the UI', () => {
    const [normalized] = getNormalizedInvestments([
      investment({
        accountId: undefined,
        institution: undefined,
        institutionName: 'Example Bank',
      }),
    ], []);

    expect(normalized).toMatchObject({
      accountId: null,
      type: 'MUTUAL_FUND',
      category: 'EQUITY',
      institution: 'Example Bank',
    });
  });

  it('returns the selected investment or null when the ID is absent', () => {
    const selected = investment({ id: 42 });

    expect(getInvestmentSelectedById([selected], 42)).toBe(selected);
    expect(getInvestmentSelectedById([selected], 'missing')).toBeNull();
    expect(getInvestmentSelectedById([selected], null)).toBeNull();
  });

  it('builds holding performance rows for portfolio investments only', () => {
    const rows = getInvestmentHoldingPerformanceRows([
      investment({
        id: 'holding-1',
        name: 'Growth Fund',
        assetType: 'mutual_fund',
        assetCategory: 'equity',
        totalInvested: 1000,
        currentValue: 1250,
        gainLossAmount: 250,
        gainLossPercentage: 25,
        startDate: daysFromNow(-30),
        lastValuationAt: daysFromNow(-1),
        valuationSnapshots: [{
          id: 1,
          investmentId: 'holding-1',
          snapshotDate: daysFromNow(-1),
          marketValue: 1250,
        }],
      }),
      investment({ id: 'protection-1', accountingTreatment: 'PROTECTION_EXPENSE' }),
    ], 3);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      key: 'holding-1',
      label: 'Growth Fund',
      invested: 1000,
      currentValue: 1250,
      returnAmount: 250,
      returnPercentage: 25,
      investmentIds: ['holding-1'],
      assetType: 'MUTUAL_FUND',
      assetCategory: 'EQUITY',
    });
    expect(rows[0].sparkline).toHaveLength(3);
    expect(rows[0].sparkline[2]).toBe(1250);
  });

  it.each([
    { gainLossAmount: null, gainLossPercentage: null },
    { gainLossAmount: undefined, gainLossPercentage: undefined },
    { gainLossAmount: 0, gainLossPercentage: null },
    { gainLossAmount: -7, gainLossPercentage: -3.2 },
  ])('preserves server-supplied holding performance without a local fallback (%j)', (performance) => {
    const [row] = getInvestmentHoldingPerformanceRows([investment({ ...performance, currentValue: 1250 })]);
    expect(row).toMatchObject({
      currentValue: 1250,
      returnAmount: performance.gainLossAmount ?? null,
      returnPercentage: performance.gainLossPercentage ?? null,
    });
  });

  it('includes only active recurring plans and applies due-tone boundaries', () => {
    const items = getInvestmentContributionViewItems([
      investment({ id: 'overdue', activeContributionPlan: { id: 1, status: 'active', cadenceUnit: 'month', cadenceInterval: 1, amount: 10, nextDueDate: daysFromNow(-1) } }),
      investment({ id: 'soon', activeContributionPlan: { id: 2, status: 'active', cadenceUnit: 'month', cadenceInterval: 1, amount: 10, nextDueDate: daysFromNow(7) } }),
      investment({ id: 'paused', activeContributionPlan: { id: 3, status: 'paused', cadenceUnit: 'month', cadenceInterval: 1, amount: 10, nextDueDate: daysFromNow(1) } }),
    ]);

    expect(items.map((item) => item.id)).toEqual(['overdue', 'soon']);
    expect(items[0].dueTone).toBe('error');
    expect(items[1].dueTone).toBe('warning');
  });

  it('deduplicates maturity benefits and honors exclusive 30/90/180-day buckets', () => {
    const values = [investment({
      id: 'policy',
      accountingTreatment: 'INSURANCE_SAVINGS',
      maturityDate: daysFromNow(31),
      benefits: [
        { id: 1, investmentId: 'policy', benefitType: 'MATURITY', amount: 2000, benefitDate: daysFromNow(31), status: 'EXPECTED' },
        { id: 2, investmentId: 'policy', benefitType: 'BONUS', amount: 50, benefitDate: daysFromNow(30), status: 'EXPECTED' },
        { id: 3, investmentId: 'policy', benefitType: 'INTEREST', amount: 5, benefitDate: daysFromNow(91), status: 'CANCELLED' },
      ],
    })];

    expect(getUpcomingMaturitiesAndBenefits(values, '30d').map((item) => item.benefitType)).toEqual(['BONUS']);
    expect(getUpcomingMaturitiesAndBenefits(values, '90d').map((item) => item.benefitType)).toEqual(['MATURITY']);
    expect(getUpcomingMaturitiesAndBenefits(values, '180d')).toEqual([]);
  });

  describe('getAnnualMaturityOutlook', () => {
    it('reconciles contractual receipts and reminders without valuation estimates or duplicate maturity amounts', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 13, 12));
      const maturity = { id: 1, investmentId: 'fund-1', benefitType: 'MATURITY' as const, amount: 883000, benefitDate: '2026-12-31', status: 'EXPECTED' as const };
      const values = [investment({ maturityDate: maturity.benefitDate, benefits: [maturity, maturity] }),
        investment({ id: 'cover', accountingTreatment: 'PROTECTION_EXPENSE', benefits: [
          { id: 2, investmentId: 'cover', benefitType: 'RETURN_OF_PREMIUM', amount: 50000, benefitDate: '2027-01-10', status: 'EXPECTED' },
        ] }),
        investment({ id: 'unknown', maturityDate: '2027-05-01', currentValue: 999999 }),
        investment({ id: 'zero', benefits: [{ id: 3, investmentId: 'zero', benefitType: 'BONUS', amount: 0, benefitDate: '2027-06-01', status: 'EXPECTED' }] }),
      ];
      const annual = getAnnualMaturityOutlook(values);
      expect(annual.map((point) => point.year)).toEqual([2026, 2027, 2028, 2029, 2030, 2031]);
      expect(annual[0]).toMatchObject({ maturityAmount: 883000, benefitAmount: 0, total: 883000, unrecordedCount: 0 });
      expect(annual[0].items).toHaveLength(1);
      expect(annual[1]).toMatchObject({ maturityAmount: 0, benefitAmount: 50000, total: 50000, unrecordedCount: 1 });
      expect(annual[1].items.find((item) => item.investmentId === 'unknown')?.amount).toBeNull();
      expect(annual[1].items.find((item) => item.investmentId === 'zero')?.amount).toBe(0);
      expect(getUpcomingMaturitiesAndBenefits(values, '30d').reduce((sum, item) => sum + (item.amount ?? 0), 0)).toBe(933000);
    });

    it('excludes received, cancelled, contingent, invalid and closed receipts while retaining overdue near-term benefits', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 13, 12));
      const values = [investment({ maturityDate: '2026-12-20', benefits: [
        { id: 1, investmentId: 'fund-1', benefitType: 'MATURITY', amount: 100, benefitDate: '2026-12-20', status: 'RECEIVED' },
        { id: 2, investmentId: 'fund-1', benefitType: 'BONUS', amount: 20, benefitDate: '2026-12-01', status: 'EXPECTED' },
        { id: 3, investmentId: 'fund-1', benefitType: 'MONEY_BACK', amount: 30, benefitDate: '2027-01-01', status: 'CANCELLED' },
        { id: 4, investmentId: 'fund-1', benefitType: 'DEATH_BENEFIT', amount: 100000, benefitDate: '2027-01-01', status: 'EXPECTED' },
        { id: 5, investmentId: 'fund-1', benefitType: 'SURRENDER', amount: 1000, benefitDate: '2027-01-01', status: 'EXPECTED' },
        { id: 6, investmentId: 'fund-1', benefitType: 'BONUS', amount: 10, benefitDate: 'not-a-date', status: 'EXPECTED' },
        { id: 7, investmentId: 'fund-1', benefitType: 'BONUS', amount: 15, benefitDate: '2027-01-01', status: 'EXPECTED', realizedEvents: [
          { id: 1, investmentId: 'fund-1', eventType: 'BENEFIT_RECEIPT', eventDate: '2026-12-01', amount: 15, status: 'CONFIRMED' },
        ] },
      ] }), investment({ id: 'closed', status: 'closed', maturityDate: '2027-01-01' }),
        investment({ id: 'cancelled-maturity', maturityDate: '2027-02-01', benefits: [
          { id: 8, investmentId: 'cancelled-maturity', benefitType: 'MATURITY', amount: 20, benefitDate: '2027-02-01', status: 'CANCELLED' },
        ] }),
      ];
      expect(getAnnualMaturityOutlook(values).flatMap((point) => point.items)).toEqual([]);
      expect(getUpcomingMaturitiesAndBenefits(values, '30d').filter((item) => item.daysUntil < 0)).toMatchObject([{ amount: 20, daysUntil: -12 }]);
      expect(getUpcomingMaturitiesAndBenefits(values, '30d').some((item) => item.benefitType === 'MATURITY')).toBe(false);
    });

    it('extends ten-year and all-known scopes without discarding empty intervening years', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 13, 12));
      const values = [investment({ benefits: [
        { id: 1, investmentId: 'fund-1', benefitType: 'MATURITY', amount: 100, benefitDate: '2036-12-31', status: 'EXPECTED' },
        { id: 2, investmentId: 'fund-1', benefitType: 'MATURITY', amount: 200, benefitDate: '2039-01-01', status: 'EXPECTED' },
      ] })];
      expect(getAnnualMaturityOutlook(values, '5y').every((point) => point.total === 0)).toBe(true);
      expect(getAnnualMaturityOutlook(values, '10y').at(-1)).toMatchObject({ year: 2036, total: 100 });
      expect(getAnnualMaturityOutlook(values, 'all').at(-1)).toMatchObject({ year: 2039, total: 200 });
      expect(getAnnualMaturityOutlook([],'all')).toMatchObject([{ year: 2026, total: 0, items: [] }]);
    });
  });

  it('creates fiscal-year monthly series and maturity buckets', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 3, 15, 12));

    const values = [investment({ maturityDate: daysFromNow(10), startDate: '2026-04-01' })];
    const fiscalYear = `FY ${dayjs('2026-04-01').year()}-${String(dayjs('2026-04-01').year() + 1).slice(-2)}`;
    const monthly = getInvestmentMonthlyTimeSeriesData(values, fiscalYear);
    const ladder = getInvestmentMaturityLadderData(values, 1);

    expect(monthly[0].label).toMatch(/Apr 2026/);
    expect(monthly[0].invested).toBe(1000);
    expect(ladder[0].count).toBe(1);
    expect(ladder[0].investmentIds).toEqual(['fund-1']);
  });

  it('calculates insurance premiums by cadence and excludes cancelled benefits', () => {
    const result = getInsurancePositionData([
      investment({
        id: 'savings',
        assetType: 'INSURANCE',
        accountingTreatment: 'INSURANCE_SAVINGS',
        totalInvested: 1200,
        insuranceCover: 5000,
        activeContributionPlan: { id: 1, status: 'active', cadenceUnit: 'month', cadenceInterval: 1, amount: 100 },
        benefits: [
          { id: 1, investmentId: 'savings', benefitType: 'BONUS', amount: 100, benefitDate: daysFromNow(10), status: 'EXPECTED' },
          { id: 2, investmentId: 'savings', benefitType: 'BONUS', amount: 999, benefitDate: daysFromNow(20), status: 'CANCELLED' },
        ],
      }),
      investment({ id: 'cover', assetType: 'INSURANCE', accountingTreatment: 'PROTECTION_EXPENSE', totalInvested: 80, insuranceCover: 10000 }),
    ], []);

    expect(result.summary).toMatchObject({
      totalCover: 15000,
      savingsPremiumPaid: 1200,
      protectionPremiumPaid: 80,
      annualSavingsPremium: 1200,
      expectedBenefitsTotal: 100,
      activePoliciesCount: 2,
    });
  });

  it('accepts runtime insurance estimates and observed zero but rejects raw manual and protection values', () => {
    const result = getInsurancePositionData([
      investment({ id: 'manual', assetType: 'INSURANCE', accountingTreatment: 'INSURANCE_SAVINGS', currentValue: 500, currentValueSource: 'manual', premiumsPaid: 80 }),
      investment({ id: 'zero', assetType: 'INSURANCE', accountingTreatment: 'INSURANCE_SAVINGS', currentValue: 0, currentValueSource: 'valuation_snapshot', premiumsPaid: 80 }),
      investment({ id: 'estimated', assetType: 'INSURANCE', accountingTreatment: 'INSURANCE_SAVINGS', currentValue: 70, currentValueSource: 'estimated', premiumsPaid: 80 }),
      investment({ id: 'protection', assetType: 'INSURANCE', accountingTreatment: 'PROTECTION_EXPENSE', currentValue: 5000, currentValueSource: 'valuation_snapshot', premiumsPaid: 100 }),
    ], []);

    expect(result.policyRows.find((row) => row.key === 'manual')?.currentValue).toBeUndefined();
    expect(result.policyRows.find((row) => row.key === 'zero')?.currentValue).toBe(0);
    expect(result.policyRows.find((row) => row.key === 'estimated')?.currentValue).toBe(70);
    expect(result.policyRows.find((row) => row.key === 'protection')?.currentValue).toBeUndefined();
    expect(result.categoryRows[0].currentValue).toBeUndefined();
    expect(result.summary.savingsPremiumPaid).toBe(240);
    expect(result.summary.protectionPremiumPaid).toBe(100);
  });
});