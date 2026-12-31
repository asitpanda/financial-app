import { Injectable } from '@nestjs/common';
import { FinancialAccountsService } from '../financial-accounts/financial-accounts.service';
import { InvestmentsService } from '../investments/investments.service';
import { AnalyticsEngineService } from '../investments/analytics/analytics-engine.service';
import { TransactionsService } from '../transactions/transactions.service';
import { GoalsService } from '../goals/goals.service';
import { getAccountOverview, getGoalsOverview } from './dashboard-overviews';
import { sumCashAmounts } from '../transactions/financial-movement';

@Injectable()
export class DashboardService {
  constructor(
    private readonly investments: InvestmentsService,
    private readonly accounts: FinancialAccountsService,
    private readonly analytics: AnalyticsEngineService,
    private readonly transactions: TransactionsService,
    private readonly goals: GoalsService,
  ) {}

  async getDashboard(userId: number) {
    const asOf = new Date();
    const [reporting, accounts, goals] = await Promise.all([
      this.investments.loadReportingFacts(userId, asOf),
      this.accounts.findAll(userId, asOf),
      this.goals.findAll(userId),
    ]);
    const financialMovementSummary = await this.transactions.getFinancialMovementSummary(userId, accounts, asOf);
    const position = await this.investments.calculateDashboardPosition(reporting, asOf);
    const activeAccounts = accounts.filter((account) => account.isActive !== false);
    const cashCurrencies = new Set(activeAccounts.map((account) => account.currency?.toUpperCase()));
    const cashCurrency = cashCurrencies.size === 1 ? [...cashCurrencies][0] : undefined;
    const balances = activeAccounts.map((account) => account.currentBalance);
    const cashReason = cashCurrencies.size > 1 || activeAccounts.some((account) => !account.currency)
      ? 'Account balances cannot be combined without a verified common currency.'
      : balances.some((balance) => balance == null || !Number.isFinite(Number(balance)))
        ? 'An account balance is unavailable.' : '';
    const cashBalance = cashReason ? null : sumCashAmounts(balances);
    const currency = position.currency ?? cashCurrency ?? 'INR';
    const compatibleCurrency = position.compatibleCurrency && (!cashCurrency || cashCurrency === currency);
    const portfolioValue = position.lifetime?.currentValue ?? (position.compatibleCurrency &&
      !reporting.allInvestments.some((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE') ? 0 : null);
    const overallWealth = cashBalance != null && portfolioValue != null && compatibleCurrency ? cashBalance + portfolioValue : null;
    const financialPosition = {
      currency, cashCurrency, cashBalance, portfolioValue, overallWealth,
      profitLoss: position.lifetime?.profitLoss ?? null,
      returnPercentage: position.lifetime?.returnPercentage ?? null,
      compatibleCurrency, estimatedCount: position.estimatedCount,
      cashUnavailableReason: cashReason,
      unavailableReason: !compatibleCurrency ? 'Cash and investments cannot be combined across currencies.'
        : portfolioValue == null ? 'Investment totals require a single currency and sufficient recorded history.' : '',
      historyQuality: 'partial' as const,
      unresolvedInvestmentIds: position.lifetime?.unresolvedInvestmentIds ?? [],
    };
    const { schedule, maturity, retirementBucket: bucket } = position;
    const compatibleSchedule = position.compatibleScheduleCurrency &&
      (!position.scheduleCurrency || !cashCurrency || position.scheduleCurrency === cashCurrency);
    const knownAmount = (value: number | null | undefined) => value != null && Number.isFinite(value) && value >= 0 ? value : null;
    const remaining = schedule.quality === 'complete' && compatibleSchedule ? knownAmount(schedule.cashNeeded) : null;
    const unavailableReason = cashReason || (!compatibleSchedule ? 'Cash and scheduled payments use different currencies.'
      : remaining == null ? 'Outstanding scheduled amounts are incomplete.' : '');
    const cashAvailabilityOutlook = {
      currency: position.scheduleCurrency ?? currency, cashCurrency, cashBalance, month: schedule.month, nextMonth: schedule.nextMonth,
      remaining, overdue: schedule.quality === 'complete' && compatibleSchedule ? knownAmount(schedule.arrears + schedule.overdue) : null,
      nextMonthNeeded: compatibleSchedule ? knownAmount(schedule.nextMonthCashNeeded) : null,
      cashAfterCommitments: !unavailableReason && cashBalance != null && remaining != null ? cashBalance - remaining : null,
      expectedMaturities: maturity && (!position.scheduleCurrency || position.scheduleCurrency === currency)
        ? knownAmount(maturity.upcomingMaturity + maturity.upcomingMaturityFromInsuranceSavings) : null,
      unrecordedMaturities: maturity?.upcomingMaturityUnrecordedCount ?? 0,
      unavailableReason,
    };
    const payments = schedule.nextMonthScheduledPayments;
    const ids = new Set(bucket?.investmentIds.map(String) ?? []);
    const retirementPayments = payments?.filter((payment) => ids.has(String(payment.investmentId)));
    const monthlyPlannedFunding = bucket && position.compatibleScheduleCurrency && retirementPayments &&
      retirementPayments.every((payment) => knownAmount(payment.amount) != null)
      ? retirementPayments.reduce((sum, payment) => sum + payment.amount!, 0) : null;
    const corpus = bucket?.currentValue;
    const retirementWealth = {
      bucket: bucket ?? null, currency, monthlyPlannedFunding, fundingMonth: schedule.nextMonth,
      wealthShare: corpus != null && Number.isFinite(corpus) && corpus >= 0 && overallWealth != null &&
        overallWealth > 0 && compatibleCurrency ? corpus / overallWealth * 100 : null,
      unavailableReason: position.compatibleCurrency ? '' : 'Retirement wealth requires a verified common currency.',
    };
    const eligible = reporting.recordedInvestments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    const historyDates = eligible.flatMap((investment) => [investment.createdAt, investment.closedAt]
      .filter((date) => date != null).map((date) => {
        const point = new Date(date!);
        point.setUTCHours(23, 59, 59, 999);
        return new Date(Math.min(point.getTime(), asOf.getTime()));
      }));
    const cashHistory = await this.accounts.getRecordedBalanceHistory(userId, historyDates, asOf, accounts);
    const currencies = new Set(eligible.map((investment) => investment.currency.toUpperCase()));
    if (cashHistory.currency) currencies.add(cashHistory.currency);
    const incompatibleHistory = currencies.size > 1;
    const investmentHistory = this.analytics.calculateRecordedWealthHistory(
      reporting.allFacts, cashHistory.points.map((point) => new Date(point.date)), asOf,
      this.investments.createPositionResolver(asOf),
    );
    const financialWealthProgression = {
      currency: currencies.size === 1 ? [...currencies][0] : cashHistory.currency ?? currency,
      historyQuality: 'partial' as const, from: cashHistory.from, to: asOf.toISOString(),
      unavailableReasons: [...cashHistory.unavailableReasons,
        ...(incompatibleHistory ? ['Recorded wealth currencies cannot be combined without conversion.'] : [])],
      points: cashHistory.points.map((point, index) => {
        const investment = investmentHistory[index];
        const cash = incompatibleHistory ? null : point.cashBalance;
        const wealth = incompatibleHistory ? null : investment.investmentWealth;
        return { date: point.date, cashBalance: cash, investmentWealth: wealth,
          overallWealth: cash == null || wealth == null ? null : cash + wealth,
          estimated: investment.estimated, onboardingCount: investment.onboardingCount,
          unavailableReasons: investment.unavailableReasons };
      }),
    };
    return {
      financialPosition,
      responseContext: { generatedAt: asOf.toISOString(), calculationVersion: '2', currency,
        timezone: 'Asia/Kolkata', calendar: 'fiscal', fiscalYearStartMonth: 4,
        availableFrom: cashHistory.from, availableTo: asOf.toISOString() },
      widgets: { financialWealthProgression, cashAvailabilityOutlook, retirementWealth,
        financialMovementSummary, accountOverview: getAccountOverview(accounts), goalsOverview: getGoalsOverview(goals) },
    };
  }
}
