import {
  mockInvestmentEventsStore,
  mockInvestmentsStore,
  mockValuationSnapshotsStore,
} from '../../mockdata/financial-state';
import { BadRequestException } from '@nestjs/common';
import { InvestmentCalculationEngine } from '../calculation/investment-calculation.engine';

const calculationEngine = new InvestmentCalculationEngine();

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
  const position = calculationEngine.resolvePosition({
    holding: {
      accountingTreatment: treatment,
      status: investment.status,
      legacyNetInvested: events.length === 0 && !ledgerChanged ? investment.totalInvested : 0,
      capitalHistoryComplete: true,
    },
    events,
    snapshots: snapshot ? [snapshot] : [],
  }, asOf);
  if (position.valuation.value == null || position.flows.incompleteAmountCount > 0) {
    throw new BadRequestException(`Investment ${investmentId}: derived values cannot be synchronized from incomplete financial evidence.`);
  }
  const snapshotBacked = position.valuation.basis === 'SNAPSHOT' || position.valuation.basis === 'SNAPSHOT_ADJUSTED';

  investment.totalInvested = position.netInvested;
  investment.currentValue = position.valuation.value;
  investment.currentValueSource = snapshotBacked
    ? position.valuation.basis === 'SNAPSHOT_ADJUSTED' ? 'estimated' : 'valuation_snapshot'
    : events.length ? 'manual' : null;
  investment.lastValuationAt =
    position.valuation.snapshotDate ?? events[0]?.eventDate ?? null;
  investment.updatedAt = asOf;
}
