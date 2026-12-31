import { describe, expect, it, vi } from 'vitest';
import { FinancialAccountMockRepository } from './financial-account.mock.repository';
import { mockTransactionsStore } from '../../mockdata';
import { mockInvestmentEventsStore, mockInvestmentsStore } from '../../mockdata/financial-state';

describe('FinancialAccountMockRepository', () => {
  describe('findHistoryTransactions', () => {
    it('retains linked non-cash evidence and preserves missing dates instead of manufacturing epoch history', async () => {
      const saved = [Array.from(mockTransactionsStore), Array.from(mockInvestmentsStore), Array.from(mockInvestmentEventsStore)] as const;
      try {
        mockTransactionsStore.push({
          ...mockTransactionsStore[0], id: 990012, userId: 9300, type: 'INVESTMENT',
          sourceAccountId: 9900, destinationAccountId: null, date: null,
        });
        mockInvestmentsStore.push({ ...mockInvestmentsStore[0], id: 990010, userId: 9300 });
        mockInvestmentEventsStore.push({
          ...mockInvestmentEventsStore[0], id: 990011, investmentId: 990010,
          linkedTransactionId: 990012, eventType: 'OPENING_BALANCE',
        });
        const [record] = await new FinancialAccountMockRepository().findHistoryTransactions(9300, [9900]);
        expect(record).toMatchObject({ date: null, investmentEventType: 'OPENING_BALANCE' });
      } finally {
        mockTransactionsStore.splice(0, mockTransactionsStore.length, ...saved[0]);
        mockInvestmentsStore.splice(0, mockInvestmentsStore.length, ...saved[1]);
        mockInvestmentEventsStore.splice(0, mockInvestmentEventsStore.length, ...saved[2]);
      }
    });

    it('filters activity by owner and account and preserves chronological records', async () => {
      const ids = [990001, 990002, 990003];
      mockTransactionsStore.push(
        { id: ids[0], userId: 9300, type: 'EXPENSE', amount: 50, date: new Date('2026-01-05'), sourceAccountId: 9900 } as never,
        { id: ids[1], userId: 9300, type: 'INCOME', amount: 100, date: new Date('2026-01-01'), destinationAccountId: 9900 } as never,
        { id: ids[2], userId: 9400, type: 'INCOME', amount: 900, date: new Date('2026-01-01'), destinationAccountId: 9900 } as never,
      );
      try {
        const repository = new FinancialAccountMockRepository();
        const records = await repository.findHistoryTransactions(9300, [9900]);
        expect(records.map((record) => record.id)).toEqual([ids[1], ids[0]]);
        expect(records[0]).toMatchObject({ sourceAccountId: null, destinationAccountId: 9900, amount: 100 });
        expect(records[0].date).toBeInstanceOf(Date);
        await expect(repository.findHistoryTransactions(9300, [])).resolves.toEqual([]);
      } finally {
        for (const id of ids) {
          const index = mockTransactionsStore.findIndex((record) => record.id === id);
          if (index >= 0) mockTransactionsStore.splice(index, 1);
        }
      }
    });
  });

  describe('create', () => {
    it('creates an owned account and supplies defaults for optional fields', async () => {
      const repository = new FinancialAccountMockRepository();
      const userId = 9201;

      const created = await repository.create(
        {
          name: 'cash',
          displayName: 'Cash account',
          accountType: 'cash',
          currency: 'USD',
        },
        String(userId),
      );

      try {
        expect(created).toMatchObject({
          name: 'cash',
          displayName: 'Cash account',
          accountType: 'cash',
          currency: 'USD',
          institutionName: null,
          accountNumberMasked: null,
          isActive: true,
          openingBalance: 0,
          userId,
        });
        expect(created.id).toBeGreaterThan(0);
        expect(created.createdAt).toBeInstanceOf(Date);
      } finally {
        await repository.delete(String(created.id), String(userId));
      }
    });

    it('starts account IDs at one when the mock stores are empty', async () => {
      vi.doMock('../../mockdata', () => ({
        mockFinancialAccountsData: [],
        mockTransactionsStore: [],
      }));
      vi.resetModules();

      try {
        const { FinancialAccountMockRepository: EmptyStoreRepository } = await import('./financial-account.mock.repository');
        const created = await new EmptyStoreRepository().create({
          name: 'first',
          displayName: 'First account',
          accountType: 'cash',
          currency: 'USD',
        } as never, '42');

        expect(created.id).toBe(1);
      } finally {
        vi.doUnmock('../../mockdata');
        vi.resetModules();
      }
    });
  });

  describe('findAll', () => {
    it('returns only accounts owned by the requested user', async () => {
      const repository = new FinancialAccountMockRepository();

      await expect(repository.findAll('1')).resolves.toHaveLength(5);
      await expect(repository.findAll('9202')).resolves.toEqual([]);
    });
  });

  describe('findOne', () => {
    it('does not expose an account to a different owner', async () => {
      const repository = new FinancialAccountMockRepository();

      await expect(repository.findOne('1', '9203')).resolves.toBeNull();
      await expect(repository.findOne('1', '1')).resolves.toMatchObject({
        id: 1,
        userId: 1,
      });
    });
  });

  describe('update', () => {
    it('updates an owned account and leaves it unchanged for a different owner', async () => {
      const repository = new FinancialAccountMockRepository();
      const userId = '9204';
      const created = await repository.create(
        {
          name: 'savings',
          displayName: 'Savings',
          accountType: 'bank',
          currency: 'USD',
        },
        userId,
      );

      try {
        await expect(
          repository.update(String(created.id), { displayName: 'Updated savings' }, '9205'),
        ).resolves.toBeNull();
        await expect(
          repository.update(String(created.id), { displayName: 'Updated savings' }, userId),
        ).resolves.toMatchObject({
          id: created.id,
          userId: Number(userId),
          displayName: 'Updated savings',
        });
      } finally {
        await repository.delete(String(created.id), userId);
      }
    });
  });

  describe('delete', () => {
    it('preserves another owner’s account and removes it for its owner', async () => {
      const repository = new FinancialAccountMockRepository();
      const userId = '9206';
      const created = await repository.create(
        {
          name: 'reserve',
          displayName: 'Reserve',
          accountType: 'bank',
          currency: 'USD',
        },
        userId,
      );

      try {
        await repository.delete(String(created.id), '9207');
        await expect(repository.findOne(String(created.id), userId)).resolves.toEqual(created);

        await repository.delete(String(created.id), userId);

        await expect(repository.findOne(String(created.id), userId)).resolves.toBeNull();
      } finally {
        await repository.delete(String(created.id), userId);
      }
    });
  });

  describe('sumTransactionFlows', () => {
    it('includes income and investment flows and initializes accounts without activity', async () => {
      const repository = new FinancialAccountMockRepository();

      await expect(repository.sumTransactionFlows([1, 5, 999999])).resolves.toEqual(
        new Map([
          [1, { incoming: 78500, outgoing: 43139 }],
          [5, { incoming: 900, outgoing: 5980 }],
          [999999, { incoming: 0, outgoing: 0 }],
        ]),
      );
    });

    it('returns an empty map when no account IDs are provided', async () => {
      const repository = new FinancialAccountMockRepository();

      await expect(repository.sumTransactionFlows([])).resolves.toEqual(new Map());
    });
  });
});