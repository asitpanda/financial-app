import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React, { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCategories } from '../categories/categories.api';
import { getFinancialAccounts } from '../accounts/financialAccounts.api';
import { getGoals } from '../goals/goals.api';
import { getInvestmentAssetTaxonomy } from '../investments/api/investmentAssetTaxonomy.api';
import { getInvestments } from '../investments/api/investments.api';
import transactionApi from '../transactions/transactions.api';
import { useDashboard, useDashboardAnalytics, useDashboardPrerequisites } from './useDashboard';
import { getDashboardAnalytics } from './dashboard.api';

vi.mock('../categories/categories.api', () => ({ getCategories: vi.fn() }));
vi.mock('../accounts/financialAccounts.api', () => ({ getFinancialAccounts: vi.fn() }));
vi.mock('../goals/goals.api', () => ({ getGoals: vi.fn() }));
vi.mock('../investments/api/investmentAssetTaxonomy.api', () => ({ getInvestmentAssetTaxonomy: vi.fn() }));
vi.mock('../investments/api/investments.api', () => ({ getInvestments: vi.fn() }));
vi.mock('../transactions/transactions.api', () => ({ default: { getPage: vi.fn(), getHistory: vi.fn() } }));
vi.mock('./dashboard.api', () => ({ getDashboardAnalytics: vi.fn() }));

const createWrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => React.createElement(QueryClientProvider, { client }, children);
};

describe('useDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(transactionApi.getPage).mockResolvedValue({ data: [{ id: '1', categoryLabelSnapshot: 'Salary', categoryColor: 'saved-color' }] } as never);
    vi.mocked(getCategories).mockResolvedValue([{ id: 3 }] as never);
    vi.mocked(getFinancialAccounts).mockResolvedValue([{ id: 4 }] as never);
    vi.mocked(getGoals).mockResolvedValue([{ id: 5 }] as never);
    vi.mocked(getDashboardAnalytics).mockResolvedValue({ widgets: {} } as never);
  });

  describe('useDashboard', () => {
    it('loads the bounded recent page without any form prerequisites or investment collection', async () => {
      const { result } = renderHook(() => ({ page: useDashboard(), analytics: useDashboardAnalytics() }), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.page.loading || result.current.analytics.isLoading).toBe(false));
      expect(result.current.page.data?.transactions).toEqual([{ id: '1', categoryLabelSnapshot: 'Salary', categoryColor: 'saved-color' }]);
      expect(getDashboardAnalytics).toHaveBeenCalledOnce();
      expect(transactionApi.getPage).toHaveBeenCalledExactlyOnceWith({ page: 1, limit: 10, sortBy: 'date', sortDirection: 'desc' });
      for (const fn of [getCategories, getFinancialAccounts, getGoals, getInvestments, getInvestmentAssetTaxonomy, transactionApi.getHistory]) {
        expect(fn).not.toHaveBeenCalled();
      }
    });

    it.each([null, { data: null }])('exposes malformed pages as failures rather than empty success (%j)', async (page) => {
      vi.mocked(transactionApi.getPage).mockResolvedValue(page as never);
      const { result } = renderHook(() => useDashboard(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.error).toBeTruthy());
      expect(result.current.data).toBeUndefined();
    });

    it('retries a failed recent read and preserves a valid empty page', async () => {
      vi.mocked(transactionApi.getPage).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: [] } as never);
      const { result } = renderHook(() => useDashboard(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.error).toBeTruthy());
      await act(async () => { await result.current.reload(); });
      expect(result.current.data).toEqual({ transactions: [] });
      expect(result.current.error).toBeNull();
    });
  });

  describe('useDashboardPrerequisites', () => {
    it('defers reads until actions request them and shares successful resources through query cache', async () => {
      const { result } = renderHook(() => useDashboardPrerequisites(), { wrapper: createWrapper() });
      expect(getCategories).not.toHaveBeenCalled();
      expect(getFinancialAccounts).not.toHaveBeenCalled();
      expect(getGoals).not.toHaveBeenCalled();
      await expect(result.current.loadCategories()).resolves.toEqual([{ id: 3 }]);
      await expect(result.current.loadCategories()).resolves.toEqual([{ id: 3 }]);
      await expect(result.current.loadAccounts()).resolves.toEqual([{ id: 4 }]);
      await expect(result.current.loadGoals()).resolves.toEqual([{ id: 5 }]);
      expect(getCategories).toHaveBeenCalledOnce();
    });

    it('does not cache malformed prerequisites as empty and permits an explicit retry', async () => {
      vi.mocked(getFinancialAccounts).mockResolvedValueOnce(null as never).mockResolvedValueOnce([]);
      const { result } = renderHook(() => useDashboardPrerequisites(), { wrapper: createWrapper() });
      await expect(result.current.loadAccounts()).rejects.toThrow('Failed to load financial accounts');
      await expect(result.current.loadAccounts()).resolves.toEqual([]);
    });
  });
});
