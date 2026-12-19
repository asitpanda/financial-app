import type { AccountingTreatment } from '../investment.types';

export type CalculationEvent = {
  eventType?: string | null;
  status?: string | null;
  eventDate?: string | Date | null;
  amount?: number | string | null;
};

export type CalculationSnapshot = {
  id?: string | number;
  snapshotDate?: string | Date | null;
  marketValue?: number | string | null;
};

export type CalculationHolding = {
  accountingTreatment?: AccountingTreatment | null;
  status?: string | null;
  closedAt?: string | Date | null;
  // Settlement evidence is verified by the caller (closing benefit linked to a receipt event).
  settlementVerified?: boolean;
  // Legacy net capital, used only when no capital event exists.
  legacyNetInvested?: number | null;
  // A full ledger read can establish an empty (zero-funded) position.
  capitalHistoryComplete?: boolean;
};

export type CalculationFacts = {
  holding: CalculationHolding;
  events: CalculationEvent[];
  snapshots: CalculationSnapshot[];
};

export type ValuationBasis =
  | 'SNAPSHOT'
  | 'SNAPSHOT_ADJUSTED'
  | 'EVENT_ESTIMATE'
  | 'SETTLED_ZERO'
  | 'EXCLUDED'
  | 'UNAVAILABLE';

export type ValuationQuality = 'observed' | 'estimated' | 'unavailable';

export type UnavailableReason =
  | 'INCOMPLETE_EVENT_AMOUNTS'
  | 'NO_VALUATION_EVIDENCE';

export type InvestmentFlows = {
  capital: number;
  openingCapital: number;
  contributions: number;
  openingIncome: number;
  incomeCredits: number;
  retainedIncome: number;
  withdrawals: number;
  benefitReceipts: number;
  receipts: number;
  hasCapitalHistory: boolean;
  incompleteAmountCount: number;
};

export type InvestmentValuation = {
  value: number | null;
  basis: ValuationBasis;
  quality: ValuationQuality;
  snapshotDate: Date | null;
  reasons: UnavailableReason[];
};

export type InvestmentPosition = {
  flows: InvestmentFlows;
  netInvested: number;
  valuation: InvestmentValuation;
  profitLoss: number | null;
  returnPercentage: number | null;
};

const MAX_TIME = 8.64e15;

/**
 * Single authority for per-holding financial meaning: one holding, one reporting date.
 * Pure by design: no persistence, no clock, no aggregation. Callers load facts,
 * pass `asOf`, and layer aggregation or presentation on top of the results.
 */
export class InvestmentCalculationEngine {
  // Treatment policy: how each accounting treatment participates in capital and value.
  private static readonly TREATMENT_POLICY: Record<AccountingTreatment, {
    premiumIsCapital: boolean;
    estimateIncludesRetainedIncome: boolean;
    snapshotAdjustedByLaterActivity: boolean;
    participatesInWealth: boolean;
  }> = {
    INVESTMENT: {
      premiumIsCapital: false,
      estimateIncludesRetainedIncome: true,
      snapshotAdjustedByLaterActivity: true,
      participatesInWealth: true,
    },
    INSURANCE_SAVINGS: {
      premiumIsCapital: true,
      estimateIncludesRetainedIncome: false,
      snapshotAdjustedByLaterActivity: false,
      participatesInWealth: true,
    },
    PROTECTION_EXPENSE: {
      premiumIsCapital: false,
      estimateIncludesRetainedIncome: false,
      snapshotAdjustedByLaterActivity: false,
      participatesInWealth: false,
    },
  };

  private static readonly SUBSEQUENT_TYPES = new Set([
    'CONTRIBUTION',
    'WITHDRAWAL_PRINCIPAL',
    'BENEFIT_RECEIPT',
    'INCOME_CREDIT',
  ]);

  /** Classifies confirmed events up to `asOf` into capital, retained income and receipts. */
  classifyFlows(
    events: CalculationEvent[],
    treatment: AccountingTreatment,
    asOf: Date,
    legacyNetInvested?: number | null,
    capitalHistoryComplete = false,
  ): InvestmentFlows {
    const policy = this.policy(treatment);
    const flows = this.sumEvents(this.confirmedEvents(events, asOf), policy.premiumIsCapital);
    const capital = treatment === 'PROTECTION_EXPENSE' ? 0
      : flows.hasCapitalHistory
        ? flows.capital
        : Number(legacyNetInvested ?? 0) + (treatment === 'INVESTMENT' && !capitalHistoryComplete ? flows.withdrawals : 0);
    return { ...flows, capital };
  }

  resolveValuation(facts: CalculationFacts, asOf: Date): InvestmentValuation {
    const treatment = this.treatmentOf(facts.holding);
    const policy = this.policy(treatment);
    if (!policy.participatesInWealth) {
      return this.valuation(0, 'EXCLUDED', 'estimated');
    }
    if (this.isSettled(facts.holding, asOf)) {
      return this.valuation(0, 'SETTLED_ZERO', 'estimated');
    }

    const snapshot = this.latestEligibleSnapshot(facts.snapshots, asOf);
    if (snapshot) return this.valueFromSnapshot(snapshot, facts.events, treatment, asOf);

    const confirmed = this.confirmedEvents(facts.events, asOf);
    const flows = this.sumEvents(confirmed, policy.premiumIsCapital);
    const legacy = Number(facts.holding.legacyNetInvested ?? 0);
    if (flows.incompleteAmountCount > 0) {
      return this.unavailable('INCOMPLETE_EVENT_AMOUNTS');
    }
    if (!flows.hasCapitalHistory && legacy === 0 && confirmed.length === 0 && !facts.holding.capitalHistoryComplete) {
      return this.unavailable('NO_VALUATION_EVIDENCE');
    }

    const capital = flows.hasCapitalHistory ? flows.capital
      : legacy + (treatment === 'INVESTMENT' && !facts.holding.capitalHistoryComplete ? flows.withdrawals : 0);
    const retained = policy.estimateIncludesRetainedIncome ? flows.retainedIncome : 0;
    return this.valuation(Math.max(0, capital + retained - flows.receipts), 'EVENT_ESTIMATE', 'estimated');
  }

  resolvePosition(facts: CalculationFacts, asOf: Date): InvestmentPosition {
    const treatment = this.treatmentOf(facts.holding);
    const flows = this.classifyFlows(facts.events, treatment, asOf, facts.holding.legacyNetInvested, facts.holding.capitalHistoryComplete);
    const valuation = this.resolveValuation(facts, asOf);
    const settledWithoutEvidence = this.isClosed(facts.holding) && !facts.holding.settlementVerified;
    const profitLoss = valuation.value == null || treatment === 'PROTECTION_EXPENSE' ||
      !flows.hasCapitalHistory || flows.incompleteAmountCount > 0 || settledWithoutEvidence
      ? null
      : valuation.value + flows.receipts - flows.capital;
    return {
      flows,
      netInvested: treatment === 'PROTECTION_EXPENSE' ? 0
        : treatment === 'INSURANCE_SAVINGS' ? flows.capital : flows.capital - flows.withdrawals,
      valuation,
      profitLoss,
      returnPercentage: profitLoss != null && flows.capital > 0 ? profitLoss / flows.capital * 100 : null,
    };
  }

  /** Dated positions for history charts; each date is resolved independently from facts. */
  resolveSeries(facts: CalculationFacts, dates: Date[]): Array<{ date: Date; position: InvestmentPosition }> {
    return dates.map((date) => ({ date, position: this.resolvePosition(facts, date) }));
  }

  private valueFromSnapshot(
    snapshot: { date: Date; value: number },
    events: CalculationEvent[],
    treatment: AccountingTreatment,
    asOf: Date,
  ): InvestmentValuation {
    const policy = this.policy(treatment);
    const observed = { ...this.valuation(snapshot.value, 'SNAPSHOT', 'observed'), snapshotDate: snapshot.date };
    if (!policy.snapshotAdjustedByLaterActivity) return observed;

    // A dated snapshot covers its whole UTC day; opening imports never apply after an observation.
    const observedThrough = new Date(snapshot.date);
    observedThrough.setUTCHours(23, 59, 59, 999);
    const later = this.confirmedEvents(events, asOf).filter((event) =>
      this.timeOf(event.eventDate) > observedThrough.getTime() &&
      InvestmentCalculationEngine.SUBSEQUENT_TYPES.has(String(event.eventType)));
    if (later.length === 0) return observed;

    const flows = this.sumEvents(later, policy.premiumIsCapital);
    if (flows.incompleteAmountCount > 0) {
      return { ...this.unavailable('INCOMPLETE_EVENT_AMOUNTS'), snapshotDate: snapshot.date };
    }
    const value = Math.max(0, snapshot.value + flows.contributions - flows.receipts + flows.retainedIncome);
    return { ...this.valuation(value, 'SNAPSHOT_ADJUSTED', 'estimated'), snapshotDate: snapshot.date };
  }

  private sumEvents(events: CalculationEvent[], premiumIsCapital: boolean) {
    let openingCapital = 0;
    let contributions = 0;
    let openingIncome = 0;
    let incomeCredits = 0;
    let withdrawals = 0;
    let benefitReceipts = 0;
    let incompleteAmountCount = 0;
    let hasCapitalHistory = false;

    for (const event of events) {
      const type = String(event.eventType ?? '');
      if (type === 'PREMIUM' && !premiumIsCapital) continue;
      if (!InvestmentCalculationEngine.VALUE_TYPES.has(type)) continue;
      const amount = this.amountOf(event.amount);
      if (amount == null) {
        incompleteAmountCount += 1;
        continue;
      }
      switch (type) {
        case 'OPENING_BALANCE': openingCapital += amount; hasCapitalHistory = true; break;
        case 'CONTRIBUTION':
        case 'PREMIUM': contributions += amount; hasCapitalHistory = true; break;
        case 'OPENING_INCOME_CREDIT': openingIncome += amount; break;
        case 'INCOME_CREDIT': incomeCredits += amount; break;
        case 'WITHDRAWAL_PRINCIPAL': withdrawals += amount; break;
        case 'BENEFIT_RECEIPT': benefitReceipts += amount; break;
      }
    }

    return {
      capital: openingCapital + contributions,
      openingCapital,
      contributions,
      openingIncome,
      incomeCredits,
      retainedIncome: openingIncome + incomeCredits,
      withdrawals,
      benefitReceipts,
      receipts: withdrawals + benefitReceipts,
      hasCapitalHistory,
      incompleteAmountCount,
    };
  }

  private static readonly VALUE_TYPES = new Set([
    'OPENING_BALANCE',
    'CONTRIBUTION',
    'PREMIUM',
    'OPENING_INCOME_CREDIT',
    'INCOME_CREDIT',
    'WITHDRAWAL_PRINCIPAL',
    'BENEFIT_RECEIPT',
  ]);

  private confirmedEvents(events: CalculationEvent[], asOf: Date) {
    return events.filter((event) =>
      String(event.status ?? '').toUpperCase() === 'CONFIRMED' &&
      this.timeOf(event.eventDate) <= asOf.getTime());
  }

  private latestEligibleSnapshot(snapshots: CalculationSnapshot[], asOf: Date) {
    const eligible = snapshots
      .map((snapshot) => ({
        id: Number(snapshot.id ?? 0),
        time: this.timeOf(snapshot.snapshotDate),
        value: snapshot.marketValue == null ? NaN : Number(snapshot.marketValue),
      }))
      .filter((snapshot) => snapshot.time <= asOf.getTime() && Number.isFinite(snapshot.value) && snapshot.value >= 0)
      .sort((left, right) => right.time - left.time || right.id - left.id)[0];
    return eligible ? { date: new Date(eligible.time), value: eligible.value } : null;
  }

  private isClosed(holding: CalculationHolding) {
    return String(holding.status ?? '').toLowerCase() === 'closed';
  }

  private isSettled(holding: CalculationHolding, asOf: Date) {
    return this.isClosed(holding) &&
      (!holding.closedAt || this.timeOf(holding.closedAt) <= asOf.getTime());
  }

  private treatmentOf(holding: CalculationHolding): AccountingTreatment {
    return holding.accountingTreatment ?? 'INVESTMENT';
  }

  private policy(treatment: AccountingTreatment) {
    return InvestmentCalculationEngine.TREATMENT_POLICY[treatment];
  }

  private amountOf(value: number | string | null | undefined) {
    if (value == null || value === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
  }

  // Missing or invalid dates sort after every reporting date, so they are never counted.
  private timeOf(value: string | Date | null | undefined) {
    if (value == null) return MAX_TIME;
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : MAX_TIME;
  }

  private valuation(value: number, basis: ValuationBasis, quality: ValuationQuality): InvestmentValuation {
    return { value, basis, quality, snapshotDate: null, reasons: [] };
  }

  private unavailable(reason: UnavailableReason): InvestmentValuation {
    return { value: null, basis: 'UNAVAILABLE', quality: 'unavailable', snapshotDate: null, reasons: [reason] };
  }
}
