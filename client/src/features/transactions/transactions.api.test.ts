import { afterEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../api/client';
import { transactionApi } from './transactions.api';
import type { TransactionListResponse } from './transaction.types';

afterEach(() => vi.restoreAllMocks());

const pageResponse = (page: number, hasNextPage: boolean, ids: string[]): TransactionListResponse => ({
  data: ids.map((id) => ({ id })) as TransactionListResponse['data'],
  pagination: { page, limit: 100, total: 101, totalPages: 2, hasNextPage },
  summary: {
    totalIncome: 0, totalExpense: 0, net: 0, transactionCount: 101,
    openingBalance: null, moneyIn: null, moneyOut: null, closingBalance: null,
    multiCurrency: false,
  },
});

describe('transactions.api', () => {
  describe('getPage', () => {
    it('requests the collection with pagination and supported filters and preserves the complete response', async () => {
      const response = pageResponse(2, false, ['older-transaction']);
      const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: response } as never);
      const query = {
        page: 2, limit: 10, type: 'EXPENSE' as const, accountId: 7, categoryId: 5,
        fromDate: '2026-01-01', toDate: '2026-01-31', search: 'rent',
        sortBy: 'date' as const, sortDirection: 'desc' as const,
      };

      await expect(transactionApi.getPage(query)).resolves.toBe(response);
      expect(get).toHaveBeenCalledExactlyOnceWith('/transactions', { params: query });
    });
  });

  describe('getHistory', () => {
    it('collects every page for complete insight and option sets while retaining filters', async () => {
      const firstIds = Array.from({ length: 100 }, (_, i) => `transaction-${i}`);
      const first = pageResponse(1, true, firstIds);
      const last = pageResponse(2, false, ['older-linked-transaction']);
      const get = vi.spyOn(apiClient, 'get')
        .mockResolvedValueOnce({ data: first } as never)
        .mockResolvedValueOnce({ data: last } as never);
      const filters = { accountId: 7, type: 'EXPENSE' as const, sortBy: 'date' as const, sortDirection: 'desc' as const };

      await expect(transactionApi.getHistory(filters)).resolves.toEqual([...first.data, ...last.data]);
      expect(get).toHaveBeenNthCalledWith(1, '/transactions', { params: { ...filters, page: 1, limit: 100 } });
      expect(get).toHaveBeenNthCalledWith(2, '/transactions', { params: { ...filters, page: 2, limit: 100 } });
      expect(get).toHaveBeenCalledTimes(2);
    });

    it('stops at a successful empty page', async () => {
      const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: pageResponse(1, false, []) } as never);

      await expect(transactionApi.getHistory()).resolves.toEqual([]);
      expect(get).toHaveBeenCalledExactlyOnceWith('/transactions', { params: { page: 1, limit: 100 } });
    });

    it('propagates later-page failures instead of returning incomplete financial history', async () => {
      const failure = new Error('Offline');
      vi.spyOn(apiClient, 'get')
        .mockResolvedValueOnce({ data: pageResponse(1, true, ['first']) } as never)
        .mockRejectedValueOnce(failure);

      await expect(transactionApi.getHistory()).rejects.toBe(failure);
    });

    it.each([
      null,
      { ...pageResponse(1, false, []), data: null },
      { ...pageResponse(1, false, []), pagination: undefined },
      pageResponse(2, false, ['wrong-page']),
      { ...pageResponse(1, false, []), pagination: { page: 1 } },
      pageResponse(1, true, []),
    ])('rejects malformed or nonadvancing history responses (%j)', async (response) => {
      const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: response } as never);

      await expect(transactionApi.getHistory()).rejects.toThrow('Failed to load complete transaction history');
      expect(get).toHaveBeenCalledTimes(1);
    });
  });

  it('preserves individual CRUD and date-range calls', async () => {
    const data = [{ id: 'transaction-1' }];
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data } as never);
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data } as never);
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data } as never);
    const remove = vi.spyOn(apiClient, 'delete').mockResolvedValue({} as never);
    const payload = {} as Parameters<typeof transactionApi.create>[0];
    const updatePayload = {} as Parameters<typeof transactionApi.update>[1];

    await expect(transactionApi.getById('transaction-1')).resolves.toBe(data);
    await expect(transactionApi.create(payload)).resolves.toBe(data);
    await expect(transactionApi.update('transaction-1', updatePayload)).resolves.toBe(data);
    await expect(transactionApi.delete('transaction-1')).resolves.toBeUndefined();
    await expect(transactionApi.getByDateRange('2026-01-01', '2026-01-31')).resolves.toBe(data);

    expect(get).toHaveBeenNthCalledWith(1, '/transactions/transaction-1');
    expect(get).toHaveBeenNthCalledWith(
      2,
      '/transactions/date-range?startDate=2026-01-01&endDate=2026-01-31',
    );
    expect(post).toHaveBeenCalledWith('/transactions', payload);
    expect(patch).toHaveBeenCalledWith('/transactions/transaction-1', updatePayload);
    expect(remove).toHaveBeenCalledWith('/transactions/transaction-1');
  });
});