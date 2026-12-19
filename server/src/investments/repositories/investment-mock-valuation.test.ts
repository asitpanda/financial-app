import { InvestmentEventType, Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  mockInvestmentEventsStore,
  mockInvestmentsStore,
  mockValuationSnapshotsStore,
  withMockFinancialTransaction,
} from '../../mockdata/financial-state';
import { mockInvestmentsData } from '../../mockdata/investments';
import { mockInvestmentEventsData } from '../../mockdata/investmentEvents';
import type { InvestmentEventRecord } from '../../investment-events/investment-event.types';
import type { ValuationSnapshotRecord } from '../../valuation-snapshots/valuation-snapshot.types';
import type { InvestmentRecord } from '../investment.types';
import { syncInvestmentDerivedValues } from './investment-valuation';
import { syncMockInvestmentDerivedValues } from './investment-mock-valuation';

const asOf = new Date('2026-03-01T12:00:00Z');
let originalInvestments: InvestmentRecord[];
let originalEvents: InvestmentEventRecord[];
let originalSnapshots: ValuationSnapshotRecord[];

function event(id: number, eventType: InvestmentEventType, amount: number | null, date = '2026-01-01'): InvestmentEventRecord {
  return {
    ...mockInvestmentEventsData[0],
    id, investmentId: 7, eventType, amount, eventDate: new Date(date), status: 'CONFIRMED',
  };
}

function snapshot(id: number, marketValue: number, date = '2026-01-01'): ValuationSnapshotRecord {
  return {
    id, userId: 1, investmentId: 7, marketValue, snapshotDate: new Date(date),
    units: null, price: null, source: 'manual', createdAt: new Date(date),
  };
}

describe('syncMockInvestmentDerivedValues', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(asOf);
    originalInvestments = structuredClone(Array.from(mockInvestmentsStore));
    originalEvents = structuredClone(Array.from(mockInvestmentEventsStore));
    originalSnapshots = structuredClone(Array.from(mockValuationSnapshotsStore));
    mockInvestmentsStore.splice(0, mockInvestmentsStore.length, {
      ...mockInvestmentsData[0], id: 7, status: 'active',
      accountingTreatment: 'INVESTMENT', accountingTreatmentOverride: null,
      totalInvested: 300, currentValue: 300,
    });
    mockInvestmentEventsStore.splice(0, mockInvestmentEventsStore.length);
    mockValuationSnapshotsStore.splice(0, mockValuationSnapshotsStore.length);
  });

  afterEach(() => {
    mockInvestmentsStore.splice(0, mockInvestmentsStore.length, ...originalInvestments);
    mockInvestmentEventsStore.splice(0, mockInvestmentEventsStore.length, ...originalEvents);
    mockValuationSnapshotsStore.splice(0, mockValuationSnapshotsStore.length, ...originalSnapshots);
    vi.useRealTimers();
  });

  it.each([
    { snapshotValue: null, currentValue: 127, source: 'manual' },
    { snapshotValue: 150, currentValue: 157, source: 'estimated' },
    { snapshotValue: 0, currentValue: 7, source: 'estimated' },
  ])('matches Prisma outputs for opening income and subsequent activity with snapshot $snapshotValue', async ({ snapshotValue, currentValue, source }) => {
    mockInvestmentEventsStore.push(
      event(1, InvestmentEventType.OPENING_BALANCE, 100),
      event(2, InvestmentEventType.OPENING_INCOME_CREDIT, 20),
      event(3, InvestmentEventType.CONTRIBUTION, 10, '2026-02-01'),
      event(4, InvestmentEventType.INCOME_CREDIT, 5, '2026-02-02'),
      event(5, InvestmentEventType.WITHDRAWAL_PRINCIPAL, 8, '2026-02-03'),
    );
    if (snapshotValue != null) mockValuationSnapshotsStore.push(snapshot(1, snapshotValue));
    const transaction = {
      investment: { findUnique: vi.fn().mockResolvedValue({ ...mockInvestmentsStore[0] }), update: vi.fn() },
      investmentEvent: {
        findMany: vi.fn().mockResolvedValue(Array.from(mockInvestmentEventsStore).reverse().map((item) => ({
          ...item, amount: item.amount == null ? null : new Prisma.Decimal(item.amount),
        }))),
      },
      valuationSnapshot: { findFirst: vi.fn().mockResolvedValue(mockValuationSnapshotsStore[0] ?? null) },
    };

    syncMockInvestmentDerivedValues(7);
    await syncInvestmentDerivedValues(transaction as never, 7);

    const expected = {
      totalInvested: 102, currentValue, currentValueSource: source,
      lastValuationAt: new Date(snapshotValue == null ? '2026-02-03' : '2026-01-01'),
    };
    expect(mockInvestmentsStore[0]).toMatchObject({ ...expected, updatedAt: asOf });
    expect(transaction.investment.update).toHaveBeenCalledWith({ where: { id: 7 }, data: expected });
  });

  it('selects the latest eligible snapshot and excludes future, unconfirmed and unrelated activity', () => {
    mockInvestmentEventsStore.push(
      event(1, InvestmentEventType.OPENING_BALANCE, 100),
      event(2, InvestmentEventType.CONTRIBUTION, 10, '2026-02-02'),
      event(3, InvestmentEventType.INCOME_CREDIT, 5, '2026-02-02'),
      event(4, InvestmentEventType.CONTRIBUTION, 1000, '2026-04-01'),
      { ...event(5, InvestmentEventType.CONTRIBUTION, 1000), status: 'PENDING' },
      { ...event(6, InvestmentEventType.CONTRIBUTION, 1000), investmentId: 8 },
    );
    mockValuationSnapshotsStore.push(
      snapshot(1, 400), snapshot(2, 200, '2026-02-01'),
      snapshot(3, 0, '2026-02-01'), snapshot(4, 900, '2026-04-01'),
      { ...snapshot(5, 800, '2026-02-28'), investmentId: 8 },
    );
    syncMockInvestmentDerivedValues(7);
    expect(mockInvestmentsStore[0]).toMatchObject({
      totalInvested: 110, currentValue: 15, currentValueSource: 'estimated',
      lastValuationAt: new Date('2026-02-01'),
    });
  });

  it.each([null, 0, 500])('uses savings-insurance funding estimates and authoritative snapshots (%s)', (snapshotValue) => {
    mockInvestmentsStore[0].accountingTreatment = 'INSURANCE_SAVINGS';
    mockInvestmentEventsStore.push(
      event(1, InvestmentEventType.PREMIUM, 1000),
      event(2, InvestmentEventType.BENEFIT_RECEIPT, 200, '2026-02-01'),
      event(3, InvestmentEventType.OPENING_INCOME_CREDIT, 50),
    );
    if (snapshotValue != null) mockValuationSnapshotsStore.push(snapshot(1, snapshotValue));
    syncMockInvestmentDerivedValues(7);
    expect(mockInvestmentsStore[0]).toMatchObject({
      totalInvested: 1000, currentValue: snapshotValue ?? 800,
      currentValueSource: snapshotValue == null ? 'manual' : 'valuation_snapshot',
    });
  });

  it('honors protection overrides instead of savings-insurance defaults', () => {
    mockInvestmentsStore[0].accountingTreatment = 'INSURANCE_SAVINGS';
    mockInvestmentsStore[0].accountingTreatmentOverride = 'PROTECTION_EXPENSE';
    mockInvestmentEventsStore.push(event(1, InvestmentEventType.PREMIUM, 1000));
    mockValuationSnapshotsStore.push(snapshot(1, 500));
    syncMockInvestmentDerivedValues(7);
    expect(mockInvestmentsStore[0]).toMatchObject({
      totalInvested: 0, currentValue: 0, currentValueSource: 'manual',
      lastValuationAt: new Date('2026-01-01'),
    });
  });

  it.each([
    { ledgerChanged: false, totalInvested: 300 },
    { ledgerChanged: true, totalInvested: 0 },
  ])('distinguishes preserved legacy principal from a cleared ledger ($ledgerChanged)', ({ ledgerChanged, totalInvested }) => {
    syncMockInvestmentDerivedValues(7, ledgerChanged);
    expect(mockInvestmentsStore[0]).toMatchObject({
      totalInvested, currentValue: totalInvested, currentValueSource: null, lastValuationAt: null,
    });
  });

  it('preserves negative net principal with a zero-floored value', () => {
    mockInvestmentEventsStore.push(event(1, InvestmentEventType.WITHDRAWAL_PRINCIPAL, 200));
    syncMockInvestmentDerivedValues(7);
    expect(mockInvestmentsStore[0]).toMatchObject({ totalInvested: -200, currentValue: 0 });
  });

  it.each(['missing', 'closed'])('leaves stores unchanged for a $0 holding', (state) => {
    if (state === 'missing') mockInvestmentsStore.splice(0, 1);
    else mockInvestmentsStore[0].status = 'CLOSED';
    const before = structuredClone(Array.from(mockInvestmentsStore));
    syncMockInvestmentDerivedValues(7);
    expect(Array.from(mockInvestmentsStore)).toEqual(before);
  });

  it.each([null, 500])('rejects incomplete amounts before changing derived fields with snapshot %s', (snapshotValue) => {
    mockInvestmentEventsStore.push(event(1, InvestmentEventType.CONTRIBUTION, null));
    if (snapshotValue != null) mockValuationSnapshotsStore.push(snapshot(1, snapshotValue));
    const before = structuredClone(mockInvestmentsStore[0]);
    expect(() => syncMockInvestmentDerivedValues(7)).toThrow('incomplete financial evidence');
    expect(mockInvestmentsStore[0]).toEqual(before);
  });

  it('allows the existing financial transaction to roll back a failed synchronization', () => {
    const before = structuredClone(mockInvestmentsStore[0]);
    expect(() => withMockFinancialTransaction(() => {
      mockInvestmentEventsStore.push(event(1, InvestmentEventType.CONTRIBUTION, null));
      mockValuationSnapshotsStore.push(snapshot(1, 500));
      syncMockInvestmentDerivedValues(7);
    })).toThrow('incomplete financial evidence');
    expect(mockInvestmentsStore[0]).toEqual(before);
    expect(mockInvestmentEventsStore).toHaveLength(0);
    expect(mockValuationSnapshotsStore).toHaveLength(0);
  });
});
