import {
  mockInvestmentEventsStore,
  mockInvestmentsStore,
  mockValuationSnapshotsStore,
} from '../../mockdata/financial-state';
import {
  adjustRecordedValue,
  summarizeInvestmentCashFlows,
} from '../investment-cash-flow';

export function syncMockInvestmentDerivedValues(
  investmentId: number,
  ledgerChanged = true,
) {
  const investment = mockInvestmentsStore.find(
    (item) => item.id === investmentId,
  );
  if (!investment || investment.status.toLowerCase() === 'closed') return;
  const treatment =
    investment.accountingTreatmentOverride ??
    investment.accountingTreatment ??
    'INVESTMENT';
  const asOf = new Date();
  const events = mockInvestmentEventsStore
    .filter(
      (event) =>
        event.investmentId === investmentId &&
        event.status === 'CONFIRMED' &&
        event.eventDate &&
        new Date(event.eventDate) <= asOf,
    )
    .sort(
      (left, right) =>
        new Date(right.eventDate).getTime() -
          new Date(left.eventDate).getTime() || right.id - left.id,
    );
  const snapshot = mockValuationSnapshotsStore
    .filter(
      (item) =>
        item.investmentId === investmentId &&
        new Date(item.snapshotDate) <= asOf,
    )
    .sort(
      (left, right) =>
        new Date(right.snapshotDate).getTime() -
          new Date(left.snapshotDate).getTime() || right.id - left.id,
    )[0];
  const cash = summarizeInvestmentCashFlows(events, treatment);
  const totalInvested =
    treatment === 'PROTECTION_EXPENSE'
      ? 0
      : !events.length && !ledgerChanged
        ? investment.totalInvested
        : treatment === 'INSURANCE_SAVINGS'
          ? cash.totalContributed
          : cash.totalContributed - cash.totalWithdrawn;
  const fallbackValue =
    treatment === 'INVESTMENT'
      ? Math.max(
          0,
          totalInvested + cash.retainedIncome - cash.totalBenefitsReceived,
        )
      : 0;
  const value = snapshot
    ? adjustRecordedValue(
        snapshot.marketValue,
        snapshot.snapshotDate,
        asOf,
        events,
        treatment,
      )
    : null;
  investment.totalInvested = totalInvested;
  investment.currentValue =
    treatment === 'PROTECTION_EXPENSE' ? 0 : (value?.value ?? fallbackValue);
  investment.currentValueSource =
    snapshot && treatment !== 'PROTECTION_EXPENSE'
      ? value?.adjusted
        ? 'estimated'
        : 'valuation_snapshot'
      : events.length
        ? 'manual'
        : null;
  investment.lastValuationAt =
    snapshot?.snapshotDate ?? events[0]?.eventDate ?? null;
  investment.updatedAt = new Date();
}
