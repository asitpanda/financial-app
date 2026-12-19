import { BadRequestException } from '@nestjs/common';
import { InvestmentEventType } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssetTaxonomyRepository } from '../investment-asset-taxonomy/repositories/asset-taxonomy.repository';
import { PrismaService } from '../database/prisma.service';
import { InvestmentContributionPlansService } from '../investment-contribution-plans/investment-contribution-plans.service';
import { InvestmentEventsService } from '../investment-events/investment-events.service';
import { ValuationSnapshotsService } from '../valuation-snapshots/valuation-snapshots.service';
import { AnalyticsEngineService } from './analytics/analytics-engine.service';
import { InvestmentRepository } from './repositories/investment.repository';
import type { InvestmentBenefitsService } from '../investment-benefits/investment-benefits.service';
import { InvestmentsService } from './investments.service';
import { InvestmentCalculationEngine } from './calculation/investment-calculation.engine';

function createService() {
  const repository = {
    create: vi.fn(),
    findAll: vi.fn(),
    findAllForPortfolio: vi.fn(),
    findPage: vi.fn(),
    findOne: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const assetTaxonomyRepository = { findOne: vi.fn() };
  const contributionPlansService = {
    confirmRecurringPlan: vi.fn(),
    findAllByInvestmentIds: vi.fn().mockResolvedValue([]),
    findScheduledOccurrencesByInvestmentIds: vi.fn().mockResolvedValue([]),
    findAllByUser: vi.fn().mockResolvedValue([]),
    findAllByInvestment: vi.fn().mockResolvedValue([]),
    update: vi.fn(),
  };
  const investmentEventsService = {
    create: vi.fn(),
    findAllByInvestment: vi.fn().mockResolvedValue([]),
  };
  const valuationSnapshotsService = { findAllByInvestment: vi.fn().mockResolvedValue([]) };
  const investmentBenefitsService = { findAll: vi.fn().mockResolvedValue([]), findAllByInvestment: vi.fn().mockResolvedValue([]) };
  const analyticsEngine = {
    loadFacts: vi.fn().mockResolvedValue({ events: [], snapshots: [] }),
    calculate: vi.fn().mockResolvedValue([]),
    calculateWealthGrowth: vi.fn().mockReturnValue([]),
    calculateRecordedWealthHistory: vi.fn().mockReturnValue([]),
  };
  const investment = {
    findUnique: vi.fn().mockResolvedValue({ currentValue: 125 }),
    update: vi.fn(),
  };
  const transaction = {
    investment,
    investmentContributionPlan: { findFirst: vi.fn() },
    valuationSnapshot: { create: vi.fn() },
    investmentBenefit: { create: vi.fn() },
    financialAccount: { findFirst: vi.fn() },
  };
  const prisma = {
    appMetaConfigRef: {
      findFirst: vi.fn().mockResolvedValue({ id: 5, code: 'EQUITY', label: 'Equity' }),
      findMany: vi.fn().mockResolvedValue([{ id: 6, parentId: 5, code: 'STOCK', label: 'Stock' }]),
    },
    financialAccount: { findFirst: vi.fn().mockResolvedValue({ id: 9, currency: 'USD' }) },
    $transaction: vi.fn(async (callback: (value: unknown) => Promise<unknown>) => callback(transaction)),
  };

  return {
    service: new InvestmentsService(
      repository as unknown as InvestmentRepository,
      assetTaxonomyRepository as unknown as AssetTaxonomyRepository,
      contributionPlansService as unknown as InvestmentContributionPlansService,
      investmentEventsService as unknown as InvestmentEventsService,
      valuationSnapshotsService as unknown as ValuationSnapshotsService,
      prisma as unknown as PrismaService,
      analyticsEngine as unknown as AnalyticsEngineService,
      investmentBenefitsService as unknown as InvestmentBenefitsService,
      new InvestmentCalculationEngine(),
    ),
    repository,
    assetTaxonomyRepository,
    contributionPlansService,
    investmentEventsService,
    valuationSnapshotsService,
    investmentBenefitsService,
    analyticsEngine,
    prisma,
    transaction,
  };
}

function createInput(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Index fund',
    assetType: 'EQUITY',
    assetCategory: 'STOCK',
    accountId: 9,
    institutionName: 'Broker',
    status: 'active',
    currency: 'USD',
    startDate: '2026-01-01T00:00:00.000Z',
    totalInvested: 100,
    currentValue: 125,
    contributionMode: 'ONE_TIME',
    ...overrides,
  };
}

describe('InvestmentsService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  let service: InvestmentsService;
  let repository: ReturnType<typeof createService>['repository'];
  let assetTaxonomyRepository: ReturnType<typeof createService>['assetTaxonomyRepository'];
  let contributionPlansService: ReturnType<typeof createService>['contributionPlansService'];
  let investmentEventsService: ReturnType<typeof createService>['investmentEventsService'];
  let valuationSnapshotsService: ReturnType<typeof createService>['valuationSnapshotsService'];
  let analyticsEngine: ReturnType<typeof createService>['analyticsEngine'];
  let prisma: ReturnType<typeof createService>['prisma'];
  let transaction: ReturnType<typeof createService>['transaction'];

  beforeEach(() => {
    ({
      service,
      repository,
      assetTaxonomyRepository,
      contributionPlansService,
      investmentEventsService,
      valuationSnapshotsService,
      analyticsEngine,
      prisma,
      transaction,
    } = createService());
  });

  describe('create', () => {
    it('seeds opening activity and a valuation snapshot for a one-time investment', async () => {
      const input = createInput({ lastValuationAt: '2026-02-01T00:00:00.000Z' });
      const created = { id: 12, accountingTreatment: 'INVESTMENT' };
      repository.create.mockResolvedValue(created);
      transaction.investment.findUnique.mockResolvedValue({ currentValue: 125 });

      await expect(service.create(input as never, 42)).resolves.toMatchObject({
        id: 12,
        accountingTreatment: 'INVESTMENT',
        currentValue: 125,
      });

      expect(assetTaxonomyRepository.findOne).not.toHaveBeenCalled();
      expect(repository.create).toHaveBeenCalledWith(input, 42, transaction);
      expect(investmentEventsService.create).toHaveBeenCalledWith(
        {
          investmentId: '12',
          eventType: InvestmentEventType.OPENING_BALANCE,
          status: 'CONFIRMED',
          eventSource: 'MANUAL',
          eventDate: input.startDate,
          amount: 100,
          netAmount: 100,
        },
        undefined,
        transaction,
      );
      expect(transaction.valuationSnapshot.create).toHaveBeenCalledWith({
        data: {
          userId: 42,
          investmentId: 12,
          snapshotDate: new Date('2026-02-01T00:00:00.000Z'),
          marketValue: 125,
          source: 'manual',
        },
      });
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'Serializable',
      });
    });

    it('rejects an investment when its linked account is not owned by the user', async () => {
      prisma.financialAccount.findFirst.mockResolvedValue(null);

      await expect(service.create(createInput() as never, 42)).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('rejects an investment when its taxonomy bucket is not owned by the user', async () => {
      assetTaxonomyRepository.findOne.mockResolvedValue(null);
      const input = createInput({ assetTaxonomyId: 27 });

      await expect(service.create(input as never, 42)).rejects.toBeInstanceOf(BadRequestException);

      expect(assetTaxonomyRepository.findOne).toHaveBeenCalledWith(27, 42);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(repository.create).not.toHaveBeenCalled();
    });

    it.each([
      { accountId: 0 },
      { name: '   ' },
      { assetType: '' },
      { assetCategory: '' },
      { institutionName: '' },
      { startDate: 'not-a-date' },
      { maturityDate: '2025-12-31T00:00:00.000Z' },
      { totalInvested: -1 },
      { currentValue: -1 },
      { insuranceCover: -1 },
    ])('rejects creation when a business invariant is violated: %o', async (overrides) => {
      await expect(service.create(createInput(overrides) as never, 42)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a linked account whose currency differs from the investment', async () => {
      prisma.financialAccount.findFirst.mockResolvedValue({ id: 9, currency: 'EUR' });

      await expect(service.create(createInput() as never, 42)).rejects.toThrow(
        'Investment and linked account must use the same currency',
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects unsupported asset types and categories that do not belong to the type', async () => {
      prisma.appMetaConfigRef.findFirst.mockResolvedValueOnce(null);

      await expect(service.create(createInput() as never, 42)).rejects.toThrow(
        'Unsupported investment type',
      );

      prisma.appMetaConfigRef.findFirst.mockResolvedValue({ id: 5, code: 'EQUITY', label: 'Equity' });
      await expect(
        service.create(createInput({ assetCategory: 'BOND' }) as never, 42),
      ).rejects.toThrow('Investment category is not valid for the selected type');

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('delegates recurring-plan setup without seeding one-time opening activity', async () => {
      const recurringPlan = { amount: 100, cadenceUnit: 'month' };
      const input = createInput({ contributionMode: 'RECURRING', recurringPlan });
      repository.create.mockResolvedValue({ id: 13, accountingTreatment: 'INVESTMENT' });

      await service.create(input as never, 42);

      expect(investmentEventsService.create).not.toHaveBeenCalled();
      expect(transaction.valuationSnapshot.create).not.toHaveBeenCalled();
      expect(contributionPlansService.confirmRecurringPlan).toHaveBeenCalledWith(
        '13',
        recurringPlan,
        42,
        transaction,
      );
    });

    it('saves an expected benefit after verifying its destination account', async () => {
      const benefit = {
        benefitType: 'COUPON',
        amount: 25,
        benefitDate: '2026-12-01T00:00:00.000Z',
        destinationAccountId: 11,
        notes: 'Quarterly coupon',
      };
      const input = createInput({ totalInvested: 0, currentValue: undefined, expectedBenefits: [benefit] });
      repository.create.mockResolvedValue({ id: 14, accountingTreatment: 'INVESTMENT' });
      transaction.financialAccount.findFirst.mockResolvedValue({ id: 11, currency: 'USD' });

      await service.create(input as never, 42);

      expect(transaction.financialAccount.findFirst).toHaveBeenCalledWith({
        where: { id: 11, userId: 42, currency: 'USD' },
      });
      expect(transaction.investmentBenefit.create).toHaveBeenCalledWith({
        data: {
          investmentId: 14,
          benefitType: 'COUPON',
          amount: 25,
          benefitDate: new Date('2026-12-01T00:00:00.000Z'),
          destinationAccountId: 11,
          notes: 'Quarterly coupon',
        },
      });
      expect(investmentEventsService.create).not.toHaveBeenCalled();
    });

    it('records insurance premiums and skips valuation snapshots for protection expenses', async () => {
      repository.create.mockResolvedValue({ id: 15, accountingTreatment: 'PROTECTION_EXPENSE' });

      await service.create(createInput({ totalInvested: 100, currentValue: 75 }) as never, 42);

      expect(investmentEventsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          investmentId: '15',
          eventType: InvestmentEventType.PREMIUM,
          amount: 100,
        }),
        undefined,
        transaction,
      );
      expect(transaction.valuationSnapshot.create).not.toHaveBeenCalled();
    });
  });

  describe('getMetadata', () => {
    it('returns active asset types with their categories', async () => {
      prisma.appMetaConfigRef.findMany
        .mockResolvedValueOnce([{ id: 5, code: 'EQUITY', label: 'Equity' }])
        .mockResolvedValueOnce([{ id: 6, parentId: 5, code: 'STOCK', label: 'Stock' }]);

      await expect(service.getMetadata()).resolves.toEqual({
        asset_configs: [{
          id: 5,
          code: 'EQUITY',
          label: 'Equity',
          accountingTreatment: null,
          categories: [{ id: 6, code: 'STOCK', label: 'Stock', accountingTreatment: null }],
        }],
      });

      expect(prisma.appMetaConfigRef.findMany).toHaveBeenCalledTimes(2);
    });
  });

  describe('findPage', () => {
    it('includes retained income through the engine without loading off-page or dashboard facts', async () => {
      repository.findPage.mockResolvedValue({ items: [{ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' }], total: 26 });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { eventType: InvestmentEventType.OPENING_INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 5 },
      ]);
      const result = await service.findPage(42, { page: 2, limit: 25 });
      expect(result).toMatchObject({
        data: [{ id: 12, currentValue: 125, totalContributed: 100, gainLossAmount: 25, gainLossPercentage: 25 }],
        pagination: { page: 2, limit: 25, total: 26 },
      });
      expect(investmentEventsService.findAllByInvestment).toHaveBeenCalledTimes(1);
      expect(investmentEventsService.findAllByInvestment).toHaveBeenCalledWith('12');
      expect(analyticsEngine.loadFacts).not.toHaveBeenCalled();
    });

    it('surfaces incomplete page valuation evidence rather than returning a zero-valued row', async () => {
      repository.findPage.mockResolvedValue({ items: [{ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' }], total: 1 });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: null },
      ]);
      await expect(service.findPage(42, { page: 1, limit: 25 })).rejects.toThrow('INCOMPLETE_EVENT_AMOUNTS');
    });

    it('includes investment-scoped benefits in grid rows without dashboard data', async () => {
      const dependencies = createService();
      dependencies.repository.findPage.mockResolvedValue({ items: [{ ...createInput(), id: 12 }], total: 1 });
      const benefits = [{ id: 7, investmentId: 12, amount: 0, status: 'EXPECTED', benefitType: 'MATURITY', benefitDate: new Date('2026-01-01') }];
      dependencies.investmentBenefitsService.findAllByInvestment.mockResolvedValue(benefits);

      const result = await dependencies.service.findPage(42, { page: 1, limit: 25 });

      expect(result.data).toMatchObject([{ id: 12, benefits }]);
      expect(dependencies.investmentBenefitsService.findAllByInvestment).toHaveBeenCalledWith('12', 42);
      expect(dependencies.investmentBenefitsService.findAll).not.toHaveBeenCalled();
    });

    it('returns an empty page with pagination metadata', async () => {
      const query = { page: 2, limit: 10 };
      repository.findPage.mockResolvedValue({ items: [], total: 0 });

      await expect(service.findPage(42, query as never)).resolves.toEqual({
        data: [],
        pagination: { page: 2, limit: 10, total: 0, totalPages: 0, hasNextPage: false },
      });

      expect(repository.findPage).toHaveBeenCalledWith(42, query);
      expect(contributionPlansService.findAllByInvestmentIds).toHaveBeenCalledWith([]);
      expect(valuationSnapshotsService.findAllByInvestment).not.toHaveBeenCalled();
    });

    it('returns mapped investments with page metadata', async () => {
      const query = { page: 1, limit: 10 };
      repository.findPage.mockResolvedValue({ items: [{ ...createInput(), id: 12 }], total: 1 });
      contributionPlansService.findAllByInvestmentIds.mockResolvedValue([
        { id: 32, investmentId: 12, status: 'paused', amount: 20, cadenceUnit: 'month', cadenceInterval: 1 },
        { id: 31, investmentId: 12, status: 'active', amount: 40, cadenceUnit: 'month', cadenceInterval: 1 },
      ]);
      valuationSnapshotsService.findAllByInvestment.mockResolvedValue([
        { id: 1, investmentId: 12, snapshotDate: '2026-01-01', marketValue: 125 },
      ]);

      await expect(service.findPage(42, query as never)).resolves.toMatchObject({
        data: [{ id: 12, gainLossAmount: 25, activeContributionPlan: { id: 31, amount: 40, status: 'active' } }],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1, hasNextPage: false },
      });

      expect(contributionPlansService.findAllByInvestmentIds).toHaveBeenCalledWith([12]);
      expect(valuationSnapshotsService.findAllByInvestment).toHaveBeenCalledWith('12');
      expect(analyticsEngine.loadFacts).not.toHaveBeenCalled();
    });

    it.each([
      { treatment: 'INVESTMENT', snapshots: [], value: 80, source: 'estimated', profitLoss: 0 },
      { treatment: 'INSURANCE_SAVINGS', snapshots: [], value: 80, source: 'estimated', profitLoss: 0 },
      { treatment: 'INSURANCE_SAVINGS', snapshots: [{ id: 1, snapshotDate: '2026-01-02', marketValue: 0 }], value: 0, source: 'snapshot', profitLoss: -80 },
      { treatment: 'PROTECTION_EXPENSE', snapshots: [], value: 0, source: 'estimated', profitLoss: null },
    ])('resolves $treatment page values from recorded funding and snapshots ($source, $value)', async ({ treatment, snapshots, value, source, profitLoss }) => {
      repository.findPage.mockResolvedValue({
        items: [{ ...createInput({ currentValue: 999, totalInvested: 80 }), id: 12, accountingTreatment: treatment }],
        total: 26,
      });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { investmentId: 12, eventType: treatment === 'INVESTMENT' ? InvestmentEventType.CONTRIBUTION : InvestmentEventType.PREMIUM, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { investmentId: 12, eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
        { investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'PENDING', eventDate: '2026-01-01', amount: 500 },
        { investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2099-01-01', amount: 500 },
      ]);
      valuationSnapshotsService.findAllByInvestment.mockResolvedValue(snapshots);

      const result = await service.findPage(42, { page: 2, limit: 25 });

      expect(result.data).toMatchObject([{
        id: 12, currentValue: value, currentValueSource: source, gainLossAmount: profitLoss,
        ...(treatment === 'PROTECTION_EXPENSE' ? { premiumsPaid: 100 } : { totalContributed: 100, totalReceived: 20 }),
      }]);
      expect(result.pagination).toMatchObject({ page: 2, limit: 25, total: 26, totalPages: 2, hasNextPage: false });
      expect(repository.findPage).toHaveBeenCalledWith(42, { page: 2, limit: 25 });
    });

    it.each([true, false])('keeps closed page values at zero with settlement verification %s', async (verified) => {
      repository.findPage.mockResolvedValue({
        items: [{ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT', status: 'closed', closedAt: new Date('2026-02-01'), closingBenefitId: verified ? 7 : null }],
        total: 1,
      });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { investmentId: 12, linkedBenefitId: 7, eventType: InvestmentEventType.BENEFIT_RECEIPT, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 120 },
      ]);

      const result = await service.findPage(42, { page: 1, limit: 25 });

      expect(result.data).toMatchObject([{
        currentValue: 0, totalContributed: 100, totalReceived: 120,
        gainLossAmount: verified ? 20 : null, gainLossPercentage: verified ? 20 : null,
      }]);
    });

    it('propagates snapshot failures instead of returning legacy page values', async () => {
      repository.findPage.mockResolvedValue({ items: [{ ...createInput(), id: 12 }], total: 1 });
      const error = new Error('Snapshots unavailable');
      valuationSnapshotsService.findAllByInvestment.mockRejectedValue(error);

      await expect(service.findPage(42, { page: 1, limit: 25 })).rejects.toBe(error);
    });
  });

  describe('getDashboardAnalytics', () => {
    it('withholds grouped performance when one valued holding lacks capital evidence', async () => {
      vi.useFakeTimers();
      const asOf = new Date('2026-02-28T23:59:59.999Z');
      vi.setSystemTime(asOf);
      const dependencies = createService();
      const holdings = [12, 13].map((id) => ({
        ...createInput(), id, assetType: 'RETIREMENT', accountingTreatment: 'INVESTMENT',
        createdAt: new Date('2026-01-01'),
      }));
      const events = [
        { investmentId: 13, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { investmentId: 13, eventType: InvestmentEventType.BENEFIT_RECEIPT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
      ];
      const snapshots = [
        { id: 1, investmentId: 12, snapshotDate: '2026-01-01', marketValue: 150 },
        { id: 2, investmentId: 13, snapshotDate: '2026-01-01', marketValue: 120 },
      ];
      dependencies.repository.findAll.mockResolvedValue(holdings);
      dependencies.analyticsEngine.loadFacts.mockResolvedValue({ investments: holdings, events, snapshots });

      const result = await dependencies.service.getDashboardAnalytics(42);

      const performance = { invested: 200, currentValue: 270, returnAmount: null, returnPercentage: null };
      expect(result).toMatchObject({
        widgets: { assetTypePerformance: {
          rows: [expect.objectContaining(performance)],
          categoryRows: [expect.objectContaining(performance)],
        } },
      });
      const reporting = await dependencies.service.loadReportingFacts(42, asOf);
      expect(reporting.allInvestments).toMatchObject([{ gainLossAmount: null }, { gainLossAmount: 40 }]);
      const position = await dependencies.service.calculateDashboardPosition(reporting, asOf);
      expect(position).toMatchObject({ retirementBucket: performance, maturity: { totalReturn: null, returnPercentage: null } });
    });

    it('preserves zero category P/L while leaving a zero-capital percentage unavailable', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-02-28T23:59:59.999Z'));
      const dependencies = createService();
      const holding = { ...createInput({ totalInvested: 0 }), id: 12, accountingTreatment: 'INVESTMENT', createdAt: new Date('2026-01-01') };
      dependencies.repository.findAll.mockResolvedValue([holding]);
      dependencies.analyticsEngine.loadFacts.mockResolvedValue({
        investments: [holding], snapshots: [],
        events: [{ investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 0 }],
      });

      await expect(dependencies.service.getDashboardAnalytics(42)).resolves.toMatchObject({
        widgets: { assetTypePerformance: {
          rows: [expect.objectContaining({ currentValue: 0, returnAmount: 0, returnPercentage: null })],
          categoryRows: [expect.objectContaining({ currentValue: 0, returnAmount: 0, returnPercentage: null })],
        } },
      });
    });

    it.each([
      { snapshotValue: null, value: 127, profitLoss: 25 },
      { snapshotValue: 150, value: 157, profitLoss: 55 },
      { snapshotValue: 0, value: 7, profitLoss: -95 },
    ])('reconciles KPI, category, growth and onboarding values using engine evidence ($snapshotValue)', async ({ snapshotValue, value, profitLoss }) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-02-28T23:59:59.999Z'));
      const dependencies = createService();
      const holding = {
        ...createInput(), id: 12, accountingTreatment: 'INVESTMENT',
        createdAt: new Date('2026-01-01'), totalInvested: 102,
      };
      const events = [
        { investmentId: 12, eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { investmentId: 12, eventType: InvestmentEventType.OPENING_INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
        { investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 10 },
        { investmentId: 12, eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-02-02', amount: 5 },
        { investmentId: 12, eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, status: 'CONFIRMED', eventDate: '2026-02-03', amount: 8 },
      ];
      const snapshots = snapshotValue == null ? [] : [
        { id: 1, investmentId: 12, snapshotDate: '2026-01-01', marketValue: snapshotValue },
      ];
      dependencies.repository.findAll.mockResolvedValue([holding]);
      dependencies.analyticsEngine.loadFacts.mockResolvedValue({ investments: [holding], events, snapshots });
      const analytics = new AnalyticsEngineService({} as never, {} as never);
      dependencies.analyticsEngine.calculate.mockImplementation(analytics.calculate.bind(analytics));
      dependencies.analyticsEngine.calculateWealthGrowth.mockImplementation(analytics.calculateWealthGrowth.bind(analytics));

      const result = await dependencies.service.getDashboardAnalytics(42);

      expect(result).toMatchObject({
        responseContext: { calculationVersion: '2' },
        lifetimePerformance: { totalContributed: 110, totalReceived: 8, currentValue: value, profitLoss },
        widgets: {
          assetTypePerformance: {
            rows: [expect.objectContaining({ currentValue: value, sparkline: [snapshotValue ?? 120, value] })],
            categoryRows: [expect.objectContaining({
              key: 'STOCK', assetType: 'EQUITY', currentValue: value,
              sparkline: [snapshotValue ?? 120, value],
            })],
          },
          wealthGrowthBreakdown: [expect.objectContaining({ currentWealth: value, contributions: 10, receipts: 8, periodProfitLoss: 5 })],
          portfolioGrowth: { byKey: expect.objectContaining({
            '2026-02': expect.objectContaining({ state: expect.objectContaining({ portfolioValue: value, returnAmount: profitLoss }) }),
          }) },
        },
      });
      if (snapshotValue == null) {
        dependencies.repository.findPage.mockResolvedValue({ items: [holding], total: 1 });
        dependencies.investmentEventsService.findAllByInvestment.mockResolvedValue(events);
        const page = await dependencies.service.findPage(42, { page: 1, limit: 25 });
        expect(page.data).toMatchObject([{ currentValue: value, gainLossAmount: profitLoss }]);
        const reporting = await dependencies.service.loadReportingFacts(42);
        expect(reporting.allInvestments).toMatchObject([{ currentValue: value, gainLossAmount: profitLoss }]);
      }
    });

    it('surfaces incomplete valuation evidence instead of returning a zero-valued holding', async () => {
      const dependencies = createService();
      const holding = { ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' };
      dependencies.repository.findAll.mockResolvedValue([holding]);
      dependencies.analyticsEngine.loadFacts.mockResolvedValue({
        investments: [holding], snapshots: [], events: [{
          investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION,
          status: 'CONFIRMED', eventDate: '2026-01-01', amount: null,
        }],
      });
      await expect(dependencies.service.getDashboardAnalytics(42)).rejects.toThrow('INCOMPLETE_EVENT_AMOUNTS');
    });

    it('rejects a different currency in closed lifetime holdings rather than combining it with current wealth', async () => {
      const dependencies = createService();
      dependencies.repository.findAll.mockResolvedValue([
        { ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' },
        { ...createInput({ status: 'closed', currency: 'INR' }), id: 13, accountingTreatment: 'INVESTMENT' },
      ]);

      await expect(dependencies.service.getDashboardAnalytics(42)).rejects.toThrow(
        'Portfolio analytics cannot aggregate different currencies without an exchange-rate policy.',
      );
      expect(dependencies.analyticsEngine.calculate).not.toHaveBeenCalled();
    });

    it('keeps category drill-down totals aligned with their asset type and the lifetime summary', async () => {
      const dependencies = createService();
      dependencies.repository.findAll.mockResolvedValue([
        { ...createInput({ totalInvested: 100 }), id: 12, accountingTreatment: 'INVESTMENT' },
        { ...createInput({ assetType: 'DEBT', totalInvested: 200 }), id: 13, accountingTreatment: 'INVESTMENT' },
      ]);

      const result = await dependencies.service.getDashboardAnalytics(42);

      expect(result).toMatchObject({
        lifetimePerformance: { totalContributed: 300, currentValue: 300, profitLoss: null },
        widgets: {
          assetTypePerformance: {
            rows: expect.arrayContaining([
              expect.objectContaining({ key: 'EQUITY', invested: 100, currentValue: 100, investmentIds: [12] }),
              expect.objectContaining({ key: 'DEBT', invested: 200, currentValue: 200, investmentIds: [13] }),
            ]),
            categoryRows: expect.arrayContaining([
              expect.objectContaining({ key: 'STOCK', assetType: 'EQUITY', invested: 100, currentValue: 100, investmentIds: [12] }),
              expect.objectContaining({ key: 'STOCK', assetType: 'DEBT', invested: 200, currentValue: 200, investmentIds: [13] }),
            ]),
          },
        },
      });
    });

    it('scopes holdings and benefits to the matching performance, insurance and outlook widgets', async () => {
      const dependencies = createService();
      const rows = [
        { ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' },
        { ...createInput({ assetType: 'INSURANCE', assetCategory: 'SAVINGS' }), id: 13, accountingTreatment: 'INSURANCE_SAVINGS' },
        { ...createInput({ assetType: 'INSURANCE', assetCategory: 'PROTECTION' }), id: 14, accountingTreatment: 'PROTECTION_EXPENSE' },
        { ...createInput({ status: 'closed' }), id: 15, accountingTreatment: 'INVESTMENT' },
      ];
      dependencies.repository.findAll.mockResolvedValue(rows);
      const benefit = { id: 7, investmentId: 13, amount: 0, status: 'EXPECTED', benefitType: 'MATURITY', benefitDate: new Date('2026-01-01') };
      dependencies.investmentBenefitsService.findAll.mockResolvedValue([benefit, { ...benefit, id: 8, investmentId: 15 }]);

      const result = await dependencies.service.getDashboardAnalytics(42);

      expect(result).toMatchObject({
        widgets: {
          assetTypePerformance: { holdings: [{ id: 12 }, { id: 13 }] },
          insurancePosition: { policies: [{ id: 13, benefits: [benefit] }, { id: 14, benefits: [] }] },
          maturityBenefitOutlook: { investments: [{ id: 12, benefits: [] }, { id: 13, benefits: [benefit] }, { id: 14, benefits: [] }] },
          contributionSchedule: { investments: [] },
        },
      });
      expect(dependencies.investmentBenefitsService.findAll).toHaveBeenCalledWith(42);
      expect(dependencies.analyticsEngine.loadFacts).toHaveBeenCalledTimes(1);
      expect(dependencies.investmentEventsService.findAllByInvestment).not.toHaveBeenCalled();
    });

    it('returns exactly the Investments widget nodes without generic or main Dashboard data', async () => {
      const dependencies = createService();
      dependencies.repository.findAll.mockResolvedValue([]);
      dependencies.repository.findAllForPortfolio.mockResolvedValue([]);
      const benefits = [{
        id: 1,
        investmentId: 12,
        benefitType: 'MATURITY',
        amount: 100,
        benefitDate: new Date('2026-01-01'),
        status: 'RECEIVED',
      }];
      dependencies.investmentBenefitsService.findAll.mockResolvedValue(benefits);

      const result = await dependencies.service.getDashboardAnalytics(42);
      expect(result).toMatchObject({
        lifetimePerformance: null,
        widgets: {
          maturityBenefitOutlook: { investments: [] },
          insurancePosition: { policies: [] },
          assetTypePerformance: { rows: [], categoryRows: [], holdings: [] },
          contributionSchedule: { investments: [] },
        },
      });
      expect(result).not.toHaveProperty('benefits');
      expect(result).toHaveProperty('widgets', expect.any(Object));
      const { widgets } = result as { widgets: Record<string, unknown> };
      expect(Object.keys(widgets).sort()).toEqual([
        'assetTypePerformance', 'capitalDeployment', 'contributionSchedule', 'insurancePosition',
        'maturityBenefitOutlook', 'portfolioGrowth', 'wealthGrowthBreakdown',
      ]);
      expect(result).not.toHaveProperty('widgets.upcomingContributions');
      expect(dependencies.investmentBenefitsService.findAll).toHaveBeenCalledWith(42);
    });

    it('rejects dashboard reads when benefit loading fails rather than returning an empty collection', async () => {
      const dependencies = createService();
      dependencies.repository.findAll.mockResolvedValue([]);
      dependencies.repository.findAllForPortfolio.mockResolvedValue([]);
      const error = new Error('Benefit data unavailable');
      dependencies.investmentBenefitsService.findAll.mockRejectedValue(error);

      await expect(dependencies.service.getDashboardAnalytics(42)).rejects.toBe(error);
    });

    it('includes funding estimates and observed zero insurance values while excluding protection', async () => {
      const rows = [
        { ...createInput({ totalInvested: 80, currentValue: 500 }), id: 12, accountingTreatment: 'INSURANCE_SAVINGS', currentValueSource: 'manual' },
        { ...createInput({ totalInvested: 80, currentValue: 90 }), id: 13, accountingTreatment: 'INSURANCE_SAVINGS', currentValueSource: 'valuation_snapshot' },
        { ...createInput({ totalInvested: 80, currentValue: 0 }), id: 14, accountingTreatment: 'INSURANCE_SAVINGS', currentValueSource: 'valuation_snapshot' },
        { ...createInput({ totalInvested: 5000, currentValue: 5000 }), id: 15, accountingTreatment: 'PROTECTION_EXPENSE', insuranceCover: 10000 },
      ];
      const events = rows.map((row) => ({ investmentId: row.id, eventType: InvestmentEventType.PREMIUM, status: 'CONFIRMED', eventDate: new Date('2026-01-01'), amount: row.totalInvested }));
      events.push({ investmentId: 12, eventType: InvestmentEventType.BENEFIT_RECEIPT, status: 'CONFIRMED', eventDate: new Date('2026-01-02'), amount: 10 });
      repository.findAll.mockResolvedValue(rows);
      repository.findAllForPortfolio.mockResolvedValue(rows);
      investmentEventsService.findAllByInvestment.mockImplementation(async (id: string) => events.filter((event) => String(event.investmentId) === id));
      analyticsEngine.loadFacts.mockResolvedValue({ events, snapshots: [
        { investmentId: 13, snapshotDate: '2026-01-31', marketValue: 90 },
        { investmentId: 14, snapshotDate: '2026-01-31', marketValue: 0 },
      ] });

      await expect(service.getDashboardAnalytics(42)).resolves.toMatchObject({
        lifetimePerformance: { totalContributed: 240, totalReceived: 10, currentValue: 160, profitLoss: -70, unresolvedInvestmentIds: [] },
        widgets: {
          maturityBenefitOutlook: { investments: expect.arrayContaining([
            expect.objectContaining({ id: 12, currentValue: 70, currentValueSource: 'estimated', totalContributed: 80, totalReceived: 10, gainLossAmount: 0, gainLossPercentage: 0 }),
            expect.objectContaining({ id: 13, gainLossAmount: 10, gainLossPercentage: 12.5 }),
            expect.objectContaining({ id: 14, gainLossAmount: -80, gainLossPercentage: -100 }),
            expect.objectContaining({ id: 15, gainLossAmount: null }),
          ]) },
        },
      });
    });

    it('rejects aggregating investments held in different currencies', async () => {
      repository.findAll.mockResolvedValue([
        { id: 12, name: 'Fund', status: 'active', currency: 'USD', currentValue: 100 },
        { id: 13, name: 'Bond', status: 'active', currency: 'EUR', currentValue: 100 },
      ]);

      await expect(service.getDashboardAnalytics(42)).rejects.toThrow(
        'Portfolio analytics cannot aggregate different currencies without an exchange-rate policy. Holdings remain available separately.',
      );

      expect(repository.findAll).toHaveBeenCalledTimes(1);
      expect(investmentEventsService.findAllByInvestment).not.toHaveBeenCalled();
    });

    it('returns currency context and lifetime performance without duplicate portfolio KPIs', async () => {
      repository.findAll.mockResolvedValue([
        { ...createInput(), id: 12, currentValueSource: 'valuation_snapshot' },
      ]);

      const result = await service.getDashboardAnalytics(42) as {
        responseContext: { currency: string };
        lifetimePerformance: { currency: string };
      };

      expect(result.responseContext.currency).toBe('USD');
      expect(result.lifetimePerformance).toMatchObject({ currency: 'USD' });
      expect(result).not.toHaveProperty('widgets.kpis.currentPortfolioValue');
      expect(analyticsEngine.loadFacts).toHaveBeenCalledWith(42, expect.any(Array));
      expect(analyticsEngine.calculate).toHaveBeenCalledTimes(2);
    });

    it('reconciles this month’s scheduled recurring payments with confirmed payments', async () => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
      }).formatToParts(new Date());
      const year = Number(parts.find((part) => part.type === 'year')?.value);
      const month = Number(parts.find((part) => part.type === 'month')?.value);
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;
      const firstDueDate = `${monthKey}-01`;
      const priorDueDate = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
      const nextDueDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
      const nextSkippedDueDate = new Date(Date.UTC(year, month, 15)).toISOString().slice(0, 10);
      const skippedDueDate = `${monthKey}-15`;
      const lastDueDate = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
      repository.findAllForPortfolio.mockResolvedValue([
        { ...createInput(), id: 12, status: 'active' },
      ]);
      contributionPlansService.findScheduledOccurrencesByInvestmentIds.mockResolvedValue([
        { planId: 7, investmentId: 12, dueDate: firstDueDate, amount: 100 },
        { planId: 7, investmentId: 12, dueDate: skippedDueDate, amount: 300 },
        { planId: 7, investmentId: 12, dueDate: lastDueDate, amount: 200 },
        { planId: 7, investmentId: 12, dueDate: priorDueDate, amount: 50 },
        { planId: 7, investmentId: 12, dueDate: nextDueDate, amount: 400 },
        { planId: 7, investmentId: 12, dueDate: nextDueDate, amount: 400 },
        { planId: 7, investmentId: 12, dueDate: nextSkippedDueDate, amount: 300 },
      ]);
      analyticsEngine.loadFacts.mockResolvedValue({
        events: [{
          id: 1,
          investmentId: 12,
          recurringPlanId: 7,
          eventType: InvestmentEventType.CONTRIBUTION,
          status: 'CONFIRMED',
          eventDate: new Date(),
          dueDate: new Date(`${firstDueDate}T00:00:00.000Z`),
          amount: 100,
        }, {
          id: 2,
          investmentId: 12,
          recurringPlanId: 7,
          eventType: InvestmentEventType.CONTRIBUTION,
          status: 'SKIPPED',
          dueDate: new Date(`${skippedDueDate}T00:00:00.000Z`),
          amount: 300,
        }, {
          id: 3,
          investmentId: 12,
          recurringPlanId: 7,
          eventType: InvestmentEventType.PREMIUM,
          status: 'CONFIRMED',
          eventDate: new Date(),
          dueDate: new Date(`${nextDueDate}T00:00:00.000Z`),
          amount: 75,
        }, {
          investmentId: 12,
          recurringPlanId: 7,
          eventType: InvestmentEventType.CONTRIBUTION,
          status: 'SKIPPED',
          dueDate: new Date(`${nextSkippedDueDate}T00:00:00.000Z`),
          amount: 300,
        }],
        snapshots: [],
      });

      const result = await service.getDashboardAnalytics(42) as {
        widgets: {
          contributionSchedule: {
            month: string;
            scheduled: number;
            paid: number;
            balance: number;
            quality: string;
            cashNeeded: number;
            pendingPayments: Array<{ investmentId: number; planId: number; dueDate: string; amount: number }>;
            nextMonthCashNeeded: number;
            nextMonthPayments: Array<{ investmentId: number; planId: number; dueDate: string; amount: number }>;
          };
        };
      };

      expect(result.widgets.contributionSchedule).toMatchObject({
        month: monthKey,
        scheduled: 300,
        paid: 100,
        balance: 200,
        quality: 'complete',
        arrears: 50,
        cashNeeded: 250,
        currentPayments: [
          { investmentId: 12, planId: 7, dueDate: priorDueDate, amount: 50, paidAmount: 0, remainingAmount: 50 },
          { investmentId: 12, planId: 7, dueDate: firstDueDate, amount: 100, paidAmount: 100, remainingAmount: 0 },
          { investmentId: 12, planId: 7, dueDate: lastDueDate, amount: 200, paidAmount: 0, remainingAmount: 200 },
        ],
        nextMonthCashNeeded: 325,
        nextMonthScheduledPayments: [
          { investmentId: 12, planId: 7, dueDate: nextDueDate, amount: 400 },
        ],
        nextMonthPayments: [
          { investmentId: 12, planId: 7, dueDate: nextDueDate, amount: 325 },
        ],
        pendingPayments: [
          { investmentId: 12, planId: 7, dueDate: priorDueDate, amount: 50 },
          { investmentId: 12, planId: 7, dueDate: lastDueDate, amount: 200 },
        ],
      });
      expect(result.widgets.contributionSchedule.pendingPayments.reduce((total, payment) => total + payment.amount, 0))
        .toBe(result.widgets.contributionSchedule.cashNeeded);
      expect(result.widgets.contributionSchedule.nextMonthPayments.reduce((total, payment) => total + payment.amount, 0))
        .toBe(result.widgets.contributionSchedule.nextMonthCashNeeded);
    });

    it('does not invalidate current schedule totals for a legacy payment without occurrence links', async () => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit',
      }).formatToParts(new Date());
      const dueDate = `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}-01`;
      repository.findAllForPortfolio.mockResolvedValue([{ ...createInput(), id: 12, status: 'active' }]);
      contributionPlansService.findScheduledOccurrencesByInvestmentIds.mockResolvedValue([
        { investmentId: 12, planId: 7, dueDate, amount: 100 },
      ]);
      analyticsEngine.loadFacts.mockResolvedValue({
        events: [{ investmentId: 12, recurringPlanId: null, dueDate: null,
          eventType: InvestmentEventType.CONTRIBUTION, eventSource: 'MANUAL',
          eventDate: new Date(), status: 'CONFIRMED', amount: 100 }],
        snapshots: [],
      });

      await expect(service.getDashboardAnalytics(42)).resolves.toMatchObject({
        widgets: { contributionSchedule: {
          scheduled: 100, paid: 0, arrears: 0, cashNeeded: 100, quality: 'complete',
          pendingPayments: [{ investmentId: 12, planId: 7, dueDate, amount: 100 }],
          currentPayments: [{ dueDate, paidAmount: 0, remainingAmount: 100 }],
        } },
      });
    });

    it('retains a fully paid next-month planned contribution independently from cash needed', async () => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
      const year = Number(parts.find((part) => part.type === 'year')?.value);
      const month = Number(parts.find((part) => part.type === 'month')?.value);
      const dueDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
      repository.findAllForPortfolio.mockResolvedValue([{ ...createInput(), id: 12, status: 'active' }]);
      contributionPlansService.findScheduledOccurrencesByInvestmentIds.mockResolvedValue([{ planId: 7, investmentId: 12, dueDate, amount: 100 }]);
      analyticsEngine.loadFacts.mockResolvedValue({ events: [{ investmentId: 12, recurringPlanId: 7, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: new Date(), dueDate: new Date(`${dueDate}T00:00:00.000Z`), amount: 100 }], snapshots: [] });
      await expect(service.getDashboardAnalytics(42)).resolves.toMatchObject({ widgets: { contributionSchedule: {
        nextMonthCashNeeded: 0, nextMonthPayments: [], nextMonthScheduledPayments: [{ investmentId: 12, planId: 7, dueDate, amount: 100 }],
      } } });
    });

    it('keeps planned funding unavailable when a scheduled occurrence lacks an investment identifier', async () => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
      const year = Number(parts.find((part) => part.type === 'year')?.value);
      const month = Number(parts.find((part) => part.type === 'month')?.value);
      const dueDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
      repository.findAllForPortfolio.mockResolvedValue([{ ...createInput(), id: 12, status: 'active' }]);
      contributionPlansService.findScheduledOccurrencesByInvestmentIds.mockResolvedValue([{ planId: 7, dueDate, amount: 100 }] as never);
      analyticsEngine.loadFacts.mockResolvedValue({ events: [], snapshots: [] });
      await expect(service.getDashboardAnalytics(42)).resolves.toMatchObject({ widgets: { contributionSchedule: { nextMonthScheduledPayments: null } } });
    });

    it('keeps settled current-month occurrences identifiable when there are no remaining scheduled dues', async () => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit',
      }).formatToParts(new Date());
      const monthKey = `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}`;
      const dueDate = `${monthKey}-01`;
      repository.findAllForPortfolio.mockResolvedValue([{ ...createInput(), id: 12, status: 'active' }]);
      contributionPlansService.findScheduledOccurrencesByInvestmentIds.mockResolvedValue([]);
      analyticsEngine.loadFacts.mockResolvedValue({
        events: [{
          investmentId: 12,
          recurringPlanId: 7,
          eventType: InvestmentEventType.CONTRIBUTION,
          status: 'CONFIRMED',
          eventDate: new Date(),
          dueDate: new Date(`${dueDate}T00:00:00.000Z`),
          amount: 250,
        }],
        snapshots: [],
      });

      await expect(service.getDashboardAnalytics(42)).resolves.toMatchObject({
        widgets: {
          contributionSchedule: {
            scheduled: 250,
            paid: 250,
            cashNeeded: 0,
            pendingPayments: [],
            currentPayments: [{ investmentId: 12, planId: 7, dueDate, amount: 250, paidAmount: 250, remainingAmount: 0 }],
          },
        },
      });
    });

    it('does not present a confirmed recurring payment with no amount as reconciled', async () => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
      }).formatToParts(new Date());
      const year = Number(parts.find((part) => part.type === 'year')?.value);
      const month = Number(parts.find((part) => part.type === 'month')?.value);
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;
      const dueDate = `${monthKey}-01`;
      repository.findAllForPortfolio.mockResolvedValue([
        { ...createInput(), id: 12, status: 'active' },
      ]);
      contributionPlansService.findScheduledOccurrencesByInvestmentIds.mockResolvedValue([
        { planId: 7, investmentId: 12, dueDate, amount: 100 },
      ]);
      analyticsEngine.loadFacts.mockResolvedValue({
        events: [{
          id: 1,
          investmentId: 12,
          recurringPlanId: 7,
          eventType: InvestmentEventType.CONTRIBUTION,
          status: 'CONFIRMED',
          eventDate: new Date(),
          dueDate: new Date(`${dueDate}T00:00:00.000Z`),
          amount: null,
        }],
        snapshots: [],
      });

      const result = await service.getDashboardAnalytics(42) as {
        widgets: {
          contributionSchedule: {
            scheduled: number;
            paid: number | null;
            balance: number | null;
            quality: string;
          };
        };
      };

      expect(result.widgets.contributionSchedule).toMatchObject({
        scheduled: 100,
        paid: null,
        balance: null,
        quality: 'incomplete',
        nextMonthCashNeeded: 0,
        pendingPayments: [],
        currentPayments: [{ investmentId: 12, planId: 7, dueDate, amount: 100, paidAmount: null, remainingAmount: null }],
      });
    });

    it('separates investment, savings, and protection totals across confirmed analytics facts', async () => {
      const today = new Date();
      const upcomingDate = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const recentValuation = new Date(today.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const fiscalYearStart = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      const fiscalLabel = `FY ${fiscalYearStart}-${String(fiscalYearStart + 1).slice(-2)}`;
      const fiscalPeriod = {
        key: fiscalLabel,
        label: fiscalLabel,
        startDate: new Date(fiscalYearStart, 3, 1),
        endDate: new Date(fiscalYearStart + 1, 2, 31),
      };
      const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const monthlyPeriod = {
        key: `${currentMonth.toLocaleString('en-US', { month: 'short' })} ${today.getFullYear()}`,
        label: `${currentMonth.toLocaleString('en-US', { month: 'short' })} ${today.getFullYear()}`,
        startDate: currentMonth,
        endDate: new Date(today.getFullYear(), today.getMonth() + 1, 0),
      };
      const investments = [
        {
          ...createInput({ startDate: '2026-04-01', totalInvested: 100, currentValue: 120 }),
          id: 12,
          accountingTreatment: 'INVESTMENT',
          currentValueSource: 'valuation_snapshot',
          lastValuationAt: recentValuation,
          maturityDate: upcomingDate,
          createdAt: '2026-04-01',
        },
        {
          ...createInput({ startDate: '2026-04-01', totalInvested: 200, currentValue: 250 }),
          id: 13,
          assetType: 'INSURANCE',
          assetCategory: 'SAVINGS',
          accountingTreatment: 'INSURANCE_SAVINGS',
          currentValueSource: 'manual',
          lastValuationAt: recentValuation,
          insuranceCover: 5000,
          maturityDate: upcomingDate,
          createdAt: '2026-05-01',
        },
        {
          ...createInput({ startDate: '2026-04-01', totalInvested: 50, currentValue: 0 }),
          id: 14,
          assetType: 'INSURANCE',
          assetCategory: 'PROTECTION',
          accountingTreatment: 'PROTECTION_EXPENSE',
          insuranceCover: 10000,
          maturityDate: upcomingDate,
          createdAt: '2026-06-01',
        },
      ];
      repository.findAllForPortfolio.mockResolvedValue(investments);
      contributionPlansService.findAllByInvestmentIds.mockResolvedValue([
        {
          id: 31,
          investmentId: 12,
          status: 'active',
          amount: 25,
          cadenceUnit: 'month',
          cadenceInterval: 1,
          nextDueDate: upcomingDate,
        },
      ]);
      analyticsEngine.loadFacts.mockResolvedValue({
        events: [
          { investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', amount: 100 },
          { investmentId: 13, eventType: InvestmentEventType.PREMIUM, status: 'CONFIRMED', amount: 200 },
          { investmentId: 14, eventType: InvestmentEventType.PREMIUM, status: 'CONFIRMED', amount: 50 },
          { investmentId: 13, eventType: InvestmentEventType.PREMIUM, status: 'PENDING', amount: 999 },
        ],
        snapshots: [
          { investmentId: 12, snapshotDate: '2026-10-01', marketValue: 110 },
          { investmentId: 12, snapshotDate: '2026-11-01', marketValue: 120 },
        ],
      });
      analyticsEngine.calculate
        .mockResolvedValueOnce([
          { period: fiscalPeriod, invested: 100, return: 20, investedBreakdown: { EQUITY: 100 }, returnBreakdown: { EQUITY: 20 } },
        ])
        .mockResolvedValueOnce([
          {
            period: monthlyPeriod,
            invested: 100,
            return: 20,
            investedBreakdown: { EQUITY: 100 },
            returnBreakdown: { EQUITY: 20 },
            capitalAdditions: [{ eventId: 1, investmentId: '12', investmentName: 'Index fund', eventDate: currentMonth.toISOString(), type: 'CONTRIBUTION', amount: 100 }],
          },
        ]);
      const result = await service.getDashboardAnalytics(42);
      expect(result).toMatchObject({
        widgets: {
          capitalDeployment: {
            order: [fiscalLabel],
            monthlyByYear: { [fiscalLabel]: [expect.objectContaining({ period: monthlyPeriod, capitalAdditions: [expect.objectContaining({ eventId: 1, amount: 100 })] })] },
          },
          portfolioGrowth: {
            byKey: { [monthlyPeriod.key]: expect.not.objectContaining({ capitalAdditions: expect.anything() }) },
          },
          assetTypePerformance: {
            rows: [expect.objectContaining({ key: 'EQUITY' })],
            categoryRows: [expect.objectContaining({ key: 'STOCK' })],
          },
          insurancePosition: { policies: expect.arrayContaining([
            expect.objectContaining({ id: 13, premiumsPaid: 200 }),
            expect.objectContaining({ id: 14, premiumsPaid: 50 }),
          ]) },
        },
      });
      expect(analyticsEngine.calculate).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ granularity: 'MONTH', includeCapitalAdditions: true }),
        expect.anything(),
      );
      expect(result).toHaveProperty('widgets');
      for (const key of ['assets', 'benefits', 'kpis', 'sourceOfValue', 'financialWealthProgression', 'allocationMix', 'upcomingMaturities', 'topHoldings', 'recentlyAdded', 'upcomingContributions']) {
        expect(result).not.toHaveProperty(`widgets.${key}`);
      }
    });
  });

  describe('calculateDashboardPosition', () => {
    it.each([0, 150])('preserves historical gaps without losing current retirement value %s', async (snapshotValue) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-02-28T23:59:59.999Z'));
      const dependencies = createService();
      const holding = {
        ...createInput({ assetType: 'RETIREMENT', totalInvested: 0 }),
        id: 12, accountingTreatment: 'INVESTMENT', createdAt: new Date('2026-01-01'),
      };
      const sibling = { ...holding, id: 13 };
      const events = [{
        investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION,
        status: 'CONFIRMED', eventDate: '2026-02-01', amount: 100,
      }];
      const snapshots = [
        { id: 1, investmentId: 12, snapshotDate: '2026-02-01', marketValue: snapshotValue },
        { id: 2, investmentId: 13, snapshotDate: '2026-01-01', marketValue: 0 },
      ];
      dependencies.repository.findAll.mockResolvedValue([holding, sibling]);
      dependencies.analyticsEngine.loadFacts.mockResolvedValue({ investments: [holding, sibling], events, snapshots });

      const asOf = new Date();
      const reporting = await dependencies.service.loadReportingFacts(42, asOf);
      const position = await dependencies.service.calculateDashboardPosition(reporting, asOf);

      expect(position).toMatchObject({
        lifetime: { currentValue: snapshotValue, totalContributed: 100 },
        retirementBucket: { currentValue: snapshotValue, sparkline: [null, snapshotValue] },
      });
    });

    it('reconciles main Dashboard lifetime, retirement and recorded wealth through the engine', async () => {
      const dependencies = createService();
      const asOf = new Date('2026-03-01');
      const holding = {
        ...createInput({ assetType: 'RETIREMENT', currentValue: 999 }),
        id: 12, accountingTreatment: 'INVESTMENT', createdAt: new Date('2026-01-01'),
      };
      const events = [
        { investmentId: 12, eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { investmentId: 12, eventType: InvestmentEventType.OPENING_INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
        { investmentId: 12, eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 10 },
        { investmentId: 12, eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-02-02', amount: 5 },
      ];
      dependencies.repository.findAll.mockResolvedValue([holding]);
      dependencies.analyticsEngine.loadFacts.mockResolvedValue({ investments: [holding], events, snapshots: [] });
      const reporting = await dependencies.service.loadReportingFacts(42, asOf);
      const position = await dependencies.service.calculateDashboardPosition(reporting, asOf);
      expect(position).toMatchObject({
        lifetime: { currentValue: 135, totalContributed: 110, profitLoss: 25 },
        retirementBucket: { currentValue: 135, invested: 110, returnAmount: 25 },
        estimatedCount: 1,
      });
      const analytics = new AnalyticsEngineService({} as never, {} as never);
      const history = analytics.calculateRecordedWealthHistory(reporting.allFacts,
        [new Date('2026-01-01T23:59:59.999Z'), asOf], asOf, dependencies.service.createPositionResolver(asOf));
      expect(history).toMatchObject([
        { investmentWealth: 120, estimated: true },
        { investmentWealth: 135, estimated: true },
      ]);
    });
  });

  describe('findDetailShell', () => {
    it.each([
      { snapshotValue: null, value: 135, profitLoss: 25 },
      { snapshotValue: 150, value: 165, profitLoss: 55 },
    ])('uses the same engine positions for default and portfolio details ($snapshotValue)', async ({ snapshotValue, value, profitLoss }) => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { eventType: InvestmentEventType.OPENING_INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 10 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-02-02', amount: 5 },
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'PENDING', eventDate: '2026-02-02', amount: 999 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2099-01-01', amount: 999 },
      ]);
      valuationSnapshotsService.findAllByInvestment.mockResolvedValue(snapshotValue == null ? [] : [
        { id: 1, snapshotDate: '2026-01-01', marketValue: snapshotValue },
      ]);
      await expect(service.findDetailShell(12, 42, true)).resolves.toMatchObject({
        currentValue: value, totalContributed: 110, totalReceived: 0,
        gainLossAmount: profitLoss, gainLossPercentage: profitLoss / 110 * 100,
      });
      await expect(service.findDetailShell(12, 42)).resolves.toMatchObject({ currentValue: value, gainLossAmount: profitLoss });
    });

    it('reports incomplete portfolio valuation evidence explicitly', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: null },
      ]);
      await expect(service.findDetailShell(12, 42, true)).rejects.toThrow('INCOMPLETE_EVENT_AMOUNTS');
    });

    it('resolves off-page savings details without depending on dashboard assets', async () => {
      repository.findOne.mockResolvedValue({
        ...createInput({ currentValue: 999 }),
        id: 12, accountingTreatment: 'INSURANCE_SAVINGS',
      });

      await expect(service.findDetailShell(12, 42, true)).resolves.toMatchObject({
        id: 12, currentValue: 100, currentValueSource: 'estimated', lastValuationAt: null,
        totalContributed: 100, totalReceived: 0, gainLossAmount: 0, gainLossPercentage: 0,
      });
      expect(repository.findOne).toHaveBeenCalledWith(12, 42);
    });

    it('returns null without loading related data for an investment the user cannot access', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findDetailShell(12, 42)).resolves.toBeNull();

      expect(repository.findOne).toHaveBeenCalledWith(12, 42);
      expect(contributionPlansService.findAllByInvestment).not.toHaveBeenCalled();
      expect(investmentEventsService.findAllByInvestment).not.toHaveBeenCalled();
    });

    it('includes realized benefit metrics and the latest snapshot for a closed investment', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'closed', closedAt: new Date('2026-10-01'), closingBenefitId: 7, accountingTreatment: 'INVESTMENT' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { eventType: InvestmentEventType.BENEFIT_RECEIPT, status: 'CONFIRMED', linkedBenefitId: 7, eventDate: '2026-10-01', amount: 125 },
        { eventType: InvestmentEventType.BENEFIT_RECEIPT, status: 'PENDING', amount: 50 },
      ]);
      valuationSnapshotsService.findAllByInvestment.mockResolvedValue([
        { id: 8, snapshotDate: '2026-10-01T00:00:00.000Z', marketValue: 125 },
      ]);

      await expect(service.findDetailShell(12, 42)).resolves.toMatchObject({
        id: 12,
        currentValue: 0,
        realizedAmount: 125,
        realizedProfitLoss: 25,
        realizedProfitLossPercentage: 25,
        eventCount: 3,
        snapshotCount: 1,
        latestSnapshot: { id: 8, marketValue: 125 },
      });

      expect(contributionPlansService.findAllByInvestment).toHaveBeenCalledWith('12');
      expect(investmentEventsService.findAllByInvestment).toHaveBeenCalledWith('12');
      expect(valuationSnapshotsService.findAllByInvestment).toHaveBeenCalledWith('12');
    });
  });

  describe('getPerformance', () => {
    it.each([
      { snapshotValue: null, opening: 120, closing: 127, profitLoss: 25 },
      { snapshotValue: 150, opening: 150, closing: 157, profitLoss: 55 },
    ])('derives dated portfolio performance from the same engine as detail ($snapshotValue)', async ({ snapshotValue, opening, closing, profitLoss }) => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { eventType: InvestmentEventType.OPENING_INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 20 },
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 10 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-02-02', amount: 5 },
        { eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, status: 'CONFIRMED', eventDate: '2026-02-03', amount: 8 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2099-01-01', amount: 999 },
      ]);
      valuationSnapshotsService.findAllByInvestment.mockResolvedValue(snapshotValue == null ? [] : [
        { id: 1, snapshotDate: '2026-01-01', marketValue: snapshotValue },
      ]);
      const result = await service.getPerformance(12, 42, true);
      expect(result?.performanceHistory).toHaveLength(4);
      expect(result?.performanceHistory[0]).toMatchObject({ currentValue: opening, investedValue: 100 });
      expect(result?.performanceHistory[3]).toMatchObject({
        currentValue: closing, investedValue: 110, gainLossValue: profitLoss, gainLossPercentage: profitLoss / 110 * 100,
      });
      const detail = await service.findDetailShell(12, 42, true);
      expect(detail).toMatchObject({ currentValue: closing, gainLossAmount: profitLoss });
    });

    it('keeps unknown capital performance and zero-capital return unavailable', async () => {
      repository.findOne.mockResolvedValue({ ...createInput({ totalInvested: 0 }), id: 12, accountingTreatment: 'INVESTMENT' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 10 },
        { eventType: InvestmentEventType.OPENING_BALANCE, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 0 },
      ]);
      await expect(service.getPerformance(12, 42, true)).resolves.toMatchObject({
        performanceHistory: [
          { currentValue: 10, gainLossValue: null, gainLossPercentage: null },
          { currentValue: 10, gainLossValue: 10, gainLossPercentage: null },
        ],
      });
    });

    it('reports missing historical valuation amounts explicitly', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, accountingTreatment: 'INVESTMENT' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: null },
      ]);
      await expect(service.getPerformance(12, 42, true)).rejects.toThrow('INCOMPLETE_EVENT_AMOUNTS');
    });

    it('uses the same funding-based insurance history in default and portfolio modes', async () => {
      repository.findOne.mockResolvedValue({ ...createInput({ totalInvested: 400000, currentValue: 999999 }), id: 12, accountingTreatment: 'INSURANCE_SAVINGS' });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { investmentId: 12, eventType: InvestmentEventType.PREMIUM, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 400000 },
        { investmentId: 12, eventType: InvestmentEventType.BENEFIT_RECEIPT, status: 'CONFIRMED', eventDate: '2026-02-01', amount: 200000 },
      ]);

      await expect(service.getPerformance(12, 42, true)).resolves.toMatchObject({
        investmentId: 12,
        performanceHistorySource: 'investment_event',
        performanceHistory: [
          { currentValue: 400000, investedValue: 400000, gainLossValue: 0, gainLossPercentage: 0, source: 'estimated' },
          { currentValue: 200000, investedValue: 400000, gainLossValue: 0, gainLossPercentage: 0, source: 'estimated' },
        ],
      });
      const portfolio = await service.getPerformance(12, 42, true);
      await expect(service.getPerformance(12, 42)).resolves.toEqual(portfolio);
    });

    it('returns null without loading history for an investment the user cannot access', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.getPerformance(12, 42)).resolves.toBeNull();

      expect(repository.findOne).toHaveBeenCalledWith(12, 42);
      expect(investmentEventsService.findAllByInvestment).not.toHaveBeenCalled();
      expect(valuationSnapshotsService.findAllByInvestment).not.toHaveBeenCalled();
    });

    it('calculates snapshot performance from confirmed principal events', async () => {
      repository.findOne.mockResolvedValue({ id: 12, totalInvested: 100 });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-15', amount: 10 },
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'PENDING', eventDate: '2026-01-20', amount: 50 },
      ]);
      valuationSnapshotsService.findAllByInvestment.mockResolvedValue([
        { id: 8, snapshotDate: '2026-01-31', marketValue: 120 },
      ]);

      await expect(service.getPerformance(12, 42)).resolves.toMatchObject({
        investmentId: 12,
        performanceHistorySource: 'investment_event',
        performanceHistory: [
          { currentValue: 100, investedValue: 100, gainLossValue: 0 },
          { currentValue: 110, investedValue: 100, gainLossValue: 10 },
          {
            date: '2026-01-31T00:00:00.000Z',
            currentValue: 120,
            investedValue: 100,
            gainLossValue: 20,
            gainLossPercentage: 20,
          },
        ],
      });
    });

    it('builds event-based performance when no valuation snapshots exist', async () => {
      repository.findOne.mockResolvedValue({ id: 12, totalInvested: 0 });
      investmentEventsService.findAllByInvestment.mockResolvedValue([
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'CONFIRMED', eventDate: '2026-01-01', amount: 100 },
        { eventType: InvestmentEventType.INCOME_CREDIT, status: 'CONFIRMED', eventDate: '2026-01-02', amount: 10 },
        { eventType: InvestmentEventType.WITHDRAWAL_PRINCIPAL, status: 'CONFIRMED', eventDate: '2026-01-03', amount: 20 },
        { eventType: InvestmentEventType.CONTRIBUTION, status: 'PENDING', eventDate: '2026-01-04', amount: 50 },
      ]);

      await expect(service.getPerformance(12, 42)).resolves.toMatchObject({
        investmentId: 12,
        performanceHistorySource: 'investment_event',
        performanceHistory: [
          { investedValue: 100, currentValue: 100, gainLossValue: 0 },
          { investedValue: 100, currentValue: 110, gainLossValue: 10 },
          { investedValue: 100, currentValue: 90, gainLossValue: 10, gainLossPercentage: 10 },
        ],
      });
      expect(valuationSnapshotsService.findAllByInvestment).toHaveBeenCalledWith('12');
    });
  });

  describe('findOne', () => {
    it('returns the detail shell for the requested investment', async () => {
      const detail = { id: 12 } as never;
      const findDetailShell = vi.spyOn(service, 'findDetailShell').mockResolvedValue(detail);

      await expect(service.findOne(12, 42)).resolves.toBe(detail);

      expect(findDetailShell).toHaveBeenCalledWith(12, 42);
    });
  });

  describe('update', () => {
    it('returns null when the user does not own the investment', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.update(12, { name: 'Updated fund' } as never, 42)).resolves.toBeNull();

      expect(repository.update).not.toHaveBeenCalled();
    });

    it('updates editable details after validating the linked account and classification', async () => {
      const existing = { ...createInput(), id: 12 };
      const update = { name: 'Updated index fund' };
      repository.findOne.mockResolvedValue(existing);
      repository.update.mockResolvedValue({ id: 12, name: update.name });

      await expect(service.update(12, update as never, 42)).resolves.toEqual({ id: 12, name: update.name });

      expect(prisma.financialAccount.findFirst).toHaveBeenCalledWith({
        where: { id: 9, userId: 42 },
        select: { id: true, currency: true },
      });
      expect(repository.update).toHaveBeenCalledWith(12, update, 42, transaction);
    });

    it('rejects closing an investment outside the benefit realization flow', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'active' });

      await expect(service.update(12, { status: 'closed' } as never, 42)).rejects.toThrow(
        'Investments must be closed through benefit realization so settlement and cash movement are recorded.',
      );

      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects direct changes to invested principal or valuation fields', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'active' });

      await expect(service.update(12, { currentValue: 200 } as never, 42)).rejects.toThrow(
        'Change principal through investment activity and valuation through snapshots. Investment currency cannot be changed.',
      );

      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects expected-benefit changes through the investment update endpoint', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'active' });

      await expect(
        service.update(12, { expectedBenefits: [] } as never, 42),
      ).rejects.toThrow('Manage existing investment benefits through the benefits endpoints.');

      expect(repository.update).not.toHaveBeenCalled();
    });

    it('updates a recurring plan only when it belongs to the investment', async () => {
      const update = { recurringPlanId: 31, recurringPlanUpdate: { amount: 150 } };
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'active' });
      repository.update.mockResolvedValue({ id: 12 });
      transaction.investmentContributionPlan.findFirst.mockResolvedValue({ id: 31, investmentId: 12 });

      await service.update(12, update as never, 42);

      expect(transaction.investmentContributionPlan.findFirst).toHaveBeenCalledWith({
        where: { id: 31, investmentId: 12 },
      });
      expect(contributionPlansService.update).toHaveBeenCalledWith(
        '31',
        update.recurringPlanUpdate,
        42,
        transaction,
      );
    });

    it('rejects recurring-plan reassignment through an investment edit', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'active' });
      transaction.investmentContributionPlan.findFirst.mockResolvedValue({ id: 31, investmentId: 12 });

      await expect(
        service.update(
          12,
          { recurringPlanId: 31, recurringPlanUpdate: { investmentId: '13' } } as never,
          42,
        ),
      ).rejects.toThrow('Recurring plans cannot be reassigned through investment edits.');

      expect(contributionPlansService.update).not.toHaveBeenCalled();
    });

    it('pauses active recurring plans when an investment matures', async () => {
      repository.findOne.mockResolvedValue({ ...createInput(), id: 12, status: 'active' });
      repository.update.mockResolvedValue({ id: 12, status: 'matured' });
      contributionPlansService.findAllByInvestment.mockResolvedValue([
        { id: 31, status: 'active' },
        { id: 32, status: 'paused' },
      ]);

      await expect(service.update(12, { status: 'matured' } as never, 42)).resolves.toEqual({
        id: 12,
        status: 'matured',
      });

      expect(contributionPlansService.update).toHaveBeenCalledTimes(1);
      expect(contributionPlansService.update).toHaveBeenCalledWith(
        '31',
        { status: 'paused' },
        42,
        transaction,
      );
    });
  });

  describe('remove', () => {
    it('returns null without deleting an investment the user does not own', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.remove(12, 42)).resolves.toBeNull();
      expect(repository.findOne).toHaveBeenCalledWith(12, 42);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting a closed investment', async () => {
      repository.findOne.mockResolvedValue({ id: 12, status: ' Closed ' });

      await expect(service.remove(12, 42)).rejects.toThrow('Closed investments cannot be modified.');
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('deletes an owned investment that is still open', async () => {
      repository.findOne.mockResolvedValue({ id: 12, status: 'active' });

      await expect(service.remove(12, 42)).resolves.toBeUndefined();
      expect(repository.delete).toHaveBeenCalledWith(12, 42);
    });
  });
});