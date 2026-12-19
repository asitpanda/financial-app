import apiClient from '../../api/client';
import type { DashboardAnalyticsResponse } from './dashboard.types';

export const getDashboardAnalytics = async (): Promise<DashboardAnalyticsResponse> => {
  const response = await apiClient.get('/dashboard');
  return response.data;
};
