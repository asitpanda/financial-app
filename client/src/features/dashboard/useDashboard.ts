import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNotificationStore } from '../../store/notificationStore';
import { getCategories } from '../categories/categories.api';
import { getFinancialAccounts, getFinancialAccountById } from '../accounts/financialAccounts.api';
import { getGoals, getGoalById } from '../goals/goals.api';
import transactionApi from '../transactions/transactions.api';
import { getDashboardAnalytics } from './dashboard.api';

export const useDashboardAnalytics = () => useQuery({
  queryKey: ['dashboard', 'analytics'],
  queryFn: getDashboardAnalytics,
});

export const useDashboardEditDetails = () => {
  const queryClient = useQueryClient();
  return {
    loadAccount: (id: string | number) => queryClient.fetchQuery({
      queryKey: ['financial-accounts', String(id)],
      queryFn: () => getFinancialAccountById(String(id)),
      staleTime: 0,
    }),
    loadGoal: (id: string | number) => queryClient.fetchQuery({
      queryKey: ['goal', String(id)],
      queryFn: () => getGoalById(String(id)),
      staleTime: 0,
    }),
  };
};

const loadDashboardPageData = async () => {
  const page = await transactionApi.getPage({ page: 1, limit: 10, sortBy: 'date', sortDirection: 'desc' });
  if (!Array.isArray(page?.data)) throw new Error('Failed to load recent transactions');
  return {
    transactions: page.data,
  };
};

export const useDashboardPrerequisites = () => {
  const queryClient = useQueryClient();
  const loadCategories = () => queryClient.fetchQuery({
    queryKey: ['categories'], queryFn: async () => {
      const categories = await getCategories();
      if (!Array.isArray(categories)) throw new Error('Failed to load categories');
      return categories;
    }, staleTime: 30_000,
  });
  const loadAccounts = () => queryClient.fetchQuery({
    queryKey: ['financial-accounts'], queryFn: async () => {
      const accounts = await getFinancialAccounts();
      if (!Array.isArray(accounts)) throw new Error('Failed to load financial accounts');
      return accounts;
    }, staleTime: 30_000,
  });
  const loadGoals = () => queryClient.fetchQuery({
    queryKey: ['goals'], queryFn: async () => {
      const goals = await getGoals();
      if (!Array.isArray(goals)) throw new Error('Failed to load goals');
      return goals;
    }, staleTime: 30_000,
  });
  return { loadCategories, loadAccounts, loadGoals };
};

export const useDashboard = () => {
  const pushNotification = useNotificationStore((state) => state.pushNotification);

  const query = useQuery({
    queryKey: ['dashboard', 'page-data'],
    queryFn: () => loadDashboardPageData(),
  });

  useEffect(() => {
    if (!query.error) return;
    pushNotification({ type: 'error', message: 'Failed to load dashboard' });
  }, [query.error, pushNotification]);

  return {
    ...query,
    data: query.data,
    loading: query.isLoading,
    error: query.error,
    reload: query.refetch,
  };
};
