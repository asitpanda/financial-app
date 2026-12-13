import { InvestmentEventType } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InvestmentEventsService } from '../../investment-events/investment-events.service';
import type { ValuationSnapshotsService } from '../../valuation-snapshots/valuation-snapshots.service';
import type { EventLike, SnapshotLike, SummaryInvestment } from '../investment.types';
import { AnalyticsEngineService } from './analytics-engine.service';
import type { AnalyticsFacts, AnalyticsQuery } from './analytics.types';

function createService() {
  return new AnalyticsEngineService({} as never, {} as never);
}

function event(overrides: Partial<EventLike> = {}): EventLike {
  return {
    status: 'CONFIRMED',
    investmentId: 1,
    eventType: InvestmentEventType.CONTRIBUTION,
    eventDate: new Date('2026-01-01T00:00:00.000Z'),
    amount: 100,
    ...overrides,
  };
}

function investment(overrides: Partial<SummaryInvestment> = {}): SummaryInvestment {
  return {
    id: 1,
    userId: 7,
    accountId: null,
    assetTaxonomyId: null,
    assetTypeMetaId: 1,
    assetCategoryMetaId: 1,
    name: 'Portfolio holding',
    assetType: 'EQUITY',
    assetCategory: 'STOCK',
    accountingTreatment: 'INVESTMENT',
    accountingTreatmentOverride: null,
    institutionName: null,
    referenceNumber: null,
    status: 'ACTIVE',
    currency: 'INR',
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    maturityDate: null,
    totalInvested: 100,
    currentValue: 120,
    currentValueSource: null,
    lastValuationAt: null,
    insuranceCover: null,
    contributionMode: 'MANUAL',
    notes: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function snapshot(overrides: Partial<SnapshotLike> = {}): SnapshotLike {
  return {
    id: 1,
    investmentId: 1,
    snapshotDate: new Date('2026-01-31T23:59:59.999Z'),
    marketValue: 150,
    ...overrides,
  };
}

function query(overrides: Partial<AnalyticsQuery> = {}): AnalyticsQuery {
  return {
    range: 'ALL',
    granularity: 'MONTH',
    calendar: 'FISCAL',
    fiscalYearStartMonth: 3,
    from: new Date('2026-01-01T00:00:00.000Z'),
    to: new Date('2026-01-31T23:59:59.999Z'),
    ...overrides,
  };
}

describe('AnalyticsEngineService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('calculateRecordedWealthHistory', () => {
    const asOf = new Date('2026-02-28T23:59:59.999Z');

    it('uses dated valuations without current principal fallbacks and excludes protection', () => {
      const history: AnalyticsFacts = {
        investments: [investment({ totalInvested: 9999 }), investment({ id: 2, accountingTreatment: 'PROTECTION_EXPENSE', currentValue: 9999 })],
        events: [event()], snapshots: [snapshot()],
      };
      const points = createService().calculateRecordedWealthHistory(history, [new Date('2026-01-15'), new Date('2026-01-31T23:59:59.999Z')], asOf);
      expect(points.map((point) => point.investmentWealth)).toEqual([100, 150]);
      expect(points.map((point) => point.estimated)).toEqual([true, false]);
    });

    it('keeps missing investment history as a gap instead of a zero value', () => {
      const points = createService().calculateRecordedWealthHistory({ investments: [investment()], events: [], snapshots: [] }, [new Date('2026-01-15')], asOf);
      expect(points[0].investmentWealth).toBeNull();
      expect(points[0].unavailableReasons.some((reason) => reason.includes('dated valuation or capital history'))).toBe(true);
    });

    it('preserves pre-settlement wealth and zeros verified settled holdings', () => {
      const history: AnalyticsFacts = {
        investments: [investment({ status: 'CLOSED', closedAt: new Date('2026-02-01'), closingBenefitId: 7 })],
        events: [event(), event({ eventDate: new Date('2026-02-01'), eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 160, linkedBenefitId: 7 })],
        snapshots: [snapshot()],
      };
      const points = createService().calculateRecordedWealthHistory(history, [new Date('2026-01-31T23:59:59.999Z'), asOf], asOf);
      expect(points.map((point) => point.investmentWealth)).toEqual([150, 0]);
    });
  });

  describe('calculateWealthGrowth', () => {
    const asOf = new Date('2026-01-31T23:59:59.999Z');
    const openingDate = '2026-01-01T00:00:00.000Z';
    const facts = (): AnalyticsFacts => ({
      investments: [investment()],
      events: [
        event({ eventType: InvestmentEventType.OPENING_BALANCE, amount: 2000000 }),
        event({ eventDate: '2026-01-10', amount: 400000 }),
        event({ eventDate: '2026-01-15', eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 100000 }),
      ],
      snapshots: [snapshot({ snapshotDate: openingDate, marketValue: 2000000 }), snapshot({ id: 2, marketValue: 2600000 })],
    });

    it('reconciles the acceptance example with 30 percent growth and equal funding and gain attribution', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const [result] = createService().calculateWealthGrowth(facts(), asOf);
      expect(result).toMatchObject({
        key: 'since-onboarding', openingWealth: 2000000, newlyOnboardedWealth: 0,
        contributions: 400000, receipts: 100000, currentWealth: 2600000,
        netAdditionalFunding: 300000, periodProfitLoss: 300000, wealthGrowth: 600000,
        wealthGrowthPercentage: 30, fundingPercentage: 50, gainPercentage: 50,
        estimated: false, historyQuality: 'partial', unavailableReasons: [],
      });
      expect(result.currentWealth).toBe(result.openingWealth! + result.newlyOnboardedWealth! +
        result.contributions! - result.receipts! + result.periodProfitLoss!);
    });

    it('separates historical wealth onboarded later from contributions and investment gains', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.investments.push(investment({ id: 2, name: 'Imported holding', createdAt: new Date('2026-01-10'), startDate: new Date('2025-01-01') }));
      history.events.push(event({ investmentId: 2, eventDate: '2026-01-10', eventType: InvestmentEventType.OPENING_BALANCE, amount: 500000 }));
      history.snapshots.push(snapshot({ investmentId: 2, snapshotDate: '2026-01-10', marketValue: 700000 }));
      const [result] = createService().calculateWealthGrowth(history, asOf);
      expect(result).toMatchObject({ newlyOnboardedWealth: 700000, contributions: 400000, currentWealth: 3300000, periodProfitLoss: 300000, wealthGrowth: 600000 });
    });

    it('treats confirmed funding into a new holding as additional contributions rather than imported wealth', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.investments.push(investment({ id: 2, createdAt: new Date('2026-01-10'), startDate: new Date('2026-01-10') }));
      history.events.push(event({ investmentId: 2, eventDate: '2026-01-10', amount: 400000 }));
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({
        newlyOnboardedWealth: 0, contributions: 800000, currentWealth: 3000000,
        periodProfitLoss: 300000, wealthGrowth: 1000000, estimated: true,
      });
    });

    it('does not use invalid or future snapshots to rewrite opening or closing wealth', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.snapshots.push(snapshot({ id: 3, snapshotDate: '2026-01-31', marketValue: -1 }),
        snapshot({ id: 4, snapshotDate: '2026-02-01', marketValue: 99999999 }));
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ openingWealth: 2000000, currentWealth: 2600000, periodProfitLoss: 300000 });
    });

    it('includes savings premiums and actual benefits but excludes protection and retained income from fallback wealth', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.investments[0].accountingTreatment = 'INSURANCE_SAVINGS';
      history.investments.push(investment({ id: 2, accountingTreatment: 'PROTECTION_EXPENSE', totalInvested: 999999 }));
      history.snapshots = [];
      history.events[0].eventType = InvestmentEventType.PREMIUM;
      history.events[1].eventType = InvestmentEventType.PREMIUM;
      history.events[2].eventType = InvestmentEventType.BENEFIT_RECEIPT;
      history.events.push(event({ investmentId: 2, eventType: InvestmentEventType.PREMIUM, amount: 999999 }),
        event({ eventDate: '2026-01-20', eventType: InvestmentEventType.INCOME_CREDIT, amount: 900000 }),
        event({ eventDate: '2026-01-20', status: 'EXPECTED', eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 999999 }),
        event({ eventDate: '2026-02-01', eventType: InvestmentEventType.PREMIUM, amount: 999999 }));
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({
        openingWealth: 2000000, currentWealth: 2300000, contributions: 400000, receipts: 100000,
        periodProfitLoss: 0, estimated: true, valueSources: { estimatedValue: 2300000, estimatedCount: 1 },
      });
    });

    it('preserves negative P/L without a misleading attribution distribution', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.snapshots[1].marketValue = 1500000;
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({
        periodProfitLoss: -800000, wealthGrowth: -500000, wealthGrowthPercentage: -25,
        fundingPercentage: null, gainPercentage: null,
      });
    });

    it('preserves observed zero opening wealth without computing a growth percentage', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.snapshots[0].marketValue = 0;
      history.snapshots[1].marketValue = 300000;
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ openingWealth: 0, currentWealth: 300000, wealthGrowthPercentage: null, estimated: false });
    });

    it('does not reconstruct missing dated history from the current stored balance', () => {
      const history = facts();
      history.events = [];
      history.snapshots = [];
      history.investments[0].totalInvested = 999999;
      const [result] = createService().calculateWealthGrowth(history, asOf);
      expect(result).toMatchObject({ openingWealth: null, currentWealth: null, periodProfitLoss: null, fundingPercentage: null });
      expect(result.unavailableReasons).toContain('Portfolio holding: dated valuation or capital history is missing.');
    });

    it('retains settlement receipts and gains while making settled remaining wealth zero', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.investments[0] = investment({ status: 'closed', closedAt: new Date('2026-01-15'), closingBenefitId: 9 });
      history.events = [history.events[0], event({ eventDate: '2026-01-15', eventType: InvestmentEventType.BENEFIT_RECEIPT, linkedBenefitId: 9, amount: 2300000 })];
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ openingWealth: 2000000, currentWealth: 0, receipts: 2300000, periodProfitLoss: 300000, fundingPercentage: null });
      history.investments[0].closedAt = null;
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ openingWealth: null, currentWealth: null, periodProfitLoss: null });
    });

    it('makes incomplete cash amounts and later opening imports unavailable rather than inventing performance', () => {
      const history = facts();
      history.events[1].amount = null;
      history.events.push(event({ eventDate: '2026-01-20', eventType: InvestmentEventType.OPENING_INCOME_CREDIT, amount: 500000 }));
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ contributions: null, newlyOnboardedWealth: null, periodProfitLoss: null, gainPercentage: null });
    });

    it('keeps a valid observation authoritative when older funding amounts are missing', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.events[0].amount = null;
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ openingWealth: 2000000, currentWealth: 2600000, periodProfitLoss: 300000 });
    });

    it('withholds funding attribution for historical premiums imported after onboarding', () => {
      const history = facts();
      history.investments[0].accountingTreatment = 'INSURANCE_SAVINGS';
      history.events[1].eventType = InvestmentEventType.PREMIUM;
      history.events[1].eventSource = 'HISTORICAL_IMPORT';
      expect(createService().calculateWealthGrowth(history, asOf)[0]).toMatchObject({ contributions: null, periodProfitLoss: null, fundingPercentage: null });
    });

    it('returns only the onboarding bridge and does not combine currencies', () => {
      vi.useFakeTimers();
      vi.setSystemTime(asOf);
      const history = facts();
      history.investments[0].createdAt = new Date('2025-01-01');
      history.investments[0].startDate = new Date('2025-01-01');
      expect(createService().calculateWealthGrowth(history, asOf).map((period) => period.key)).toEqual(['since-onboarding']);
      history.investments.push(investment({ id: 2, currency: 'USD' }));
      expect(createService().calculateWealthGrowth(history, asOf)).toEqual([]);
      expect(createService().calculateWealthGrowth({ investments: [], events: [], snapshots: [] }, asOf)).toEqual([]);
    });
  });

  describe('resolveInvestmentPortfolioValue', () => {
    it.each(['INVESTMENT', 'INSURANCE_SAVINGS'] as const)('uses recorded funding less actual receipts for %s without a snapshot', (accountingTreatment) => {
      const result = createService().resolveInvestmentPortfolioValue(investment({ accountingTreatment, currentValue: 999999 }), [], new Date('2026-01-31'), [
        event({ eventType: accountingTreatment === 'INSURANCE_SAVINGS' ? InvestmentEventType.PREMIUM : InvestmentEventType.CONTRIBUTION, amount: 400000 }),
        event({ eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 200000 }),
        event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 50000 }),
      ]);
      expect(result).toEqual({ value: 200000, source: 'estimated' });
    });

    it.each([250000, 0])('prefers the latest valid recorded snapshot including %s', (marketValue) => {
      const result = createService().resolveInvestmentPortfolioValue(investment({ accountingTreatment: 'INSURANCE_SAVINGS' }), [
        snapshot({ id: 1, snapshotDate: '2026-01-15', marketValue: 100 }),
        snapshot({ id: 2, snapshotDate: '2026-01-15', marketValue }),
        snapshot({ id: 3, snapshotDate: '2026-01-20', marketValue: -1 }),
        snapshot({ id: 4, snapshotDate: '2026-02-01', marketValue: 999999 }),
      ], new Date('2026-01-31'), [event({ eventType: InvestmentEventType.PREMIUM, amount: 400000 })]);
      expect(result).toEqual({ value: marketValue, source: 'snapshot' });
    });

    it('ignores future and unconfirmed receipts and floors exhausted funding at zero', () => {
      const holding = investment();
      const events = [event(), event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 20 }),
        event({ eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 500, status: 'PENDING' }),
        event({ eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 500, eventDate: '2026-02-01' })];
      expect(createService().resolveInvestmentPortfolioValue(holding, [], new Date('2026-01-31'), events)).toEqual({ value: 80, source: 'estimated' });
      expect(createService().resolveInvestmentPortfolioValue(holding, [], new Date('2026-02-02'), events)).toEqual({ value: 0, source: 'estimated' });
    });

    it.each([
      { accountingTreatment: 'PROTECTION_EXPENSE' as const },
      { status: 'closed', closedAt: new Date('2026-01-15') },
    ])('excludes protection or settled wealth even with a snapshot: %j', (overrides) => {
      expect(createService().resolveInvestmentPortfolioValue(investment(overrides), [snapshot()], new Date('2026-01-31'), [event()])).toEqual({ value: 0, source: 'estimated' });
    });
  });

  describe('calculate', () => {
    it.each([null, 90, 0])('preserves savings capital and receipts independently of policy valuation %s', async (policyValue) => {
      const [point] = await createService().calculate(query(), {
        investments: [
          investment(),
          investment({ id: 2, assetType: 'INSURANCE', accountingTreatment: 'INSURANCE_SAVINGS', totalInvested: 80, currentValue: 999, currentValueSource: 'manual' }),
          investment({ id: 3, accountingTreatment: 'PROTECTION_EXPENSE', totalInvested: 5000 }),
        ],
        events: [
          event(),
          event({ investmentId: 2, eventType: InvestmentEventType.PREMIUM, amount: 80 }),
          event({ investmentId: 2, eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 10 }),
          event({ investmentId: 3, eventType: InvestmentEventType.PREMIUM, amount: 5000 }),
        ],
        snapshots: [snapshot({ marketValue: 120 }), ...(policyValue == null ? [] : [snapshot({ investmentId: 2, marketValue: policyValue })])],
      });

      expect(point.state).toEqual({
        cumulativeInvested: 180,
        cumulativeWithdrawn: 0,
        cumulativeReceived: 10,
        portfolioValue: 120 + (policyValue ?? 70),
        returnAmount: (policyValue ?? 70) - 50,
      });
      expect(point.breakdown).toEqual({ invested: { EQUITY: 100, INSURANCE: 80 }, returns: { EQUITY: 20, INSURANCE: (policyValue ?? 70) - 70 } });
      expect(point.dataQuality.portfolioValue).toBe(policyValue == null ? 'derived' : 'observed');
      expect(point.activity.newPremium).toBe(80);
      expect(point.activity.newBenefitReceipt).toBe(10);
    });

    it('itemizes the exact monthly capital total with chronological contributions and savings premiums', async () => {
      const points = await createService().calculate(query({ includeCapitalAdditions: true }), {
        investments: [
          investment(),
          investment({ id: 2, name: 'Savings policy', accountingTreatment: 'INSURANCE_SAVINGS' }),
          investment({ id: 3, accountingTreatment: 'PROTECTION_EXPENSE' }),
        ],
        snapshots: [],
        events: [
          event({ id: 2, amount: 25, eventDate: '2026-01-31T23:59:59.999Z' }),
          event({ id: 1, amount: 100 }),
          event({ id: 3, investmentId: 2, amount: 50, eventDate: '2026-01-10T00:00:00.000Z' }),
          event({ id: 4, investmentId: 2, eventType: InvestmentEventType.PREMIUM, amount: 75, eventDate: '2026-01-20T00:00:00.000Z' }),
          event({ id: 5, amount: 0, eventDate: '2026-01-21T00:00:00.000Z' }),
          event({ eventType: InvestmentEventType.OPENING_BALANCE, amount: 1000 }),
          event({ eventType: InvestmentEventType.OPENING_INCOME_CREDIT, amount: 1000 }),
          event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 1000 }),
          event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 10 }),
          event({ eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 10 }),
          event({ status: 'PENDING', amount: 1000 }),
          event({ status: 'SKIPPED', amount: 1000 }),
          event({ investmentId: 3, eventType: InvestmentEventType.PREMIUM, amount: 1000 }),
          event({ eventDate: '2025-12-31T23:59:59.999Z', amount: 1000 }),
          event({ eventDate: '2026-02-01T00:00:00.000Z', amount: 1000 }),
        ],
      });

      expect(points).toHaveLength(1);
      expect(points[0].capitalAdditions).toEqual([
        { eventId: 1, investmentId: '1', investmentName: 'Portfolio holding', eventDate: '2026-01-01T00:00:00.000Z', type: 'CONTRIBUTION', amount: 100 },
        { eventId: 3, investmentId: '2', investmentName: 'Savings policy', eventDate: '2026-01-10T00:00:00.000Z', type: 'PREMIUM', amount: 50 },
        { eventId: 4, investmentId: '2', investmentName: 'Savings policy', eventDate: '2026-01-20T00:00:00.000Z', type: 'PREMIUM', amount: 75 },
        { eventId: 5, investmentId: '1', investmentName: 'Portfolio holding', eventDate: '2026-01-21T00:00:00.000Z', type: 'CONTRIBUTION', amount: 0 },
        { eventId: 2, investmentId: '1', investmentName: 'Portfolio holding', eventDate: '2026-01-31T23:59:59.999Z', type: 'CONTRIBUTION', amount: 25 },
      ]);
      expect(points[0].activity.newContribution).toBe(125);
      expect(points[0].activity.newPremium).toBe(125);
      expect(points[0].capitalAdditions?.reduce((total, addition) => total + addition.amount, 0))
        .toBe(points[0].activity.newContribution + points[0].activity.newPremium);
    });

    it('distinguishes an empty capital detail list from unrequested details', async () => {
      const facts: AnalyticsFacts = { investments: [investment()], snapshots: [], events: [] };
      const [withDetails] = await createService().calculate(query({ includeCapitalAdditions: true }), facts);
      const [withoutDetails] = await createService().calculate(query(), facts);

      expect(withDetails.capitalAdditions).toEqual([]);
      expect(withDetails.activity.newContribution + withDetails.activity.newPremium).toBe(0);
      expect(withoutDetails).not.toHaveProperty('capitalAdditions');
    });

    it('reconciles monthly activity, principal, income and withdrawals at inclusive date boundaries', async () => {
      const facts: AnalyticsFacts = {
        investments: [investment()],
        snapshots: [],
        events: [
          event({ eventDate: '2025-12-31T23:59:59.999Z', amount: 40 }),
          event({ eventType: InvestmentEventType.OPENING_BALANCE, amount: 100 }),
          event({ eventDate: '2026-01-31T23:59:59.999Z', amount: 50 }),
          event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 10 }),
          event({ eventType: InvestmentEventType.OPENING_INCOME_CREDIT, amount: 5 }),
          event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 20 }),
          event({ eventDate: '2026-02-01T00:00:00.000Z', amount: 30 }),
          event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, eventDate: '2026-02-28T23:59:59.999Z', amount: 15 }),
          event({ eventType: InvestmentEventType.INCOME_CREDIT, eventDate: '2026-03-15T12:00:00.000Z', amount: 2 }),
          event({ eventDate: '2026-03-15T12:00:00.001Z', amount: 999 }),
          event({ status: 'PENDING', amount: 999 }),
          event({ status: null, amount: 999 }),
          event({ eventDate: null, amount: 999 }),
          event({ eventType: null, amount: 999 }),
          event({ eventType: InvestmentEventType.BENEFIT_RECEIPT, amount: 999 }),
        ],
      };

      const points = await createService().calculate(query({ to: new Date('2026-03-15T12:00:00.000Z') }), facts);

      expect(points.map((point) => point.period.key)).toEqual(['2026-01', '2026-02', '2026-03']);
      expect(points.map((point) => point.activity)).toEqual([
        { newContribution: 150, newWithdrawal: 20, newPremium: 0, newIncomeCredit: 15, netCashFlow: 130 },
        { newContribution: 30, newWithdrawal: 15, newPremium: 0, newIncomeCredit: 0, netCashFlow: 15 },
        { newContribution: 0, newWithdrawal: 0, newPremium: 0, newIncomeCredit: 2, netCashFlow: 0 },
      ]);
      expect(points.map((point) => point.state)).toEqual([
        { cumulativeInvested: 170, cumulativeWithdrawn: 20, portfolioValue: 185, returnAmount: 15 },
        { cumulativeInvested: 185, cumulativeWithdrawn: 35, portfolioValue: 200, returnAmount: 15 },
        { cumulativeInvested: 185, cumulativeWithdrawn: 35, portfolioValue: 202, returnAmount: 17 },
      ]);
      expect(points[2].breakdown).toEqual({ invested: { EQUITY: 185 }, returns: { EQUITY: 17 } });
      expect(points[2].valueSources).toEqual({ snapshot: 0, derived: 202, invested: 0 });
      expect(points.map((point) => point.dataQuality)).toEqual(Array(3).fill({ cashFlow: 'complete', portfolioValue: 'derived' }));
    });

    it('aggregates asset classes and reconciles snapshot, estimated and invested value sources', async () => {
      const points = await createService().calculate(query(), {
        investments: [
          investment({ totalInvested: 100 }),
          investment({ id: 2, totalInvested: 50, currentValue: 40, lastValuationAt: new Date('2026-01-15T00:00:00.000Z') }),
          investment({ id: 3, assetType: 'BOND', totalInvested: 200 }),
          investment({ id: 4, assetType: undefined, totalInvested: 25 }),
          investment({ id: 5, startDate: new Date('2026-02-01T00:00:00.000Z'), totalInvested: 900 }),
        ],
        events: [],
        snapshots: [snapshot({ investmentId: '1', marketValue: 130 })],
      });

      expect(points[0]).toMatchObject({
        activity: { newContribution: 0, newWithdrawal: 0, newPremium: 0, newIncomeCredit: 0, netCashFlow: 0 },
        state: { cumulativeInvested: 375, cumulativeWithdrawn: 0, portfolioValue: 395, returnAmount: null },
        breakdown: { invested: { EQUITY: 150, BOND: 200, OTHER: 25 }, returns: { EQUITY: null, BOND: null, OTHER: null } },
        valueSources: { snapshot: 130, derived: 40, invested: 225 },
        dataQuality: { cashFlow: 'complete', portfolioValue: 'observed' },
      });
    });

    it('estimates savings from premiums less receipts before a snapshot and excludes protection', async () => {
      const points = await createService().calculate(query({ to: new Date('2026-02-28T23:59:59.999Z') }), {
        investments: [
          investment({ accountingTreatment: 'INSURANCE_SAVINGS', assetType: 'INSURANCE' }),
          investment({ id: 2, accountingTreatment: 'PROTECTION_EXPENSE', totalInvested: 5000 }),
        ],
        events: [
          event({ eventType: InvestmentEventType.PREMIUM, amount: 100 }),
          event({ eventType: InvestmentEventType.CONTRIBUTION, amount: 50 }),
          event({ eventType: InvestmentEventType.OPENING_BALANCE, amount: 25 }),
          event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 10 }),
          event({ investmentId: 2, eventType: InvestmentEventType.PREMIUM, amount: 5000 }),
        ],
        snapshots: [snapshot({ snapshotDate: '2026-02-01T00:00:00.000Z', marketValue: 150 }), snapshot({ investmentId: 2, marketValue: 9000 })],
      });

      expect(points[0]).toMatchObject({
        activity: { openingCapital: 25, newContribution: 0, newWithdrawal: 10, newPremium: 150, newIncomeCredit: 0, netCashFlow: 140 },
        state: { cumulativeInvested: 175, cumulativeWithdrawn: 10, cumulativeReceived: 10, portfolioValue: 165, returnAmount: 0 },
        breakdown: { invested: { INSURANCE: 175 }, returns: { INSURANCE: 0 } },
        valueSources: { snapshot: 0, derived: 165, invested: 0 },
        dataQuality: { cashFlow: 'partial', portfolioValue: 'derived' },
      });
      expect(points[1]).toMatchObject({
        activity: { newContribution: 0, newWithdrawal: 0, newPremium: 0, newIncomeCredit: 0, netCashFlow: 0 },
        state: { cumulativeInvested: 175, cumulativeWithdrawn: 10, cumulativeReceived: 10, portfolioValue: 150, returnAmount: -15 },
        breakdown: { invested: { INSURANCE: 175 }, returns: { INSURANCE: -15 } },
        valueSources: { snapshot: 150, derived: 0, invested: 0 },
        dataQuality: { cashFlow: 'partial', portfolioValue: 'observed' },
      });
    });

    it('uses stored savings principal only for holdings that have started and have an observed value', async () => {
      const points = await createService().calculate(query(), {
        investments: [
          investment({ accountingTreatment: 'INSURANCE_SAVINGS', assetType: 'INSURANCE' }),
          investment({ id: 2, accountingTreatment: 'INSURANCE_SAVINGS', assetType: 'INSURANCE', startDate: null }),
          investment({ id: 3, accountingTreatment: 'INSURANCE_SAVINGS', assetType: 'INSURANCE', totalInvested: undefined }),
        ],
        events: [],
        snapshots: [snapshot({ marketValue: 70 }), snapshot({ investmentId: 2, marketValue: 0 }), snapshot({ investmentId: 3, marketValue: 0 })],
      });

      expect(points[0]).toMatchObject({
        state: { cumulativeInvested: 100, cumulativeWithdrawn: 0, portfolioValue: 70, returnAmount: null },
        breakdown: { invested: { INSURANCE: 100 }, returns: { INSURANCE: null } },
        valueSources: { snapshot: 70, derived: 0, invested: 0 },
        dataQuality: { cashFlow: 'complete', portfolioValue: 'observed' },
      });
    });

    it('defaults legacy holdings without an accounting treatment to ordinary investment contributions', async () => {
      const points = await createService().calculate(query(), {
        investments: [investment({ accountingTreatment: undefined })],
        events: [event({ investmentId: '1', amount: 25 })],
        snapshots: [],
      });

      expect(points[0].activity).toEqual({ newContribution: 25, newWithdrawal: 0, newPremium: 0, newIncomeCredit: 0, netCashFlow: 25 });
      expect(points[0].state).toEqual({ cumulativeInvested: 25, cumulativeWithdrawn: 0, portfolioValue: 25, returnAmount: 0 });
    });

    it('keeps wealth and performance unknown when no portfolio facts exist', async () => {
      const points = await createService().calculate(query({ to: new Date('2026-02-01T00:00:00.000Z') }), {
        investments: [], events: [], snapshots: [],
      });

      expect(points).toHaveLength(2);
      for (const point of points) {
        expect(point.activity).toEqual({ newContribution: 0, newWithdrawal: 0, newPremium: 0, newIncomeCredit: 0, netCashFlow: 0 });
        expect(point.state).toEqual({ cumulativeInvested: 0, cumulativeWithdrawn: 0, cumulativeReceived: 0, portfolioValue: null, returnAmount: null });
        expect(point.breakdown).toEqual({ invested: {}, returns: {} });
        expect(point.valueSources).toEqual({ snapshot: 0, derived: 0, invested: 0 });
      }
      expect(points.map((point) => point.dataQuality.portfolioValue)).toEqual(['unknown', 'unknown']);
    });

    it('labels invested-only values as carried forward rather than observed or event-derived', async () => {
      const points = await createService().calculate(query(), {
        investments: [investment()],
        events: [event({ status: undefined }), event({ eventDate: undefined })],
        snapshots: [snapshot({ snapshotDate: null }), snapshot({ snapshotDate: '2026-02-01T00:00:00.000Z' })],
      });

      expect(points[0].state).toEqual({ cumulativeInvested: 100, cumulativeWithdrawn: 0, cumulativeReceived: 0, portfolioValue: 100, returnAmount: null });
      expect(points[0].valueSources).toEqual({ snapshot: 0, derived: 0, invested: 100 });
      expect(points[0].dataQuality).toEqual({ cashFlow: 'complete', portfolioValue: 'carried_forward' });
    });

    it('groups cash flow by fiscal year without double-counting the year boundary', async () => {
      const points = await createService().calculate(query({
        granularity: 'YEAR', from: new Date('2025-04-01T00:00:00.000Z'), to: new Date('2026-04-01T00:00:00.000Z'),
      }), {
        investments: [investment({ startDate: new Date('2025-04-01T00:00:00.000Z') })],
        snapshots: [],
        events: [event({ eventDate: '2026-03-31T23:59:59.999Z', amount: 100 }), event({ eventDate: '2026-04-01T00:00:00.000Z', amount: 50 })],
      });

      expect(points.map((point) => point.period.key)).toEqual(['2025', '2026']);
      expect(points.map((point) => point.activity.newContribution)).toEqual([100, 50]);
      expect(points.map((point) => point.state.cumulativeInvested)).toEqual([100, 150]);
    });

    it('uses the earliest confirmed event, snapshot or investment start when the lower bound is omitted', async () => {
      const points = await createService().calculate(query({ from: undefined }), {
        investments: [investment({ startDate: new Date('2025-12-15T00:00:00.000Z') })],
        snapshots: [snapshot({ snapshotDate: '2025-11-15T00:00:00.000Z' })],
        events: [event({ status: 'confirmed', eventDate: '2025-10-15T00:00:00.000Z', amount: 25 }), event({ status: 'PENDING', eventDate: '2020-01-01T00:00:00.000Z' })],
      });

      expect(points.map((point) => point.period.key)).toEqual(['2025-10', '2025-11', '2025-12', '2026-01']);
      expect(points[0].activity.newContribution).toBe(25);
      expect(points.map((point) => point.dataQuality.portfolioValue)).toEqual(['derived', 'observed', 'observed', 'observed']);
    });

    it('treats missing cash-flow amounts as zero', async () => {
      const points = await createService().calculate(query(), {
        investments: [investment()], snapshots: [],
        events: [
          event({ amount: null }),
          event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: undefined }),
          event({ eventType: InvestmentEventType.PREMIUM, amount: null }),
          event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: undefined }),
        ],
      });

      expect(points[0].activity).toEqual({ newContribution: 0, newWithdrawal: 0, newPremium: 0, newIncomeCredit: 0, netCashFlow: 0 });
      expect(points[0].state).toEqual({ cumulativeInvested: 0, cumulativeWithdrawn: 0, portfolioValue: 0, returnAmount: 0 });
    });

    it('returns no points for an inverted reporting range', async () => {
      await expect(createService().calculate(query({ from: new Date('2026-02-01T00:00:00.000Z') }), {
        investments: [], events: [], snapshots: [],
      })).resolves.toEqual([]);
    });
  });

  describe('loadFacts', () => {
    function setup() {
      const eventsService = { findAll: vi.fn().mockResolvedValue([]) };
      const snapshotsService = { findAll: vi.fn().mockResolvedValue([]) };
      const service = new AnalyticsEngineService(
        eventsService as unknown as InvestmentEventsService,
        snapshotsService as unknown as ValuationSnapshotsService,
      );
      return { service, eventsService, snapshotsService };
    }

    it('loads the user facts, matches numeric identifiers and excludes unrelated and future records', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-02-01T00:00:00.000Z'));
      const { service, eventsService, snapshotsService } = setup();
      const holdings = [investment()];
      const includedEvents = [event({ investmentId: '1', eventDate: '2026-02-01T00:00:00.000Z' }), event({ eventDate: null }), event({ status: 'PENDING' })];
      const includedSnapshots = [snapshot({ investmentId: '1', snapshotDate: '2026-02-01T00:00:00.000Z' }), snapshot({ snapshotDate: null })];
      const allEvents = [...includedEvents, event({ investmentId: 2 }), event({ eventDate: '2026-02-01T00:00:00.001Z' })];
      const allSnapshots = [...includedSnapshots, snapshot({ investmentId: 2 }), snapshot({ snapshotDate: '2026-02-01T00:00:00.001Z' })];
      eventsService.findAll.mockResolvedValue(allEvents);
      snapshotsService.findAll.mockResolvedValue(allSnapshots);

      await expect(service.loadFacts(7, holdings)).resolves.toEqual({ investments: holdings, events: includedEvents, snapshots: includedSnapshots });
      expect(eventsService.findAll).toHaveBeenCalledExactlyOnceWith(7);
      expect(snapshotsService.findAll).toHaveBeenCalledExactlyOnceWith(7);
      expect(allEvents).toHaveLength(5);
      expect(allSnapshots).toHaveLength(4);
    });

    it('returns empty facts when none of the loaded records belong to the requested investments', async () => {
      const { service, eventsService, snapshotsService } = setup();
      eventsService.findAll.mockResolvedValue([event()]);
      snapshotsService.findAll.mockResolvedValue([snapshot()]);

      await expect(service.loadFacts(7, [])).resolves.toEqual({ investments: [], events: [], snapshots: [] });
    });

    it.each(['events', 'snapshots'] as const)('propagates %s loading failures without returning partial facts', async (dependency) => {
      const { service, eventsService, snapshotsService } = setup();
      const error = new Error('Facts unavailable');
      (dependency === 'events' ? eventsService : snapshotsService).findAll.mockRejectedValue(error);

      await expect(service.loadFacts(7, [investment()])).rejects.toBe(error);
    });
  });

  describe('resolveInvestmentValueAtDate', () => {
    const pointDate = new Date('2026-01-31T23:59:59.999Z');

    it('selects the latest eligible snapshot over events and stored valuations without reordering inputs', () => {
      const snapshots = [
        snapshot({ id: 1, marketValue: 110, snapshotDate: '2026-01-10T00:00:00.000Z' }),
        snapshot({ id: 2, marketValue: 999, snapshotDate: '2026-02-01T00:00:00.000Z' }),
        snapshot({ id: 3, marketValue: 130 }),
        snapshot({ id: 4, marketValue: 999, snapshotDate: null }),
        snapshot({ id: 5, marketValue: 120, snapshotDate: '2026-01-20T00:00:00.000Z' }),
      ];

      expect(createService().resolveInvestmentValueAtDate(
        investment({ lastValuationAt: new Date('2026-01-20T00:00:00.000Z'), currentValue: 500 }), snapshots, pointDate, [event({ amount: 300 })],
      )).toEqual({ value: 130, source: 'snapshot' });
      expect(snapshots.map((entry) => entry.id)).toEqual([1, 2, 3, 4, 5]);
    });

    it.each([null, undefined, 0])('preserves a zero snapshot value when the market value is %s', (marketValue) => {
      expect(createService().resolveInvestmentValueAtDate(investment(), [snapshot({ marketValue })], pointDate, [event()]))
        .toEqual({ value: 0, source: 'snapshot' });
    });

    it('derives historical value only from confirmed dated events at or before the cutoff', () => {
      expect(createService().resolveInvestmentValueAtDate(investment({ currentValue: 999 }), [], pointDate, [
        event({ amount: 100 }),
        event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 15, eventDate: pointDate }),
        event({ amount: 999, eventDate: '2026-02-01T00:00:00.000Z' }),
        event({ amount: 999, eventDate: null }),
        event({ amount: 999, status: 'PENDING' }),
      ])).toEqual({ value: 115, source: 'manual' });
    });

    it('does not estimate insurance savings from premium payments', () => {
      expect(createService().resolveInvestmentValueAtDate(investment({ accountingTreatment: 'INSURANCE_SAVINGS' }), [], pointDate, [
        event({ eventType: InvestmentEventType.PREMIUM, amount: 500 }),
      ])).toEqual({ value: 0, source: 'manual' });
    });

    it.each([0, 125])('uses an available stored valuation of %s at the cutoff when no event valuation exists', (currentValue) => {
      expect(createService().resolveInvestmentValueAtDate(investment({ lastValuationAt: pointDate, currentValue }), undefined, pointDate))
        .toEqual({ value: currentValue, source: 'estimated' });
    });

    it.each([
      { lastValuationAt: null, currentValue: 999 },
      { lastValuationAt: new Date('2026-02-01T00:00:00.000Z'), currentValue: 999 },
      { lastValuationAt: pointDate, currentValue: undefined },
    ])('falls back to invested principal when the stored valuation is unavailable: %j', (overrides) => {
      expect(createService().resolveInvestmentValueAtDate(investment({ ...overrides, startDate: pointDate }), [], pointDate))
        .toEqual({ value: 100, source: 'invested' });
    });

    it.each([
      { startDate: null },
      { startDate: new Date('2026-02-01T00:00:00.000Z') },
      { totalInvested: undefined },
    ])('returns zero without eligible invested principal: %j', (overrides) => {
      expect(createService().resolveInvestmentValueAtDate(investment(overrides), [], pointDate))
        .toEqual({ value: 0, source: 'invested' });
    });
  });

  describe('deriveEventValuation', () => {
    it('derives invested principal and current value from confirmed activity', () => {
      const valuation = createService().deriveEventValuation([
        event({ amount: 1000 }),
        event({ eventType: InvestmentEventType.OPENING_BALANCE, amount: 200 }),
        event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 250 }),
        event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 30 }),
        event({
          eventType: InvestmentEventType.OPENING_INCOME_CREDIT,
          eventDate: new Date('2026-02-01T00:00:00.000Z'),
          amount: 10,
        }),
        event({ status: 'PENDING', amount: 5000 }),
      ]);

      expect(valuation).toMatchObject({
        totalInvested: 950,
        currentValue: 990,
        currentValueSource: 'manual',
      });
      expect(valuation?.lastValuationAt).toEqual(new Date('2026-02-01T00:00:00.000Z'));
    });

    it('treats insurance-savings premiums as invested principal without estimating a value', () => {
      const valuation = createService().deriveEventValuation(
        [
          event({ eventType: InvestmentEventType.PREMIUM, amount: 500 }),
          event({ eventType: InvestmentEventType.CONTRIBUTION, amount: 100 }),
          event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 50 }),
          event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 25 }),
        ],
        'INSURANCE_SAVINGS',
      );

      expect(valuation).toMatchObject({
        totalInvested: 600,
        currentValue: 0,
        currentValueSource: 'manual',
      });
    });

    it('returns no valuation when there are no confirmed events or the treatment is protection expense', () => {
      expect(createService().deriveEventValuation([event({ status: 'PENDING' })])).toBeNull();
      expect(
        createService().deriveEventValuation([event()], 'PROTECTION_EXPENSE'),
      ).toBeNull();
    });

    it('returns no valuation for omitted events or missing confirmation statuses', () => {
      expect(createService().deriveEventValuation()).toBeNull();
      expect(createService().deriveEventValuation([event({ status: null }), event({ status: undefined })])).toBeNull();
    });

    it('accepts case-insensitive confirmation and preserves exact fractional cash-flow relationships', () => {
      expect(createService().deriveEventValuation([
        event({ status: 'confirmed', amount: 100.25 }),
        event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 20.5 }),
        event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: 0.75 }),
        event({ eventType: InvestmentEventType.PREMIUM, amount: 999 }),
      ])).toMatchObject({ totalInvested: 79.75, currentValue: 80.5 });
    });

    it('preserves negative net principal and current value when withdrawals exceed contributions', () => {
      expect(createService().deriveEventValuation([
        event({ amount: 20 }), event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: 50 }),
      ])).toMatchObject({ totalInvested: -30, currentValue: -30 });
    });

    it.each(['INVESTMENT', 'INSURANCE_SAVINGS'] as const)('handles undated activity and missing amounts for %s', (treatment) => {
      expect(createService().deriveEventValuation([
        event({ amount: null, eventDate: null }),
        event({ eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, amount: undefined, eventDate: undefined }),
        event({ eventType: InvestmentEventType.INCOME_CREDIT, amount: null, eventDate: null }),
      ], treatment)).toEqual({ totalInvested: 0, currentValue: 0, currentValueSource: 'manual', lastValuationAt: null });
    });

    it.each(['INVESTMENT', 'INSURANCE_SAVINGS'] as const)('finds the latest confirmed date without mutating input order for %s', (treatment) => {
      const events = [
        event({ id: 1, eventDate: '2026-01-01T00:00:00.000Z' }),
        event({ id: 2, eventDate: '2026-03-01T00:00:00.000Z' }),
        event({ id: 3, eventDate: null }),
        event({ id: 4, eventDate: '2026-02-01T00:00:00.000Z' }),
        event({ id: 5, status: 'PENDING', eventDate: '2026-04-01T00:00:00.000Z' }),
      ];

      expect(createService().deriveEventValuation(events, treatment)?.lastValuationAt).toBe('2026-03-01T00:00:00.000Z');
      expect(events.map((entry) => entry.id)).toEqual([1, 2, 3, 4, 5]);
    });
  });
});