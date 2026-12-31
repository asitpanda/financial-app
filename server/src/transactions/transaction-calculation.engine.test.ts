import { describe, expect, it } from 'vitest';
import { TransactionCalculationEngine, type CashAccount, type CashTransaction } from './transaction-calculation.engine';
import { resolveTransactionPeriod } from './transaction-reporting-period';
import { TransactionMockRepository } from './repositories/transaction.mock.repository';
import { TransactionPrismaRepository } from './repositories/transaction.prisma.repository';
import { mockTransactionsStore } from '../mockdata/transactions';
import { mockInvestmentEventsStore, mockInvestmentsStore } from '../mockdata/financial-state';
import type { PrismaService } from '../database/prisma.service';
import type { TransactionRecord } from './transaction.types';

const accounts: CashAccount[] = [
  { id: 1, displayName: 'HDFC', currency: 'INR', openingBalance: 1000, createdAt: new Date('2025-01-01') },
  { id: 2, displayName: 'ICICI', currency: 'INR', openingBalance: 500, createdAt: new Date('2025-01-01') },
];
const asOf = new Date('2026-12-29T12:00:00Z');
const range = resolveTransactionPeriod({ period: 'thisMonth' }, asOf);
const tx = (id: number, type: TransactionRecord['type'], amount: number, sourceAccountId: number | null, destinationAccountId: number | null,
  overrides: Partial<CashTransaction> = {}): CashTransaction => ({
  id, type, amount, sourceAccountId, destinationAccountId, date: new Date('2026-12-10T12:00:00Z'), ...overrides,
});
const transactions = [
  tx(1, 'INCOME', 1000, null, 1),
  tx(2, 'EXPENSE', 200, 1, null),
  tx(3, 'INVESTMENT', 300, 1, null, { investmentEventType: 'CONTRIBUTION' }),
  tx(4, 'INCOME', 50, null, 1, { investmentEventType: 'WITHDRAWAL_PRINCIPAL' }),
  tx(5, 'INVESTMENT', 40, 1, null, { investmentEventType: 'PREMIUM' }),
  tx(6, 'INVESTMENT', 60, null, 1, { investmentEventType: 'BENEFIT_RECEIPT', investmentAccountingTreatment: 'INSURANCE_SAVINGS' }),
  tx(7, 'TRANSFER', 100, 1, 2),
];

describe('TransactionCalculationEngine', () => {
  describe('report', () => {
    it('produces identical classifications, reports and row balances from Prisma and Mock adapter facts', async () => {
      const owner = 777001;
      const saved = [Array.from(mockTransactionsStore), Array.from(mockInvestmentsStore), Array.from(mockInvestmentEventsStore)] as const;
      const rows: TransactionRecord[] = transactions.map((row) => ({
        ...mockTransactionsStore[0], ...row, id: owner + row.id, type: row.type as TransactionRecord['type'], userId: owner,
      }));
      const investment = { ...mockInvestmentsStore[0], id: owner, userId: owner,
        accountingTreatment: 'INSURANCE_SAVINGS' as const, accountingTreatmentOverride: 'INSURANCE_SAVINGS' as const };
      try {
        mockTransactionsStore.push(...rows);
        mockInvestmentsStore.push(investment);
        mockInvestmentEventsStore.push({
          ...mockInvestmentEventsStore[0], id: owner, investmentId: owner, linkedTransactionId: owner + 5, eventType: 'PREMIUM',
        });
        const prisma = new TransactionPrismaRepository({
          transaction: { findMany: async () => rows.map((row) => ({
            ...row,
            linkedInvestmentEvents: row.id === owner + 5 ? [{ eventType: 'PREMIUM', investment: {
              id: investment.id, name: investment.name, institutionName: investment.institutionName,
              accountingTreatmentOverride: 'INSURANCE_SAVINGS', assetCategoryRef: null, assetTypeRef: null,
            } }] : [],
          })) },
        } as unknown as PrismaService);
        const mockFacts = await new TransactionMockRepository().findAll(owner);
        const prismaFacts = await prisma.findAll(owner);
        const mock = new TransactionCalculationEngine(accounts, mockFacts);
        const database = new TransactionCalculationEngine(accounts, prismaFacts);
        expect(mock.report(range)).toEqual(database.report(range));
        expect(mock.report(range, 1)).toEqual(database.report(range, 1));
        expect(mock.resolveRow(owner + 5).financialClassification).toBe('INSURANCE_PREMIUM');
        expect(mock.resolveRow(owner + 7)).toEqual(database.resolveRow(owner + 7));
      } finally {
        mockTransactionsStore.splice(0, mockTransactionsStore.length, ...saved[0]);
        mockInvestmentsStore.splice(0, mockInvestmentsStore.length, ...saved[1]);
        mockInvestmentEventsStore.splice(0, mockInvestmentEventsStore.length, ...saved[2]);
      }
    });

    it('reconciles consolidated balances, grouped flows and classifications without double-counting investment activity', () => {
      const report = new TransactionCalculationEngine(accounts, transactions).report(range);
      expect(report.kpis).toEqual({ openingBalance: 1500, moneyIn: 1110, moneyOut: 540, closingBalance: 2070 });
      expect(report.netCashMovement).toBe(570);
      expect(report.kpis.openingBalance! + report.kpis.moneyIn! - report.kpis.moneyOut!).toBe(report.kpis.closingBalance);
      expect(report.cashFlowTrend.reduce((sum, point) => sum + point.moneyIn!, 0)).toBe(report.kpis.moneyIn);
      expect(report.cashFlowTrend.reduce((sum, point) => sum + point.moneyOut!, 0)).toBe(report.kpis.moneyOut);
      expect(report.cashBalanceTrend.at(-1)?.balance).toBe(report.kpis.closingBalance);
      expect(report.financialMovementBreakdown.moneyIn.map((row) => row.amount)).toEqual([1000, 50, 60]);
      expect(report.financialMovementBreakdown.moneyOut.map((row) => row.amount)).toEqual([300, 40, 200]);
      expect(report.financialMovementBreakdown.moneyIn.reduce((sum, row) => sum + row.percentage!, 0)).toBeCloseTo(100);
      expect(report.context).toMatchObject({ currency: 'INR', multiCurrency: false, unavailableReasons: [] });
    });

    it('includes transfer debits and credits only for the selected account', () => {
      const engine = new TransactionCalculationEngine(accounts, transactions);
      expect(engine.report(range, 1).kpis).toEqual({ openingBalance: 1000, moneyIn: 1110, moneyOut: 640, closingBalance: 1470 });
      const incoming = engine.report(range, 2);
      expect(incoming.kpis).toEqual({ openingBalance: 500, moneyIn: 100, moneyOut: 0, closingBalance: 600 });
      expect(incoming.financialMovementBreakdown.moneyIn.at(-1)).toMatchObject({ key: 'INCOMING_TRANSFER', amount: 100, percentage: 100 });
      expect(engine.report(range, 1).financialMovementBreakdown.moneyOut.at(-1)).toMatchObject({ key: 'OUTGOING_TRANSFER', amount: 100 });
    });

    it('uses prior activity as opening cash and excludes future activity, retained income and opening imports', () => {
      const rows = [
        tx(1, 'INCOME', 100, null, 1, { date: new Date('2026-11-30T18:29:59.999Z') }),
        tx(2, 'INCOME', 20, null, 1, { date: new Date('2026-11-30T18:30:00Z') }),
        tx(3, 'INCOME', 999, null, 1, { date: new Date(asOf.getTime() + 1) }),
        tx(4, 'INVESTMENT', 500, 1, null, { investmentEventType: 'OPENING_BALANCE' }),
        tx(5, 'INVESTMENT', 500, null, 1, { investmentEventType: 'OPENING_INCOME_CREDIT' }),
        tx(6, 'INVESTMENT', 500, null, 1, { investmentEventType: 'INCOME_CREDIT' }),
      ];
      expect(new TransactionCalculationEngine(accounts, rows).report(range).kpis)
        .toEqual({ openingBalance: 1600, moneyIn: 20, moneyOut: 0, closingBalance: 1620 });
    });

    it('does not make bank cash unavailable because a non-cash opening import lacks a dated amount', () => {
      const engine = new TransactionCalculationEngine(accounts, [
        tx(1, 'INVESTMENT', null, 1, null, { investmentEventType: 'OPENING_BALANCE', date: null }),
      ]);
      expect(engine.report(range).kpis).toEqual({ openingBalance: 1500, moneyIn: 0, moneyOut: 0, closingBalance: 1500 });
      expect(engine.balancesAt(asOf).map((entry) => entry.balance)).toEqual([1000, 500]);
    });

    it('classifies savings-insurance contributions and ordinary investment benefit receipts using treatment evidence', () => {
      const rows = [
        tx(1, 'INVESTMENT', 30, 1, null, { investmentEventType: 'CONTRIBUTION', investmentAccountingTreatment: 'INSURANCE_SAVINGS' }),
        tx(2, 'INVESTMENT', 40, null, 1, { investmentEventType: 'BENEFIT_RECEIPT', investmentAccountingTreatment: 'INVESTMENT' }),
      ];
      const report = new TransactionCalculationEngine(accounts, rows).report(range);
      expect(report.financialMovementBreakdown.moneyOut[1].amount).toBe(30);
      expect(report.financialMovementBreakdown.moneyIn[1].amount).toBe(40);
      expect(report.financialMovementBreakdown.moneyIn[2].amount).toBe(0);
    });

    it('keeps mixed-currency totals unavailable while selected-account totals remain valid', () => {
      const mixed = [accounts[0], { ...accounts[1], currency: 'USD' }];
      const engine = new TransactionCalculationEngine(mixed, [transactions[0]]);
      expect(engine.report(range).kpis).toEqual({ openingBalance: null, moneyIn: null, moneyOut: null, closingBalance: null });
      expect(engine.report(range).context).toMatchObject({ multiCurrency: true, currency: null });
      expect(engine.report(range, 1).kpis).toEqual({ openingBalance: 1000, moneyIn: 1000, moneyOut: 0, closingBalance: 2000 });
    });

    it('does not fabricate pre-onboarding balances or interpret later opening cash as income', () => {
      const late = [{ ...accounts[0], createdAt: new Date('2026-12-15') }];
      const report = new TransactionCalculationEngine(late, []).report(range);
      expect(report.kpis).toEqual({ openingBalance: null, moneyIn: 0, moneyOut: 0, closingBalance: 1000 });
      expect(report.cashBalanceTrend.some((point) => point.balance === null)).toBe(true);
      expect(report.context.availableFrom).toBe('2026-12-15T00:00:00.000Z');
      expect(report.context.unavailableReasons).not.toEqual([]);
    });

    it('preserves known zeros, negative balances and decimal precision', () => {
      const engine = new TransactionCalculationEngine([{ ...accounts[0], openingBalance: 0 }], [
        tx(1, 'INCOME', 0.1, null, 1), tx(2, 'INCOME', 0.2, null, 1), tx(3, 'EXPENSE', 0.5, 1, null),
      ]);
      expect(engine.report(range).kpis).toEqual({ openingBalance: 0, moneyIn: 0.3, moneyOut: 0.5, closingBalance: -0.2 });
      const empty = new TransactionCalculationEngine([], []).report(resolveTransactionPeriod({}, asOf));
      expect(empty.kpis).toEqual({ openingBalance: 0, moneyIn: 0, moneyOut: 0, closingBalance: 0 });
      expect(empty.financialMovementBreakdown.moneyIn.every((row) => row.percentage === null)).toBe(true);
    });

    it.each([
      tx(1, 'INCOME', null, null, 1),
      tx(1, 'INCOME', -1, null, 1),
      tx(1, 'INCOME', NaN, null, 1),
      tx(1, 'INCOME', 10, null, 99),
      tx(1, 'INCOME', 10, null, null),
      tx(1, 'EXPENSE', 10, null, 1),
      tx(1, 'INCOME', 10, 1, null, { investmentEventType: 'CONTRIBUTION' }),
      tx(1, 'INVESTMENT', 10, null, 1, { investmentEventType: 'CONTRIBUTION' }),
      tx(1, 'INVESTMENT', 10, 1, null, { investmentEventType: 'BENEFIT_RECEIPT' }),
      tx(1, 'INCOME', 10, null, 1, { date: null }),
      tx(1, 'INVESTMENT', 10, 1, 2),
    ])('reports unverifiable movement as unavailable rather than a partial successful total: %j', (row) => {
      const report = new TransactionCalculationEngine(accounts, [row]).report(range);
      expect(report.kpis.moneyIn).toBeNull();
      expect(report.netCashMovement).toBeNull();
      expect(report.context.unavailableReasons.length).toBeGreaterThan(0);
      expect(report.financialMovementBreakdown.moneyIn[0].amount).toBeNull();
    });

    it('does not let invalid out-of-period amounts distort valid current-period flows', () => {
      const row = tx(1, 'INCOME', null, null, 1, { date: new Date('2026-11-01') });
      const report = new TransactionCalculationEngine(accounts, [row]).report(range);
      expect(report.kpis).toEqual({ openingBalance: null, moneyIn: 0, moneyOut: 0, closingBalance: null });
    });

    it('does not aggregate transfers without conversion or accounts without currency evidence', () => {
      const engine = new TransactionCalculationEngine([accounts[0], { ...accounts[1], currency: 'USD' }], [transactions[6]]);
      expect(engine.report(range, 1).kpis.moneyOut).toBeNull();
      expect(engine.resolveRow(7).financialUnavailableReason).toMatch(/conversion/);
      expect(new TransactionCalculationEngine([{ ...accounts[0], currency: '' }], []).report(range).kpis.closingBalance).toBeNull();
    });

    it('supports all-time, monthly and annual reports without dropping endpoints', () => {
      const engine = new TransactionCalculationEngine(accounts, [transactions[0]]);
      const monthly = engine.report(resolveTransactionPeriod({ period: 'thisYear' }, asOf));
      expect(monthly.context.granularity).toBe('MONTH');
      const annual = engine.report(resolveTransactionPeriod({ fromDate: '2020-01-01' }, asOf));
      expect(annual.context.granularity).toBe('YEAR');
      expect(annual.cashFlowTrend.reduce((sum, row) => sum + row.moneyIn!, 0)).toBe(1000);
      expect(annual.cashBalanceTrend.at(-1)?.balance).toBe(2500);
      expect(engine.report(resolveTransactionPeriod({}, asOf)).context.from).toBe('2025-01-01T00:00:00.000Z');
    });
  });

  describe('resolveRow', () => {
    it('returns both account-labelled balances for a transfer and only the selected balance for a statement', () => {
      const engine = new TransactionCalculationEngine(accounts, [...transactions].reverse());
      expect(engine.resolveRow(7)).toEqual({
        debitAmount: 0, creditAmount: 0, balanceAfter: null, financialClassification: 'INTERNAL_TRANSFER', financialUnavailableReason: null,
        accountBalancesAfter: [
          { accountId: 1, accountName: 'HDFC', currency: 'INR', balance: 1470 },
          { accountId: 2, accountName: 'ICICI', currency: 'INR', balance: 600 },
        ],
      });
      expect(engine.resolveRow(7, 1)).toMatchObject({ debitAmount: 100, creditAmount: 0, balanceAfter: 1470 });
      expect(engine.resolveRow(7, 2)).toMatchObject({ debitAmount: 0, creditAmount: 100, balanceAfter: 600 });
      expect(engine.resolveRow(1)).toMatchObject({ debitAmount: 0, creditAmount: 1000, balanceAfter: 2000 });
    });

    it('recalculates later balances after a historical correction or deletion without mutating supplied facts', () => {
      const original = structuredClone(transactions);
      const corrected = transactions.map((row) => row.id === 1 ? { ...row, amount: 1100 } : row);
      expect(new TransactionCalculationEngine(accounts, corrected).resolveRow(7, 1).balanceAfter).toBe(1570);
      expect(new TransactionCalculationEngine(accounts, transactions.filter((row) => row.id !== 2)).resolveRow(7, 1).balanceAfter).toBe(1670);
      expect(transactions).toEqual(original);
    });

    it('keeps unknown opening balances and onboarding dates distinct from zero', () => {
      const engine = new TransactionCalculationEngine([
        { ...accounts[0], openingBalance: null, displayName: '', institutionName: 'Bank' },
        { ...accounts[1], createdAt: null, displayName: '', name: 'Savings' },
      ], transactions);
      expect(engine.resolveRow(7).accountBalancesAfter).toEqual([
        { accountId: 1, accountName: 'Bank', currency: 'INR', balance: null },
        { accountId: 2, accountName: 'Savings', currency: 'INR', balance: null },
      ]);
      expect(engine.resolveRow(7).financialUnavailableReason).toMatch(/Historical/);
      expect(engine.report(range).context.availableFrom).toBeNull();
    });

    it('rejects a row missing from the full ledger instead of supplying zero amounts', () => {
      expect(() => new TransactionCalculationEngine(accounts, []).resolveRow(99)).toThrow(/complete ledger/);
    });
  });

  describe('balancesAt', () => {
    it('preserves deterministic ID ordering at equal timestamps and supports exact opening boundaries', () => {
      const engine = new TransactionCalculationEngine(accounts, [...transactions].reverse());
      const date = transactions[0].date!;
      expect(engine.balancesAt(date, true).map((entry) => entry.balance)).toEqual([1000, 500]);
      expect(engine.balancesAt(date).map((entry) => entry.balance)).toEqual([1470, 600]);
      expect(engine.balancesAt(new Date('2024-12-31')).every((entry) => entry.balance === null)).toBe(true);
    });
  });
});
