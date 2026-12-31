import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardService } from './dashboard.service';
import type { InvestmentsService } from '../investments/investments.service';
import type { FinancialAccountsService } from '../financial-accounts/financial-accounts.service';
import type { AnalyticsEngineService } from '../investments/analytics/analytics-engine.service';
import type { TransactionsService } from '../transactions/transactions.service';
import type { GoalsService } from '../goals/goals.service';

describe('DashboardService', () => {
  const reporting = { recordedInvestments: [{ id: 12, currency: 'INR', accountingTreatment: 'INVESTMENT', createdAt: new Date('2026-01-01') }],
    allInvestments: [{ id: 12, accountingTreatment: 'INVESTMENT' }], allFacts: { investments: [], events: [], snapshots: [] } };
  const resolvePosition = vi.fn();
  const investmentService = { loadReportingFacts: vi.fn(), calculateDashboardPosition: vi.fn(), createPositionResolver: vi.fn() };
  const accountService = { findAll: vi.fn(), getRecordedBalanceHistory: vi.fn() };
  const analytics = { calculateRecordedWealthHistory: vi.fn() };
  const transactions = { getFinancialMovementSummary: vi.fn() };
  const goals = { findAll: vi.fn() };
  const service = new DashboardService(investmentService as unknown as InvestmentsService,
    accountService as unknown as FinancialAccountsService, analytics as unknown as AnalyticsEngineService,
    transactions as unknown as TransactionsService, goals as unknown as GoalsService);
  const currentPosition = () => ({
    compatibleCurrency: true, currency: 'INR', compatibleScheduleCurrency: true, scheduleCurrency: 'INR', estimatedCount: 1,
    lifetime: { currentValue: 200, profitLoss: null, returnPercentage: null, unresolvedInvestmentIds: [12] },
    retirementBucket: { key: 'RETIREMENT', currentValue: 150, investmentIds: [12] },
    schedule: { quality: 'complete', month: '2026-12', nextMonth: '2027-01', cashNeeded: 400, arrears: 100, overdue: 50,
      nextMonthCashNeeded: 200, nextMonthScheduledPayments: [{ investmentId: 12, amount: 75 }, { investmentId: 99, amount: 900 }] },
    maturity: { upcomingMaturity: 300, upcomingMaturityFromInsuranceSavings: 0, upcomingMaturityUnrecordedCount: 1 },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    transactions.getFinancialMovementSummary.mockResolvedValue({ thisMonth: { count: 0 }, lastMonth: { count: 0 }, all: { count: 0 } });
    goals.findAll.mockResolvedValue([]);
    investmentService.loadReportingFacts.mockResolvedValue(reporting);
    investmentService.createPositionResolver.mockReturnValue(resolvePosition);
    investmentService.calculateDashboardPosition.mockResolvedValue(currentPosition());
    accountService.findAll.mockResolvedValue([{ id: 1, currency: 'INR', isActive: true, currentBalance: 1000 }]);
    accountService.getRecordedBalanceHistory.mockResolvedValue({ currency: 'INR', from: '2026-01-01', unavailableReasons: [],
      points: [{ date: '2026-01-01', cashBalance: 500 }] });
    analytics.calculateRecordedWealthHistory.mockReturnValue([{ investmentWealth: 200, estimated: true, onboardingCount: 1, unavailableReasons: [] }]);
  });

  describe('getDashboard', () => {
    it('does not replace explicitly unavailable as-of cash with a recorded opening balance', async () => {
      accountService.findAll.mockResolvedValue([
        { id: 1, currency: 'INR', isActive: true, currentBalance: null, openingBalance: 999 },
      ]);
      const result = await service.getDashboard(7);
      expect(result.financialPosition).toMatchObject({ cashBalance: null, overallWealth: null,
        cashUnavailableReason: 'An account balance is unavailable.' });
      expect(result.widgets.cashAvailabilityOutlook.cashAfterCommitments).toBeNull();
      expect(result.widgets.accountOverview.rows[0]).toMatchObject({ balance: null, percentage: null });
    });

    it('keeps an empty portfolio at known zero without manufacturing investment performance', async () => {
      investmentService.loadReportingFacts.mockResolvedValue({ recordedInvestments: [], allInvestments: [], allFacts: {} });
      investmentService.calculateDashboardPosition.mockResolvedValue({
        ...currentPosition(), lifetime: null, retirementBucket: null, maturity: null, currency: null, scheduleCurrency: null,
      });
      const result = await service.getDashboard(7);
      expect(result.financialPosition).toMatchObject({ portfolioValue: 0, cashBalance: 1000, overallWealth: 1000,
        profitLoss: null, returnPercentage: null });
      expect(result.widgets.retirementWealth).toMatchObject({ bucket: null, monthlyPlannedFunding: null, wealthShare: null });
    });

    it.each([
      [{ currency: 'INR', currentBalance: 100 }, { currency: 'USD', currentBalance: 100 }],
      [{ currency: '', currentBalance: 100 }],
    ])('does not present a consolidated cash total without verified common currency: %j', async (...accounts) => {
      accountService.findAll.mockResolvedValue(accounts);
      const result = await service.getDashboard(7);
      expect(result.financialPosition.cashBalance).toBeNull();
      expect(result.financialPosition.cashUnavailableReason).toMatch(/currency/);
      expect(result.widgets.cashAvailabilityOutlook.cashAfterCommitments).toBeNull();
    });

    it.each([true, false])('does not substitute zero for an unresolved investment portfolio with compatibleCurrency=%s', async (compatibleCurrency) => {
      investmentService.calculateDashboardPosition.mockResolvedValue({
        ...currentPosition(), compatibleCurrency, lifetime: null,
      });
      const result = await service.getDashboard(7);
      expect(result.financialPosition).toMatchObject({ cashBalance: 1000, portfolioValue: null, overallWealth: null,
        compatibleCurrency });
      if (!compatibleCurrency) expect(result.widgets.retirementWealth.unavailableReason).toMatch(/common currency/);
    });

    it('reuses current totals and the full schedule for the KPI denominator, cash projection and retirement funding', async () => {
      const result = await service.getDashboard(7);
      expect(Object.keys(result.widgets).sort()).toEqual(['accountOverview', 'cashAvailabilityOutlook', 'financialMovementSummary', 'financialWealthProgression', 'goalsOverview', 'retirementWealth']);
      expect(result.financialPosition).toMatchObject({ cashBalance: 1000, portfolioValue: 200, overallWealth: 1200, profitLoss: null, estimatedCount: 1 });
      expect(result.responseContext.calculationVersion).toBe('2');
      expect(result.widgets.cashAvailabilityOutlook).toMatchObject({ remaining: 400, overdue: 150, cashAfterCommitments: 600, expectedMaturities: 300 });
      expect(result.widgets.retirementWealth).toMatchObject({ monthlyPlannedFunding: 75, wealthShare: 12.5, fundingMonth: '2027-01' });
      expect(investmentService.loadReportingFacts).toHaveBeenCalledExactlyOnceWith(7, expect.any(Date));
      expect(investmentService.calculateDashboardPosition).toHaveBeenCalledExactlyOnceWith(reporting, expect.any(Date));
      expect(accountService.findAll).toHaveBeenCalledExactlyOnceWith(7, expect.any(Date));
      expect(transactions.getFinancialMovementSummary).toHaveBeenCalledExactlyOnceWith(7,
        [{ id: 1, currency: 'INR', isActive: true, currentBalance: 1000 }], expect.any(Date));
      expect(result.widgets.accountOverview.rows).toEqual([{ id: 1, name: 'Account', currency: 'INR', balance: 1000, percentage: 100 }]);
      expect(result.widgets.goalsOverview).toEqual({ totalCount: 0, activeCount: 0, rows: [] });
    });

    it.each([{ cash: 400, projected: 0 }, { cash: 100, projected: -300 }])('preserves projected zero and shortfalls with cash $cash', async ({ cash, projected }) => {
      accountService.findAll.mockResolvedValue([{ currency: 'INR', isActive: true, currentBalance: cash }]);
      expect((await service.getDashboard(7)).widgets.cashAvailabilityOutlook.cashAfterCommitments).toBe(projected);
    });

    it('keeps recorded history partial and retains estimated onboarding context and missing points', async () => {
      analytics.calculateRecordedWealthHistory.mockReturnValue([{ investmentWealth: null, estimated: true, onboardingCount: 1, unavailableReasons: ['Missing value'] }]);
      const result = await service.getDashboard(7);
      expect(result.widgets.financialWealthProgression).toMatchObject({ historyQuality: 'partial', points: [{
        cashBalance: 500, investmentWealth: null, overallWealth: null, estimated: true, onboardingCount: 1, unavailableReasons: ['Missing value'],
      }] });
      expect(accountService.getRecordedBalanceHistory).toHaveBeenCalledWith(7, [new Date('2026-01-01T23:59:59.999Z')], expect.any(Date),
        [{ id: 1, currency: 'INR', isActive: true, currentBalance: 1000 }]);
      expect(analytics.calculateRecordedWealthHistory).toHaveBeenCalledWith(reporting.allFacts, [new Date('2026-01-01')], expect.any(Date), resolvePosition);
      expect(investmentService.createPositionResolver).toHaveBeenCalledWith(expect.any(Date));
    });

    it('does not combine currencies for current wealth, cash commitments, share or historical wealth', async () => {
      accountService.findAll.mockResolvedValue([{ currency: 'USD', isActive: true, currentBalance: 1000 }]);
      accountService.getRecordedBalanceHistory.mockResolvedValue({ currency: 'USD', from: null, unavailableReasons: [], points: [{ date: '2026-01-01', cashBalance: 500 }] });
      const result = await service.getDashboard(7);
      expect(result.financialPosition.overallWealth).toBeNull();
      expect(result.widgets.cashAvailabilityOutlook.cashAfterCommitments).toBeNull();
      expect(result.widgets.retirementWealth).toMatchObject({ monthlyPlannedFunding: 75, wealthShare: null });
      expect(result.widgets.financialWealthProgression.points[0]).toMatchObject({ cashBalance: null, investmentWealth: null, overallWealth: null });
    });

    it('does not substitute unpaid dues when full retirement funding is missing or schedules are incomplete', async () => {
      const position = currentPosition();
      investmentService.calculateDashboardPosition.mockResolvedValue({ ...position, schedule: { ...position.schedule, quality: 'incomplete', nextMonthScheduledPayments: null } });
      const result = await service.getDashboard(7);
      expect(result.widgets.cashAvailabilityOutlook).toMatchObject({ remaining: null, cashAfterCommitments: null, nextMonthNeeded: 200 });
      expect(result.widgets.retirementWealth.monthlyPlannedFunding).toBeNull();
    });

    it('retains zero corpus and zero funding but hides shares with a nonpositive wealth denominator', async () => {
      const position = currentPosition();
      investmentService.calculateDashboardPosition.mockResolvedValue({ ...position, retirementBucket: { ...position.retirementBucket, currentValue: 0 },
        schedule: { ...position.schedule, nextMonthScheduledPayments: [] } });
      expect((await service.getDashboard(7)).widgets.retirementWealth).toMatchObject({ monthlyPlannedFunding: 0, wealthShare: 0 });
      accountService.findAll.mockResolvedValue([{ currency: 'INR', isActive: true, currentBalance: -200 }]);
      expect((await service.getDashboard(7)).widgets.retirementWealth.wealthShare).toBeNull();
    });

    it('fails rather than returning success-shaped empty financial data when a shared source fails', async () => {
      const failure = new Error('Accounts unavailable');
      accountService.findAll.mockRejectedValue(failure);
      await expect(service.getDashboard(7)).rejects.toBe(failure);
    });

    it.each(['goals', 'movements'])('propagates a failed %s source instead of returning empty widgets', async (source) => {
      const failure = new Error('Source unavailable');
      (source === 'goals' ? goals.findAll : transactions.getFinancialMovementSummary).mockRejectedValue(failure);
      await expect(service.getDashboard(7)).rejects.toBe(failure);
    });
  });
});
