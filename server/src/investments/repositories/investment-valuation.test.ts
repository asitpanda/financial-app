import { InvestmentEventType, Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { syncInvestmentDerivedValues } from './investment-valuation';

function createTransaction(investment: Record<string, unknown> | null = { status: 'active' }) {
  return {
    investment: { findUnique: vi.fn().mockResolvedValue(investment), update: vi.fn() },
    investmentEvent: { findMany: vi.fn().mockResolvedValue([]) },
    valuationSnapshot: { findFirst: vi.fn().mockResolvedValue(null) },
  };
}

function event(eventType: InvestmentEventType, amount: number | null, date = '2026-01-01') {
  return {
    eventType, amount: amount == null ? null : new Prisma.Decimal(amount),
    status: 'CONFIRMED', eventDate: new Date(date),
  };
}

describe('syncInvestmentDerivedValues', () => {
  it.each([
    { snapshotValue: null, value: 127, source: 'manual' },
    { snapshotValue: 150, value: 157, source: 'estimated' },
    { snapshotValue: 0, value: 7, source: 'estimated' },
  ])('persists engine-derived principal and value with snapshot $snapshotValue', async ({ snapshotValue, value, source }) => {
    const transaction = createTransaction({ status: 'active', accountingTreatmentOverride: 'INVESTMENT' });
    transaction.investmentEvent.findMany.mockResolvedValue([
      event(InvestmentEventType.WITHDRAWAL_PRINCIPAL, 8, '2026-02-03'),
      event(InvestmentEventType.INCOME_CREDIT, 5, '2026-02-02'),
      event(InvestmentEventType.CONTRIBUTION, 10, '2026-02-01'),
      event(InvestmentEventType.OPENING_INCOME_CREDIT, 20),
      event(InvestmentEventType.OPENING_BALANCE, 100),
    ]);
    if (snapshotValue != null) {
      transaction.valuationSnapshot.findFirst.mockResolvedValue({
        id: 1, snapshotDate: new Date('2026-01-01'), marketValue: snapshotValue,
      });
    }

    await syncInvestmentDerivedValues(transaction as never, 7);

    expect(transaction.investmentEvent.findMany).toHaveBeenCalledWith({
      where: { investmentId: 7, status: 'CONFIRMED', eventDate: { lte: expect.any(Date) } },
      orderBy: [{ eventDate: 'desc' }, { id: 'desc' }],
      select: { eventType: true, eventDate: true, status: true, amount: true },
    });
    expect(transaction.valuationSnapshot.findFirst).toHaveBeenCalledWith({
      where: { investmentId: 7, snapshotDate: { lte: expect.any(Date) } },
      orderBy: [{ snapshotDate: 'desc' }, { id: 'desc' }],
    });
    expect(transaction.investment.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: {
        totalInvested: 102, currentValue: value, currentValueSource: source,
        lastValuationAt: new Date(snapshotValue == null ? '2026-02-03' : '2026-01-01'),
      },
    });
  });

  it.each([null, 0, 500])('uses savings-insurance engine estimates and observed policy values (%s)', async (snapshotValue) => {
    const transaction = createTransaction({
      status: 'active', assetCategoryRef: { accountingTreatment: 'INSURANCE_SAVINGS' },
      assetTypeRef: { accountingTreatment: 'INVESTMENT' },
    });
    transaction.investmentEvent.findMany.mockResolvedValue([
      event(InvestmentEventType.PREMIUM, 1000),
      event(InvestmentEventType.BENEFIT_RECEIPT, 200),
    ]);
    if (snapshotValue != null) {
      transaction.valuationSnapshot.findFirst.mockResolvedValue({
        snapshotDate: new Date('2026-01-01'), marketValue: snapshotValue,
      });
    }
    await syncInvestmentDerivedValues(transaction as never, 7);
    expect(transaction.investment.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: expect.objectContaining({
        totalInvested: 1000, currentValue: snapshotValue ?? 800,
        currentValueSource: snapshotValue == null ? 'manual' : 'valuation_snapshot',
      }),
    });
  });

  it('excludes protection wealth even with a snapshot and premiums', async () => {
    const transaction = createTransaction({
      status: 'active', accountingTreatmentOverride: 'PROTECTION_EXPENSE',
      assetCategoryRef: { accountingTreatment: 'INSURANCE_SAVINGS' },
    });
    transaction.investmentEvent.findMany.mockResolvedValue([event(InvestmentEventType.PREMIUM, 1000)]);
    transaction.valuationSnapshot.findFirst.mockResolvedValue({ snapshotDate: new Date('2026-01-01'), marketValue: 500 });
    await syncInvestmentDerivedValues(transaction as never, 7);
    expect(transaction.investment.update).toHaveBeenCalledWith({
      where: { id: 7 }, data: expect.objectContaining({ totalInvested: 0, currentValue: 0, currentValueSource: 'manual' }),
    });
  });

  it.each([null, { status: 'CLOSED' }])('does not read or mutate financial facts for missing or closed holdings (%j)', async (investment) => {
    const transaction = createTransaction(investment);
    await syncInvestmentDerivedValues(transaction as never, 7);
    expect(transaction.investmentEvent.findMany).not.toHaveBeenCalled();
    expect(transaction.investment.update).not.toHaveBeenCalled();
  });

  it.each([
    { ledgerChanged: false, totalInvested: 300 },
    { ledgerChanged: true, totalInvested: 0 },
  ])('distinguishes an unchanged legacy balance from a cleared ledger ($ledgerChanged)', async ({ ledgerChanged, totalInvested }) => {
    const transaction = createTransaction({ status: 'active', totalInvested: 300 });
    await syncInvestmentDerivedValues(transaction as never, 7, ledgerChanged);
    expect(transaction.investment.update).toHaveBeenCalledWith({
      where: { id: 7 }, data: { totalInvested, currentValue: totalInvested, currentValueSource: null, lastValuationAt: null },
    });
  });

  it('rejects incomplete capital before writing even when a valid snapshot exists', async () => {
    const transaction = createTransaction({ status: 'active' });
    transaction.investmentEvent.findMany.mockResolvedValue([event(InvestmentEventType.CONTRIBUTION, null)]);
    transaction.valuationSnapshot.findFirst.mockResolvedValue({ snapshotDate: new Date('2026-01-01'), marketValue: 500 });
    await expect(syncInvestmentDerivedValues(transaction as never, 7)).rejects.toThrow('incomplete financial evidence');
    expect(transaction.investment.update).not.toHaveBeenCalled();
  });

  it('keeps negative net principal after the last capital event is removed', async () => {
    const transaction = createTransaction({ status: 'active', totalInvested: 100 });
    transaction.investmentEvent.findMany.mockResolvedValue([event(InvestmentEventType.WITHDRAWAL_PRINCIPAL, 200)]);
    await syncInvestmentDerivedValues(transaction as never, 7);
    expect(transaction.investment.update).toHaveBeenCalledWith({
      where: { id: 7 }, data: expect.objectContaining({ totalInvested: -200, currentValue: 0 }),
    });
  });

  it('propagates datasource errors without updating derived balances', async () => {
    const transaction = createTransaction();
    const error = new Error('Ledger unavailable');
    transaction.investmentEvent.findMany.mockRejectedValue(error);
    await expect(syncInvestmentDerivedValues(transaction as never, 7)).rejects.toBe(error);
    expect(transaction.investment.update).not.toHaveBeenCalled();
  });
});
