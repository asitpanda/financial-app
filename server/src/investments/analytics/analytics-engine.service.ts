import { Injectable } from '@nestjs/common';
import type { InvestmentEventType } from '@prisma/client';
import { InvestmentEventsService } from '../../investment-events/investment-events.service';
import { ValuationSnapshotsService } from '../../valuation-snapshots/valuation-snapshots.service';
import type { EventLike, SnapshotLike, SummaryInvestment } from '../investment.types';
import { generatePeriods } from './period-generator';
import { ACTIVITY_EVENT_TYPES, reconcileWealthGrowth, type WealthGrowthBreakdown, type AnalyticsCapitalAddition, type AnalyticsFacts, type AnalyticsPoint, type AnalyticsQuery } from './analytics.types';
import type { InvestmentPosition } from '../calculation/investment-calculation.engine';

export type InvestmentPositionResolver = (
  investment: SummaryInvestment, snapshots: SnapshotLike[], asOf: Date, events: EventLike[],
) => InvestmentPosition;

@Injectable()
export class AnalyticsEngineService {
  constructor(
    private readonly investmentEventsService: InvestmentEventsService,
    private readonly valuationSnapshotsService: ValuationSnapshotsService,
  ) {}

  async calculate(query: AnalyticsQuery, facts: AnalyticsFacts, resolvePosition: InvestmentPositionResolver): Promise<AnalyticsPoint[]> {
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
      const resolvedPortfolioValue = this.resolvePortfolioValue(period.endDate, facts, resolvePosition);
      const portfolioValue = resolvedPortfolioValue;
      const portfolioValueQuality = this.resolvePortfolioValueQuality(period.endDate, facts, resolvedPortfolioValue, resolvePosition);
      const breakdown = { invested: {} as Record<string, number>, returns: {} as Record<string, number | null> };
      const valueSources = { snapshot: 0, derived: 0, invested: 0 };
      let totalReceived = 0;
      let unresolvedPerformance = false;
      for (const investment of facts.investments) {
        if (investment.accountingTreatment === 'PROTECTION_EXPENSE') continue;
        const events = confirmedEvents.filter((event) => String(event.investmentId) === String(investment.id) && new Date(event.eventDate as Date) <= period.endDate);
        if (investment.startDate && new Date(investment.startDate) > period.endDate && events.length === 0) continue;
        const snapshots = facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
        const position = resolvePosition(investment, snapshots, period.endDate, events);
        const valuation = this.resolveAnalyticsValuation(position);
        const cashFlows = {
          totalContributed: position.flows.capital,
          totalReceived: position.flows.receipts,
          hasCapitalHistory: position.flows.hasCapitalHistory,
        };
        const principal = cashFlows.totalContributed;
        totalReceived += cashFlows.totalReceived;
        const key = String(investment.assetType ?? 'OTHER');
        breakdown.invested[key] = (breakdown.invested[key] ?? 0) + principal;
        if (!cashFlows.hasCapitalHistory || valuation.value == null || position.profitLoss == null) {
          unresolvedPerformance = true;
          breakdown.returns[key] = null;
        } else if (breakdown.returns[key] !== null) {
          breakdown.returns[key] = (breakdown.returns[key] ?? 0) + position.profitLoss;
        }
        if (valuation.value == null) continue;
        if (valuation.source === 'snapshot') valueSources.snapshot += valuation.value;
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

  calculateWealthGrowth(facts: AnalyticsFacts, asOf: Date, resolvePosition: InvestmentPositionResolver): WealthGrowthBreakdown[] {
    const investments = facts.investments.filter((investment) =>
      investment.accountingTreatment !== 'PROTECTION_EXPENSE' &&
      Number.isFinite(new Date(investment.createdAt).getTime()) && new Date(investment.createdAt) <= asOf &&
      (!investment.startDate || new Date(investment.startDate) <= asOf));
    if (investments.length === 0 || new Set(investments.map((investment) => investment.currency.toUpperCase())).size !== 1) return [];
    const firstCreatedAt = new Date(Math.min(...investments.map((investment) => new Date(investment.createdAt).getTime())));
    const baseline = new Date(firstCreatedAt);
    baseline.setUTCHours(23, 59, 59, 999);
    if (baseline > asOf) baseline.setTime(asOf.getTime());
    const scopedFacts = { ...facts, investments };
    return [
      this.buildWealthGrowthPeriod('since-onboarding', 'Since Onboarding', baseline, asOf, scopedFacts, resolvePosition),
    ];
  }

  calculateRecordedWealthHistory(facts: AnalyticsFacts, dates: Date[], asOf: Date, resolvePosition: InvestmentPositionResolver) {
    const investments = facts.investments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    return dates.map((date) => {
      if (investments.some((investment) => !investment.createdAt || !Number.isFinite(new Date(investment.createdAt).getTime()))) {
        return { date: date.toISOString(), investmentWealth: null, estimated: false, onboardingCount: 0, unavailableReasons: ['Investment onboarding dates are unavailable.'] };
      }
      if (investments.length === 0) {
        return { date: date.toISOString(), investmentWealth: 0, estimated: false, onboardingCount: 0, unavailableReasons: [] as string[] };
      }
      const period = this.buildWealthGrowthPeriod('recorded-history', 'Recorded history', date, asOf, { ...facts, investments }, resolvePosition);
      const estimated = investments.some((investment) => {
        if (new Date(investment.createdAt) > date || (investment.startDate && new Date(investment.startDate) > date) ||
          (String(investment.status).toLowerCase() === 'closed' && investment.closedAt && new Date(investment.closedAt) <= date)) return false;
        const holding = { ...investment, totalInvested: 0 };
        const snapshots = facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
        const events = facts.events.filter((event) => String(event.investmentId) === String(investment.id));
        return this.resolveAnalyticsValuation(
          resolvePosition(holding, snapshots, date, events)).source !== 'snapshot';
      });
      return {
        date: date.toISOString(),
        investmentWealth: period.openingWealth,
        estimated,
        onboardingCount: investments.filter((investment) => new Date(investment.createdAt).toISOString().slice(0, 10) === date.toISOString().slice(0, 10)).length,
        unavailableReasons: period.unavailableReasons,
      };
    });
  }

  private buildWealthGrowthPeriod(
    key: string, label: string, from: Date, to: Date, facts: AnalyticsFacts,
    resolvePosition: InvestmentPositionResolver,
  ): WealthGrowthBreakdown {
    let openingWealth: number | null = 0;
    let newlyOnboardedWealth: number | null = 0;
    let currentWealth: number | null = 0;
    let contributions: number | null = 0;
    let receipts: number | null = 0;
    let estimated = false;
    const valueSources = { snapshotBackedValue: 0, estimatedValue: 0, estimatedCount: 0 };
    const reasons = new Set<string>();
    for (const investment of facts.investments) {
      if (new Date(investment.createdAt) > to || (investment.startDate && new Date(investment.startDate) > to)) continue;
      const events = facts.events.filter((event) => String(event.investmentId) === String(investment.id) &&
        String(event.status).toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate) <= to);
      const snapshots = facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
      const createdDay = new Date(investment.createdAt);
      createdDay.setUTCHours(0, 0, 0, 0);
      const entryDate = new Date(createdDay);
      entryDate.setUTCHours(23, 59, 59, 999);
      if (entryDate > to) entryDate.setTime(to.getTime());
      const historical = (investment.startDate && new Date(investment.startDate) < createdDay) ||
        events.some((event) => new Date(event.eventDate as Date) <= entryDate &&
          (event.eventSource === 'HISTORICAL_IMPORT' || event.eventType === 'OPENING_BALANCE' || event.eventType === 'OPENING_INCOME_CREDIT'));
      const alreadyTracked = new Date(investment.createdAt) <= from &&
        (!investment.startDate || new Date(investment.startDate) <= from);
      const resolveAt = (date: Date) => {
        const datedEvents = events.filter((event) => new Date(event.eventDate as Date) <= date);
        const closed = String(investment.status).toLowerCase() === 'closed';
        const verifiedClosure = investment.closedAt && investment.closingBenefitId != null &&
          events.some((event) => event.linkedBenefitId === investment.closingBenefitId &&
            (event.eventType === 'BENEFIT_RECEIPT' || event.eventType === 'WITHDRAWAL_PRINCIPAL') &&
            new Date(event.eventDate as Date) <= new Date(investment.closedAt as Date));
        if (closed && !verifiedClosure) {
          reasons.add(`${investment.name}: settlement date or evidence is missing.`);
          return null;
        }
        if (closed && investment.closedAt && new Date(investment.closedAt) <= date) return { value: 0, source: 'snapshot' as const };
        const latestSnapshot = snapshots.filter((snapshot) => snapshot.snapshotDate && new Date(snapshot.snapshotDate) <= date &&
          snapshot.marketValue != null && Number.isFinite(Number(snapshot.marketValue)) && Number(snapshot.marketValue) >= 0)
          .sort((left, right) => new Date(right.snapshotDate as Date).getTime() - new Date(left.snapshotDate as Date).getTime() || Number(right.id) - Number(left.id))[0];
        const hasSnapshot = Boolean(latestSnapshot);
        const hasCapital = datedEvents.some((event) => event.amount != null && Number.isFinite(Number(event.amount)) &&
          (event.eventType === 'CONTRIBUTION' || event.eventType === 'OPENING_BALANCE' ||
            (investment.accountingTreatment === 'INSURANCE_SAVINGS' && event.eventType === 'PREMIUM')));
        if (!hasSnapshot && !hasCapital) {
          reasons.add(`${investment.name}: dated valuation or capital history is missing.`);
          return null;
        }
        const observedThrough = latestSnapshot ? new Date(latestSnapshot.snapshotDate as Date) : null;
        observedThrough?.setUTCHours(23, 59, 59, 999);
        if (datedEvents.some((event) => ACTIVITY_EVENT_TYPES.has(event.eventType as InvestmentEventType) &&
          (event.amount == null || !Number.isFinite(Number(event.amount))) &&
          (!observedThrough || (investment.accountingTreatment === 'INVESTMENT' &&
            new Date(event.eventDate as Date) > observedThrough &&
            (event.eventType === 'CONTRIBUTION' || event.eventType === 'WITHDRAWAL_PRINCIPAL' ||
              event.eventType === 'BENEFIT_RECEIPT' || event.eventType === 'INCOME_CREDIT'))))) {
          reasons.add(`${investment.name}: recorded activity amounts are incomplete.`);
          return null;
        }
        const holding = { ...investment, totalInvested: 0 };
        const valuation = this.resolveAnalyticsValuation(
          resolvePosition(holding, snapshots, date, datedEvents));
        if (valuation.value == null) {
          reasons.add(`${investment.name}: valuation evidence is incomplete.`);
          return null;
        }
        if (valuation.source !== 'snapshot') estimated = true;
        return { value: valuation.value, source: valuation.source };
      };
      const opening = alreadyTracked ? resolveAt(from) : { value: 0, source: 'snapshot' as const };
      openingWealth = openingWealth == null || opening == null ? null : openingWealth + opening.value;
      const newlyOnboarded = !alreadyTracked && historical ? resolveAt(entryDate) : { value: 0, source: 'snapshot' as const };
      newlyOnboardedWealth = newlyOnboardedWealth == null || newlyOnboarded == null ? null : newlyOnboardedWealth + newlyOnboarded.value;
      const closing = resolveAt(to);
      currentWealth = currentWealth == null || closing == null ? null : currentWealth + closing.value;
      if (closing) {
        if (closing.source === 'snapshot') valueSources.snapshotBackedValue += closing.value;
        else {
          valueSources.estimatedValue += closing.value;
          valueSources.estimatedCount += 1;
        }
      }
      for (const event of events) {
        const date = new Date(event.eventDate as Date);
        if (date <= from || (!alreadyTracked && historical && date <= entryDate)) continue;
        const funding = event.eventType === 'CONTRIBUTION' ||
          (investment.accountingTreatment === 'INSURANCE_SAVINGS' && event.eventType === 'PREMIUM');
        const receipt = event.eventType === 'WITHDRAWAL_PRINCIPAL' || event.eventType === 'BENEFIT_RECEIPT';
        if (!funding && !receipt) continue;
        if (event.amount == null || !Number.isFinite(Number(event.amount))) {
          reasons.add(`${investment.name}: period cash activity is incomplete.`);
          if (funding) contributions = null;
          if (receipt) receipts = null;
        } else {
          if (funding && contributions != null) contributions += Number(event.amount);
          if (receipt && receipts != null) receipts += Number(event.amount);
        }
        if (funding && event.eventSource === 'HISTORICAL_IMPORT') {
          reasons.add(`${investment.name}: historical contribution timing is unresolved.`);
          contributions = null;
        }
      }
      if (events.some((event) => new Date(event.eventDate as Date) > from &&
        (event.eventType === 'OPENING_BALANCE' || event.eventType === 'OPENING_INCOME_CREDIT') &&
        (alreadyTracked || !historical || new Date(event.eventDate as Date) > entryDate))) {
        reasons.add(`${investment.name}: opening history was imported during this period.`);
        newlyOnboardedWealth = null;
      }
    }
    return {
      key, label, from: from.toISOString(), to: to.toISOString(), currency: facts.investments[0].currency.toUpperCase(),
      openingWealth, newlyOnboardedWealth, contributions, receipts, currentWealth,
      ...reconcileWealthGrowth({ openingWealth, newlyOnboardedWealth, contributions, receipts, currentWealth }),
      valueSources, estimated, historyQuality: 'partial', unavailableReasons: [...reasons],
    };
  }

  private resolveAnalyticsValuation(position: InvestmentPosition) {
    return {
      value: position.valuation.value,
      source: position.valuation.basis === 'SNAPSHOT' ? 'snapshot' as const : 'estimated' as const,
    };
  }

  private resolvePortfolioValue(periodEnd: Date, facts: AnalyticsFacts, resolvePosition: InvestmentPositionResolver): number | null {
    let value = 0;
    let hasValue = false;
    let unavailable = false;

    facts.investments.forEach((investment) => {
      if (investment.accountingTreatment === 'PROTECTION_EXPENSE') return;
      const investmentSnapshots = facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
      const investmentEvents = facts.events.filter((event) => String(event.investmentId) === String(investment.id));
      if (investment.startDate && new Date(investment.startDate) > periodEnd &&
        !investmentEvents.some((event) => String(event.status ?? '').toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate) <= periodEnd)) return;
      const resolvedValue = this.resolveAnalyticsValuation(
        resolvePosition(investment, investmentSnapshots, periodEnd, investmentEvents));
      if (resolvedValue.value == null) {
        unavailable = true;
        return;
      }
      value += resolvedValue.value;
      hasValue = true;
    });

    return hasValue && !unavailable ? value : null;
  }

  private resolvePortfolioValueQuality(
    periodEnd: Date,
    facts: AnalyticsFacts,
    resolvedValue: number | null,
    resolvePosition: InvestmentPositionResolver,
  ): AnalyticsPoint['dataQuality']['portfolioValue'] {
    if (resolvedValue === null) return 'unknown';

    const includedInvestments = facts.investments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    const valuations = includedInvestments.map((investment) => this.resolveAnalyticsValuation(
      resolvePosition(investment,
        facts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id)),
        periodEnd, facts.events.filter((event) => String(event.investmentId) === String(investment.id))),
    ));
    if (valuations.some((valuation) => valuation.source === 'estimated')) return 'derived';
    if (valuations.length > 0 && valuations.every((valuation) => valuation.source === 'snapshot')) return 'observed';

    const hasConfirmedEvent = facts.events.some(
      (event) => String(event.status ?? '').toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate).getTime() <= periodEnd.getTime(),
    );
    return hasConfirmedEvent ? 'derived' : 'carried_forward';
  }
}