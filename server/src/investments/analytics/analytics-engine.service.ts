import { Injectable } from '@nestjs/common';
import type { InvestmentEventType } from '@prisma/client';
import { InvestmentEventsService } from '../../investment-events/investment-events.service';
import { ValuationSnapshotsService } from '../../valuation-snapshots/valuation-snapshots.service';
import type { EventLike, SnapshotLike, SummaryInvestment } from '../investment.types';
import { generatePeriods } from './period-generator';
import { ACTIVITY_EVENT_TYPES, type AnalyticsCapitalAddition, type AnalyticsFacts, type AnalyticsPoint, type AnalyticsQuery } from './analytics.types';
import { adjustRecordedValue, resolveInvestmentCashTotals, summarizeInvestmentCashFlows } from '../investment-cash-flow';

@Injectable()
export class AnalyticsEngineService {
  constructor(
    private readonly investmentEventsService: InvestmentEventsService,
    private readonly valuationSnapshotsService: ValuationSnapshotsService,
  ) {}

  async calculate(query: AnalyticsQuery, facts: AnalyticsFacts): Promise<AnalyticsPoint[]> {
    const investmentById = new Map(facts.investments.map((investment) => [String(investment.id), investment]));
    const treatmentById = new Map(facts.investments.map((investment) => [String(investment.id), investment.accountingTreatment ?? 'INVESTMENT']));
    const confirmedEvents = facts.events.filter((event) => String(event.status ?? '').toUpperCase() === 'CONFIRMED' && event.eventDate && treatmentById.get(String(event.investmentId)) !== 'PROTECTION_EXPENSE');
    const dates = [
      ...confirmedEvents.map((event) => new Date(event.eventDate as Date)),
      ...facts.snapshots.filter((snapshot) => snapshot.snapshotDate).map((snapshot) => new Date(snapshot.snapshotDate as Date)),
      ...facts.investments.filter((investment) => investment.startDate).map((investment) => new Date(investment.startDate as Date)),
    ];
    const periods = generatePeriods(dates, query);
    let cumulativeWithdrawn = 0;
    return periods.map((period, periodIndex) => {
      const periodEvents = confirmedEvents.filter((event) => {
        const eventDate = new Date(event.eventDate as Date).getTime();
        const nextPeriod = periods[periodIndex + 1];
        const periodEnd = nextPeriod?.startDate.getTime() ?? period.endDate.getTime() + 1;
        return eventDate >= period.startDate.getTime() && eventDate < periodEnd && ACTIVITY_EVENT_TYPES.has(event.eventType as InvestmentEventType);
      });
      const amount = (event: EventLike) => Number(event.amount ?? 0);
      const isPremium = (event: EventLike) => event.eventType === 'PREMIUM' || (treatmentById.get(String(event.investmentId)) === 'INSURANCE_SAVINGS' && event.eventType === 'CONTRIBUTION');
      const openingCapital = periodEvents.filter((event) => event.eventType === 'OPENING_BALANCE').reduce((sum, event) => sum + amount(event), 0);
      const openingIncomeCredit = periodEvents.filter((event) => event.eventType === 'OPENING_INCOME_CREDIT').reduce((sum, event) => sum + amount(event), 0);
      const newContribution = periodEvents.filter((event) => !isPremium(event) && event.eventType === 'CONTRIBUTION').reduce((sum, event) => sum + amount(event), 0);
      const newWithdrawal = periodEvents.filter((event) => event.eventType === 'WITHDRAWAL_PRINCIPAL').reduce((sum, event) => sum + amount(event), 0);
      const newBenefitReceipt = periodEvents.filter((event) => event.eventType === 'BENEFIT_RECEIPT').reduce((sum, event) => sum + amount(event), 0);
      const newPremium = periodEvents.filter(isPremium).reduce((sum, event) => sum + amount(event), 0);
      const newIncomeCredit = periodEvents.filter((event) => event.eventType === 'INCOME_CREDIT').reduce((sum, event) => sum + amount(event), 0);
      cumulativeWithdrawn += newWithdrawal;
      const resolvedPortfolioValue = this.resolvePortfolioValue(period.endDate, facts);
      const portfolioValue = resolvedPortfolioValue;
      const portfolioValueQuality = this.resolvePortfolioValueQuality(period.endDate, facts, resolvedPortfolioValue);
      const breakdown = { invested: {} as Record<string, number>, returns: {} as Record<string, number | null> };
      const valueSources = { snapshot: 0, derived: 0, invested: 0 };
      let totalReceived = 0;
      let unresolvedPerformance = false;
      for (const investment of facts.investments) {
        if (investment.accountingTreatment === 'PROTECTION_EXPENSE') continue;
        const events = confirmedEvents.filter((event) => String(event.investmentId) === String(investment.id) && new Date(event.eventDate as Date) <= period.endDate);
        if (investment.startDate && new Date(investment.startDate) > period.endDate && events.length === 0) continue;
        const snapshots = facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
        const valuation = this.resolveInvestmentPortfolioValue(investment, snapshots, period.endDate, events);
        const cashFlows = resolveInvestmentCashTotals(
          events,
          investment.accountingTreatment,
          investment.startDate && new Date(investment.startDate) <= period.endDate ? Number(investment.totalInvested ?? 0) : 0,
          period.endDate,
        );
        const principal = cashFlows.totalContributed;
        totalReceived += cashFlows.totalReceived;
        const key = String(investment.assetType ?? 'OTHER');
        breakdown.invested[key] = (breakdown.invested[key] ?? 0) + principal;
        if (!cashFlows.hasCapitalHistory) {
          unresolvedPerformance = true;
          breakdown.returns[key] = null;
        } else if (breakdown.returns[key] !== null) {
          breakdown.returns[key] = (breakdown.returns[key] ?? 0) + valuation.value + cashFlows.totalReceived - principal;
        }
        if (valuation.source === 'snapshot') valueSources.snapshot += valuation.value;
        else if (valuation.source === 'invested') valueSources.invested += valuation.value;
        else valueSources.derived += valuation.value;
      }
      const invested = Object.values(breakdown.invested).reduce((total, value) => total + value, 0);
      return {
        period,
        ...(query.includeCapitalAdditions ? {
          capitalAdditions: periodEvents
            .filter((event) => event.eventType === 'CONTRIBUTION' || isPremium(event))
            .map((event): AnalyticsCapitalAddition => ({
              eventId: event.id ?? null,
              investmentId: String(event.investmentId),
              investmentName: investmentById.get(String(event.investmentId))?.name ?? `Investment ${event.investmentId}`,
              eventDate: new Date(event.eventDate as Date).toISOString(),
              type: isPremium(event) ? 'PREMIUM' : 'CONTRIBUTION',
              amount: amount(event),
            }))
            .sort((left, right) => left.eventDate.localeCompare(right.eventDate)),
        } : {}),
        activity: { openingCapital, openingIncomeCredit, newContribution, newWithdrawal, newBenefitReceipt, newPremium, newIncomeCredit, netCashFlow: newContribution + newPremium - newWithdrawal - newBenefitReceipt },
        state: { cumulativeInvested: invested, cumulativeWithdrawn, cumulativeReceived: totalReceived, portfolioValue, returnAmount: portfolioValue == null || unresolvedPerformance ? null : portfolioValue + totalReceived - invested },
        breakdown,
        valueSources,
        dataQuality: {
          cashFlow: confirmedEvents.some((event) => new Date(event.eventDate as Date) <= period.endDate) ? 'partial' : 'unknown',
          portfolioValue: portfolioValueQuality,
        },
      };
    });
  }

  async loadFacts(userId: number, investments: AnalyticsFacts['investments']): Promise<AnalyticsFacts> {
    const [events, snapshots] = await Promise.all([this.investmentEventsService.findAll(userId), this.valuationSnapshotsService.findAll(userId)]);
    const investmentIds = new Set(investments.map((investment) => Number(investment.id)));
    const now = new Date();
    return {
      investments,
      events: events.filter((event) => investmentIds.has(Number(event.investmentId)) && (!event.eventDate || new Date(event.eventDate) <= now)),
      snapshots: snapshots.filter((snapshot) => investmentIds.has(Number(snapshot.investmentId)) && (!snapshot.snapshotDate || new Date(snapshot.snapshotDate) <= now)),
    };
  }

  resolveInvestmentPortfolioValue(
    investment: SummaryInvestment,
    snapshots: SnapshotLike[] = [],
    pointDate: Date = new Date(),
    events: EventLike[] = [],
  ) {
    const asOf = new Date(Math.min(pointDate.getTime(), Date.now()));
    if (investment.accountingTreatment === 'PROTECTION_EXPENSE' ||
      (String(investment.status).toLowerCase() === 'closed' &&
        (!investment.closedAt || new Date(investment.closedAt) <= asOf))) {
      return { value: 0, source: 'estimated' as const };
    }
    const eligibleSnapshots = snapshots.filter((snapshot) =>
      snapshot.snapshotDate && new Date(snapshot.snapshotDate) <= asOf &&
      snapshot.marketValue != null && Number.isFinite(Number(snapshot.marketValue)) && Number(snapshot.marketValue) >= 0,
    );
    if (eligibleSnapshots.length > 0) {
      return this.resolveInvestmentValueAtDate(investment, eligibleSnapshots, asOf, events);
    }
    const cashFlows = resolveInvestmentCashTotals(
      events,
      investment.accountingTreatment,
      investment.startDate && new Date(investment.startDate) <= asOf ? Number(investment.totalInvested ?? 0) : 0,
      asOf,
    );
    return { value: Math.max(0, cashFlows.totalContributed - cashFlows.totalReceived), source: 'estimated' as const };
  }

  resolveInvestmentValueAtDate(
    investment: SummaryInvestment,
    snapshots: SnapshotLike[] = [],
    pointDate: Date,
    events: EventLike[] = [],
  ) {
    const latestSnapshot = [...snapshots]
      .filter((snapshot) => snapshot.snapshotDate && new Date(snapshot.snapshotDate).getTime() <= pointDate.getTime())
      .sort((left, right) =>
        new Date(right.snapshotDate as Date).getTime() - new Date(left.snapshotDate as Date).getTime() ||
        Number(right.id) - Number(left.id),
      )[0];

    if (latestSnapshot?.snapshotDate) {
      const adjustedValue = adjustRecordedValue(
        Number(latestSnapshot.marketValue ?? 0),
        latestSnapshot.snapshotDate,
        pointDate,
        events,
        investment.accountingTreatment,
      );
      return { value: adjustedValue.value, source: adjustedValue.adjusted ? 'estimated' as const : 'snapshot' as const };
    }

    const derivedValuation = this.deriveEventValuation(
      events.filter((event) => event.eventDate && new Date(event.eventDate).getTime() <= pointDate.getTime()),
      investment.accountingTreatment,
    );
    if (derivedValuation) {
      return { value: derivedValuation.currentValue, source: derivedValuation.currentValueSource ?? 'estimated' as const };
    }

    if (investment.lastValuationAt && new Date(investment.lastValuationAt) <= pointDate && investment.currentValue != null) {
      return { value: Number(investment.currentValue), source: 'estimated' as const };
    }
    if (investment.startDate && new Date(investment.startDate) <= pointDate) {
      return { value: Number(investment.totalInvested ?? 0), source: 'invested' as const };
    }
    return { value: 0, source: 'invested' as const };
  }

  deriveEventValuation(events: EventLike[] = [], accountingTreatment: SummaryInvestment['accountingTreatment'] = 'INVESTMENT') {
    const confirmedEvents = events.filter((event) => String(event.status ?? '').toUpperCase() === 'CONFIRMED');
    if (confirmedEvents.length === 0 || accountingTreatment === 'PROTECTION_EXPENSE') return null;

    const cashFlows = summarizeInvestmentCashFlows(confirmedEvents, accountingTreatment);
    const principalIn = cashFlows.totalContributed;
    const principalOut = cashFlows.totalWithdrawn;

    if (accountingTreatment === 'INSURANCE_SAVINGS') {
      return {
        totalInvested: principalIn,
        currentValue: 0,
        currentValueSource: 'manual' as const,
        lastValuationAt: confirmedEvents
          .filter((event) => event.eventDate)
          .sort((left, right) => new Date(right.eventDate as Date).getTime() - new Date(left.eventDate as Date).getTime())[0]?.eventDate ?? null,
      };
    }

    return {
      totalInvested: principalIn - principalOut,
      currentValue: Math.max(0, cashFlows.netFunding + cashFlows.retainedIncome),
      currentValueSource: 'manual' as const,
      lastValuationAt: confirmedEvents
        .filter((event) => event.eventDate)
        .sort((left, right) => new Date(right.eventDate as Date).getTime() - new Date(left.eventDate as Date).getTime())[0]?.eventDate ?? null,
    };
  }

  private resolvePortfolioValue(periodEnd: Date, facts: AnalyticsFacts): number | null {
    let value = 0;
    let hasValue = false;

    facts.investments.forEach((investment) => {
      if (investment.accountingTreatment === 'PROTECTION_EXPENSE') return;
      const investmentSnapshots = facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
      const investmentEvents = facts.events.filter((event) => String(event.investmentId) === String(investment.id));
      if (investment.startDate && new Date(investment.startDate) > periodEnd &&
        !investmentEvents.some((event) => String(event.status ?? '').toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate) <= periodEnd)) return;
      const resolvedValue = this.resolveInvestmentPortfolioValue(investment, investmentSnapshots, periodEnd, investmentEvents);
      value += resolvedValue.value;
      hasValue = true;
    });

    return hasValue ? value : null;
  }

  private resolvePortfolioValueQuality(
    periodEnd: Date,
    facts: AnalyticsFacts,
    resolvedValue: number | null,
  ): AnalyticsPoint['dataQuality']['portfolioValue'] {
    if (resolvedValue === null) return 'unknown';

    const includedInvestments = facts.investments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    const valuations = includedInvestments.map((investment) => this.resolveInvestmentPortfolioValue(
      investment,
      facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id)),
      periodEnd,
      facts.events.filter((event) => String(event.investmentId) === String(investment.id)),
    ));
    if (valuations.some((valuation) => valuation.source === 'estimated' || valuation.source === 'manual')) return 'derived';
    if (valuations.length > 0 && valuations.every((valuation) => valuation.source === 'snapshot')) return 'observed';

    const hasConfirmedEvent = facts.events.some(
      (event) => String(event.status ?? '').toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate).getTime() <= periodEnd.getTime(),
    );
    return hasConfirmedEvent ? 'derived' : 'carried_forward';
  }
}