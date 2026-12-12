import type { AccountingTreatment, EventLike } from './investment.types';

export function resolveInvestmentCashTotals(
  events: EventLike[],
  treatment: AccountingTreatment,
  legacyInvested: number,
  asOf: Date,
) {
  const confirmedEvents = events.filter((event) =>
    String(event.status ?? '').toUpperCase() === 'CONFIRMED' &&
    event.eventDate && new Date(event.eventDate) <= asOf,
  );
  const cashFlows = summarizeInvestmentCashFlows(confirmedEvents, treatment);
  const hasCapitalHistory = confirmedEvents.some((event) =>
    event.eventType === 'CONTRIBUTION' ||
    event.eventType === 'OPENING_BALANCE' ||
    (treatment === 'INSURANCE_SAVINGS' && event.eventType === 'PREMIUM'),
  );
  const totalContributed = treatment === 'PROTECTION_EXPENSE' ? 0
    : hasCapitalHistory ? cashFlows.totalContributed
    : legacyInvested + (treatment === 'INVESTMENT' ? cashFlows.totalWithdrawn : 0);

  return {
    ...cashFlows,
    totalContributed,
    netFunding: totalContributed - cashFlows.totalReceived,
    hasCapitalHistory,
  };
}

export function adjustRecordedValue(
  recordedValue: number,
  snapshotDate: string | Date,
  pointDate: Date,
  events: EventLike[],
  treatment: AccountingTreatment = 'INVESTMENT',
) {
  if (treatment !== 'INVESTMENT') return { value: recordedValue, adjusted: false };

  // Date-only snapshots include all activity on their UTC calendar day.
  const observedThrough = new Date(snapshotDate);
  observedThrough.setUTCHours(23, 59, 59, 999);
  const subsequentEvents = events.filter((event) => {
    if (String(event.status ?? '').toUpperCase() !== 'CONFIRMED' || !event.eventDate) return false;
    const time = new Date(event.eventDate).getTime();
    return time > observedThrough.getTime() && time <= pointDate.getTime() &&
      (event.eventType === 'CONTRIBUTION' ||
        event.eventType === 'WITHDRAWAL_PRINCIPAL' ||
        event.eventType === 'BENEFIT_RECEIPT' ||
        event.eventType === 'INCOME_CREDIT');
  });
  const cashFlows = summarizeInvestmentCashFlows(subsequentEvents, treatment);
  return {
    value: Math.max(0, recordedValue + cashFlows.netFunding + cashFlows.retainedIncome),
    adjusted: subsequentEvents.length > 0,
  };
}

export function summarizeInvestmentCashFlows(
  events: EventLike[],
  treatment: AccountingTreatment = 'INVESTMENT',
) {
  let totalContributed = 0;
  let totalWithdrawn = 0;
  let totalBenefitsReceived = 0;
  let retainedIncome = 0;

  for (const event of events) {
    if (String(event.status ?? '').toUpperCase() !== 'CONFIRMED') continue;
    const amount = Number(event.amount ?? 0);
    switch (event.eventType) {
      case 'CONTRIBUTION':
      case 'OPENING_BALANCE':
        totalContributed += amount;
        break;
      case 'PREMIUM':
        if (treatment === 'INSURANCE_SAVINGS') totalContributed += amount;
        break;
      case 'WITHDRAWAL_PRINCIPAL':
        totalWithdrawn += amount;
        break;
      case 'BENEFIT_RECEIPT':
        totalBenefitsReceived += amount;
        break;
      case 'INCOME_CREDIT':
      case 'OPENING_INCOME_CREDIT':
        retainedIncome += amount;
        break;
    }
  }

  const totalReceived = totalWithdrawn + totalBenefitsReceived;
  return {
    totalContributed,
    totalWithdrawn,
    totalBenefitsReceived,
    totalReceived,
    retainedIncome,
    netFunding: totalContributed - totalReceived,
  };
}
