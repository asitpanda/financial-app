import { describe, expect, it } from 'vitest';
import { calculateFinancialMovement, getAccountCashMovement, sumCashAmounts } from './financial-movement';
import type { TransactionRecord } from './transaction.types';

describe('financial-movement', () => {
  const accounts = [{ id: 1, currency: 'INR' }, { id: 2, currency: 'INR' }];
  const asOf = new Date('2026-12-13T12:00:00Z');
  const rows = (values: object[]) => values.map((value) => ({ date: new Date('2026-12-01'), ...value })) as TransactionRecord[];

  describe('sumCashAmounts', () => {
    it('sums decimal cash exactly while preserving unavailable inputs and known empty balances', () => {
      expect(sumCashAmounts([0.1, 0.2])).toBe(0.3);
      expect(sumCashAmounts([0.3, -0.5])).toBe(-0.2);
      expect(sumCashAmounts([])).toBe(0);
      expect(sumCashAmounts([1, null])).toBeNull();
      expect(sumCashAmounts([Infinity])).toBeNull();
    });
  });

  describe('calculateFinancialMovement', () => {
    it('excludes non-cash opening evidence and recognizes legacy withdrawals and insurance cash only once', () => {
      const result = calculateFinancialMovement(rows([
        { type: 'INVESTMENT', amount: null, date: null, sourceAccountId: 1, investmentEventType: 'OPENING_BALANCE' },
        { type: 'INCOME', amount: 0.1, destinationAccountId: 1, investmentEventType: 'WITHDRAWAL_PRINCIPAL' },
        { type: 'INVESTMENT', amount: 0.2, destinationAccountId: 1, investmentEventType: 'BENEFIT_RECEIPT', investmentAccountingTreatment: 'INSURANCE_SAVINGS' },
        { type: 'INVESTMENT', amount: 0.1, sourceAccountId: 1, investmentEventType: 'PREMIUM' },
      ]), accounts, asOf).thisMonth;
      expect(result).toMatchObject({ income: 0, investmentReceipts: 0.3, investmentContributions: 0.1, netCashMovement: 0.2, count: 3 });
    });

    it('separates funding, withdrawals and transfers from ordinary cash flows across the full ledger', () => {
      const result = calculateFinancialMovement(rows([
        { type: 'INCOME', amount: 1000, destinationAccountId: 1 },
        { type: 'EXPENSE', amount: 200, sourceAccountId: 1 },
        { type: 'INVESTMENT', amount: 300, sourceAccountId: 1 },
        { type: 'INVESTMENT', amount: 50, destinationAccountId: 1 },
        { type: 'TRANSFER', amount: 700, sourceAccountId: 1, destinationAccountId: 2 },
      ]), accounts, asOf);
      expect(result.thisMonth).toMatchObject({ income: 1000, expense: 200, investmentContributions: 300,
        investmentReceipts: 50, internalTransfers: 700, netCashMovement: 550, count: 5, currency: 'INR', unavailableReason: '' });
      expect(result.all.netCashMovement).toBe(550);
    });

    it('uses reporting-timezone boundaries across year rollover and excludes future activity', () => {
      const now = new Date('2026-01-13T12:00:00Z');
      const result = calculateFinancialMovement(rows([
        { type: 'INCOME', amount: 0, destinationAccountId: 1, date: new Date('2025-11-30T18:30:00Z') },
        { type: 'INCOME', amount: 5, destinationAccountId: 1, date: new Date('2025-12-31T18:29:59.999Z') },
        { type: 'INCOME', amount: 10, destinationAccountId: 1, date: new Date('2025-12-31T18:30:00Z') },
        { type: 'INCOME', amount: 20, destinationAccountId: 1, date: now },
        { type: 'INCOME', amount: 999, destinationAccountId: 1, date: new Date(now.getTime() + 1) },
      ]), accounts, now);
      expect(result.lastMonth).toMatchObject({ month: '2025-12', income: 5, count: 2,
        from: '2025-11-30T18:30:00.000Z', to: '2025-12-31T18:29:59.999Z' });
      expect(result.thisMonth).toMatchObject({ income: 30, count: 2, from: '2025-12-31T18:30:00.000Z', to: now.toISOString() });
      expect(result.all).toMatchObject({ income: 35, count: 4, from: null });
    });

    it.each([
      { type: 'INCOME', amount: null, destinationAccountId: 1 },
      { type: 'INCOME', amount: -1, destinationAccountId: 1 },
      { type: 'INCOME', amount: NaN, destinationAccountId: 1 },
      { type: 'INCOME', amount: 10, destinationAccountId: 99 },
      { type: 'INCOME', amount: 10 },
      { type: 'INCOME', amount: 10, destinationAccountId: 1, date: null },
      { type: 'INCOME', amount: 10, destinationAccountId: 1, date: new Date('invalid') },
      { type: 'EXPENSE', amount: 10, destinationAccountId: 1 },
      { type: 'TRANSFER', amount: 10, sourceAccountId: 1 },
      { type: 'INVESTMENT', amount: 10, sourceAccountId: 1, destinationAccountId: 2 },
    ])('leaves unverifiable or unsupported recorded activity unavailable: %j', (transaction) => {
      const result = calculateFinancialMovement(rows([transaction]), accounts, asOf).thisMonth;
      expect(result.netCashMovement).toBeNull();
      expect(result.income).toBeNull();
      expect(result.unavailableReason).not.toBe('');
    });

    it('requires currency evidence for every linked account and does not convert transfers', () => {
      const transaction = rows([{ type: 'TRANSFER', amount: 10, sourceAccountId: 1, destinationAccountId: 2 }]);
      expect(calculateFinancialMovement(transaction, [{ id: 1, currency: 'INR' }, { id: 2, currency: 'USD' }], asOf).all)
        .toMatchObject({ netCashMovement: null, currency: null, count: 1 });
      expect(calculateFinancialMovement(transaction, [{ id: 1, currency: '' }, accounts[1]], asOf).all.netCashMovement).toBeNull();
    });

    it('preserves empty and zero activity, and does not invalidate a different period for an out-of-period amount', () => {
      expect(calculateFinancialMovement([], accounts, asOf).thisMonth).toMatchObject({ count: 0, netCashMovement: 0, currency: null, unavailableReason: '' });
      expect(calculateFinancialMovement(rows([{ type: 'INCOME', amount: 0, destinationAccountId: 1 }]), accounts, asOf).all)
        .toMatchObject({ income: 0, netCashMovement: 0, count: 1 });
      const result = calculateFinancialMovement(rows([{ type: 'INCOME', amount: null, destinationAccountId: 1, date: new Date('2026-11-01') }]), accounts, asOf);
      expect(result.thisMonth.netCashMovement).toBe(0);
      expect(result.lastMonth.netCashMovement).toBeNull();
    });
  });

  describe('getAccountCashMovement', () => {
    it('uses the same debit and credit rules for account ledgers and reporting', () => {
      const transaction = rows([{ type: 'TRANSFER', amount: 25, sourceAccountId: 1, destinationAccountId: 2 }])[0];
      expect(getAccountCashMovement(transaction, 1)).toEqual({ debitAmount: 25, creditAmount: 0 });
      expect(getAccountCashMovement(transaction, 2)).toEqual({ debitAmount: 0, creditAmount: 25 });
      expect(getAccountCashMovement(transaction, 3)).toEqual({ debitAmount: 0, creditAmount: 0 });
    });
  });
});
