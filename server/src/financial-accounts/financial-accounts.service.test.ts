import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinancialAccountRecord } from './financial-account.types';
import { FinancialAccountsService } from './financial-accounts.service';
import { FinancialAccountRepository } from './repositories/financial-account.repository';

function createService() {
  const repository = {
    create: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    sumTransactionFlows: vi.fn(),
    findHistoryTransactions: vi.fn().mockResolvedValue([]),
  };

  return {
    service: new FinancialAccountsService(repository as unknown as FinancialAccountRepository),
    repository,
  };
}

function account(overrides: Partial<FinancialAccountRecord> = {}): FinancialAccountRecord {
  return {
    id: 1,
    userId: 42,
    name: 'checking',
    displayName: 'Checking account',
    accountType: 'bank',
    institutionName: null,
    accountNumberMasked: null,
    currency: 'USD',
    isActive: true,
    openingBalance: 100,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('FinancialAccountsService', () => {
  let service: FinancialAccountsService;
  let repository: ReturnType<typeof createService>['repository'];

  beforeEach(() => {
    ({ service, repository } = createService());
  });

  describe('create', () => {
    it('passes the account data and stringified owner ID to the repository', async () => {
      const data = { name: 'checking' };
      repository.create.mockResolvedValue(account());

      await expect(service.create(data as never, 42)).resolves.toEqual(account());
      expect(repository.create).toHaveBeenCalledWith(data, '42');
    });
  });

  describe('findAll', () => {
    it('uses the shared as-of ledger for reporting, excluding future activity and preserving unknown balances', async () => {
      repository.findAll.mockResolvedValue([account(), account({ id: 2, openingBalance: null })]);
      repository.findHistoryTransactions.mockResolvedValue([
        { id: 1, type: 'INCOME', amount: 25, date: new Date('2026-12-01'), sourceAccountId: null, destinationAccountId: 1 },
        { id: 2, type: 'INCOME', amount: 999, date: new Date('2027-01-01'), sourceAccountId: null, destinationAccountId: 1 },
      ]);
      const result = await service.findAll(42, new Date('2026-12-29'));
      expect(result.map((item) => item.currentBalance)).toEqual([125, null]);
      expect(repository.sumTransactionFlows).not.toHaveBeenCalled();
      expect(repository.findHistoryTransactions).toHaveBeenCalledWith(42, [1, 2]);
    });

    it('adds current balances using incoming and outgoing transaction flows', async () => {
      const accounts = [account(), account({ id: 2, openingBalance: 250 })];
      repository.findAll.mockResolvedValue(accounts);
      repository.sumTransactionFlows.mockResolvedValue(
        new Map([
          [1, { incoming: 75, outgoing: 25 }],
          [2, { incoming: 10, outgoing: 90 }],
        ]),
      );

      await expect(service.findAll(42)).resolves.toEqual([
        { ...accounts[0], currentBalance: 150 },
        { ...accounts[1], currentBalance: 170 },
      ]);
      expect(repository.findAll).toHaveBeenCalledWith('42');
      expect(repository.sumTransactionFlows).toHaveBeenCalledWith([1, 2]);
    });

    it('uses the opening balance when an account has no transaction flows', async () => {
      const savedAccount = account({ openingBalance: 0 });
      repository.findAll.mockResolvedValue([savedAccount]);
      repository.sumTransactionFlows.mockResolvedValue(new Map());

      await expect(service.findAll(42)).resolves.toEqual([
        { ...savedAccount, currentBalance: 0 },
      ]);
    });
  });

  describe('findOne', () => {
    it('returns null without summing flows when the account is not owned by the user', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findOne(7, 42)).resolves.toBeNull();
      expect(repository.findOne).toHaveBeenCalledWith('7', '42');
      expect(repository.sumTransactionFlows).not.toHaveBeenCalled();
    });

    it('adds the current balance to an owned account', async () => {
      const savedAccount = account({ id: 7, openingBalance: 300 });
      repository.findOne.mockResolvedValue(savedAccount);
      repository.sumTransactionFlows.mockResolvedValue(
        new Map([[7, { incoming: 40, outgoing: 15 }]]),
      );

      await expect(service.findOne(7, 42)).resolves.toEqual({
        ...savedAccount,
        currentBalance: 325,
      });
      expect(repository.sumTransactionFlows).toHaveBeenCalledWith([7]);
    });
  });

  describe('update', () => {
    it('passes the account ID, data, and stringified owner ID to the repository', async () => {
      const data = { displayName: 'Everyday checking' };
      repository.update.mockResolvedValue(account({ displayName: data.displayName }));

      await expect(service.update(7, data as never, 42)).resolves.toMatchObject(data);
      expect(repository.update).toHaveBeenCalledWith('7', data, '42');
    });
  });

  describe('remove', () => {
    it('passes the account ID and stringified owner ID to the repository', async () => {
      repository.delete.mockResolvedValue(undefined);

      await expect(service.remove(7, 42)).resolves.toBeUndefined();
      expect(repository.delete).toHaveBeenCalledWith('7', '42');
    });
  });

  describe('withCurrentBalance', () => {
    it('returns no accounts when given an empty list', async () => {
      repository.sumTransactionFlows.mockResolvedValue(new Map());

      await expect(service.withCurrentBalance([])).resolves.toEqual([]);
      expect(repository.sumTransactionFlows).toHaveBeenCalledWith([]);
    });
  });

  describe('getCurrentBalance', () => {
    it('returns the opening balance adjusted by the account transaction flows', async () => {
      repository.sumTransactionFlows.mockResolvedValue(
        new Map([[1, { incoming: 55, outgoing: 5 }]]),
      );

      await expect(service.getCurrentBalance(account())).resolves.toBe(150);
      expect(repository.sumTransactionFlows).toHaveBeenCalledWith([1]);
    });
  });

  describe('getRecordedBalanceHistory', () => {
    const asOf = new Date('2026-01-31T23:59:59.999Z');

    it('reuses the supplied owned account cohort without an independent account collection read', async () => {
      const history = await service.getRecordedBalanceHistory(42, [], asOf, [account()]);
      expect(repository.findAll).not.toHaveBeenCalled();
      expect(history.points[history.points.length - 1].cashBalance).toBe(100);
    });

    it('starts after all active accounts are onboarded and cancels internal transfers', async () => {
      repository.findAll.mockResolvedValue([
        account(), account({ id: 2, openingBalance: 200, createdAt: new Date('2026-01-15') }),
        account({ id: 3, openingBalance: 1000, isActive: false }),
      ]);
      repository.findHistoryTransactions.mockResolvedValue([
        { id: 1, type: 'INCOME', amount: 100, date: new Date('2026-01-16'), sourceAccountId: null, destinationAccountId: 1 },
        { id: 2, type: 'TRANSFER', amount: 50, date: new Date('2026-01-17'), sourceAccountId: 1, destinationAccountId: 2 },
        { id: 3, type: 'EXPENSE', amount: 30, date: new Date('2026-01-18'), sourceAccountId: 2, destinationAccountId: null },
        { id: 4, type: 'INVESTMENT', amount: 40, date: new Date('2026-01-19'), sourceAccountId: 1, destinationAccountId: null },
      ]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(repository.findAll).toHaveBeenCalledWith('42');
      expect(repository.findHistoryTransactions).toHaveBeenCalledWith(42, [1, 2]);
      expect(history).toMatchObject({ currency: 'USD', historyQuality: 'partial', from: '2026-01-15T23:59:59.999Z', unavailableReasons: [] });
      expect(history.points).toEqual([
        { date: '2026-01-15T23:59:59.999Z', cashBalance: 300 },
        { date: asOf.toISOString(), cashBalance: 330 },
      ]);
    });

    it('preserves zero balances and does not invent cash before onboarding', async () => {
      repository.findAll.mockResolvedValue([account({ openingBalance: 0, createdAt: new Date('2026-01-10') })]);
      const history = await service.getRecordedBalanceHistory(42, [new Date('2026-01-01'), new Date('2026-01-20')], asOf);
      expect(history.points.map((point) => point.cashBalance)).toEqual([0, 0, 0]);
      expect(history.points[0].date).toBe('2026-01-10T23:59:59.999Z');
    });

    it('keeps unknown cash distinct from zero when activity amounts are missing', async () => {
      repository.findAll.mockResolvedValue([account()]);
      repository.findHistoryTransactions.mockResolvedValue([{ id: 1, type: 'INCOME', amount: null, date: new Date('2026-01-02'), destinationAccountId: 1 }]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points[0].cashBalance).toBe(100);
      expect(history.points[history.points.length - 1].cashBalance).toBeNull();
      expect(history.unavailableReasons).toContain('Recorded account activity contains missing dates or amounts.');
    });

    it('excludes future activity consistently from historical and current reporting endpoints', async () => {
      repository.findAll.mockResolvedValue([account()]);
      repository.findHistoryTransactions.mockResolvedValue([{ id: 1, type: 'INCOME', amount: 50, date: new Date('2026-02-01'), destinationAccountId: 1 }]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points[0].cashBalance).toBe(100);
      expect(history.points[history.points.length - 1].cashBalance).toBe(100);
      expect(history.unavailableReasons).toEqual([]);
    });

    it('does not let undated non-cash imports or future invalid amounts invalidate current bank evidence', async () => {
      repository.findAll.mockResolvedValue([account()]);
      repository.findHistoryTransactions.mockResolvedValue([
        { id: 1, type: 'INVESTMENT', amount: null, date: null, sourceAccountId: 1, investmentEventType: 'OPENING_BALANCE' },
        { id: 2, type: 'INCOME', amount: null, date: new Date('2027-01-01'), destinationAccountId: 1 },
      ]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points.every((point) => point.cashBalance === 100)).toBe(true);
      expect(history.unavailableReasons).toEqual([]);
    });

    it('keeps verified transfers involving inactive accounts in the active cohort cash history', async () => {
      repository.findAll.mockResolvedValue([account(), account({ id: 2, isActive: false })]);
      repository.findHistoryTransactions.mockResolvedValue([
        { id: 1, type: 'TRANSFER', amount: 25, date: new Date('2026-01-02'), sourceAccountId: 2, destinationAccountId: 1 },
      ]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points[history.points.length - 1].cashBalance).toBe(125);
    });

    it('rejects cross-currency aggregation before reading account activity', async () => {
      repository.findAll.mockResolvedValue([account(), account({ id: 2, currency: 'INR' })]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points).toEqual([]);
      expect(history.unavailableReasons).toContain('Account currencies cannot be combined without conversion.');
      expect(repository.findHistoryTransactions).not.toHaveBeenCalled();
    });

    it('does not use an unknown account onboarding date as a historical baseline', async () => {
      repository.findAll.mockResolvedValue([account({ createdAt: new Date('invalid') })]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points).toEqual([]);
      expect(history.from).toBeNull();
    });

    it('fills only supported month endpoints and ignores future or invalid additional dates', async () => {
      repository.findAll.mockResolvedValue([account()]);
      const history = await service.getRecordedBalanceHistory(42,
        [new Date('invalid'), new Date('2027-01-01')], new Date('2026-03-15'));
      expect(history.points.map((point) => point.date)).toEqual([
        '2026-01-01T23:59:59.999Z', '2026-01-31T23:59:59.999Z', '2026-02-28T23:59:59.999Z', '2026-03-15T00:00:00.000Z',
      ]);
      expect(history.points.every((point) => point.cashBalance === 100)).toBe(true);
    });

    it('reports a known empty cash cohort and clips same-day onboarding to the reporting instant', async () => {
      repository.findAll.mockResolvedValue([]);
      expect((await service.getRecordedBalanceHistory(42, [], asOf)).points).toEqual([
        { date: asOf.toISOString(), cashBalance: 0 },
      ]);
      const today = new Date('2026-01-31T12:00:00Z');
      repository.findAll.mockResolvedValue([account({ createdAt: new Date('2026-01-31T10:00:00Z') })]);
      expect((await service.getRecordedBalanceHistory(42, [], today)).from).toBe(today.toISOString());
      repository.findAll.mockResolvedValue([]);
      expect((await service.getRecordedBalanceHistory(42, [new Date('2026-01-10')], asOf)).from)
        .toBe('2026-01-10T23:59:59.999Z');
    });

    it.each([
      { currency: '' }, { openingBalance: null }, { createdAt: null },
      { createdAt: new Date('2027-01-01') }, { openingBalance: NaN },
    ])('does not certify cash history with incomplete onboarding evidence: %j', async (overrides) => {
      repository.findAll.mockResolvedValue([account(overrides)]);
      const history = await service.getRecordedBalanceHistory(42, [], asOf);
      expect(history.points).toEqual([]);
      expect(history.unavailableReasons.length).toBeGreaterThan(0);
    });
  });
});