import apiClient from '../../../api/client';
import type {
  CreateInvestmentDto,
  InvestmentDashboardWidgetResponse,
  Investment,
  InvestmentDetailShell,
  InvestmentListParams,
  InvestmentMetadataResponse,
  InvestmentPerformancePayload,
  InvestmentSummaryPage,
  UpdateInvestmentDto,
} from '../types/investment.types';

export const getInvestments = async (
  params: InvestmentListParams = { page: 1, limit: 25 },
): Promise<InvestmentSummaryPage> => {
  const requestParams = Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, key === 'ids' && Array.isArray(value) ? value.join(',') : value]),
  );
  const response = await apiClient.get('/investments', { params: requestParams });
  return response.data;
};

export const getInvestmentById = async (
  id: string | number,
  portfolioValuation = false,
): Promise<InvestmentDetailShell> => {
  const response = await apiClient.get(`/investments/${id}${portfolioValuation ? '?valuationMode=portfolio' : ''}`);
  return response.data;
};

export const getInvestmentPerformanceById = async (
  id: string | number,
  portfolioValuation = false,
): Promise<InvestmentPerformancePayload> => {
  const response = await apiClient.get(`/investments/${id}/performance${portfolioValuation ? '?valuationMode=portfolio' : ''}`);
  return response.data;
};

export const getInvestmentDashboardAnalytics = async (): Promise<InvestmentDashboardWidgetResponse> => {
  const response = await apiClient.get('/investments/dashboard');
  return response.data;
};

export const getInvestmentMetadata = async (): Promise<InvestmentMetadataResponse> => {
  const response = await apiClient.get('/investments/metadata');
  return response.data;
};

export const createInvestment = async (
  data: CreateInvestmentDto,
): Promise<Investment> => {
  const response = await apiClient.post('/investments', data);
  return response.data;
};

export const updateInvestment = async (
  id: string | number,
  data: UpdateInvestmentDto,
): Promise<Investment> => {
  const { id: _ignoredId, ...payload } = (data || {}) as UpdateInvestmentDto & {
    id?: string | number;
  };
  const response = await apiClient.patch(`/investments/${id}`, payload);
  return response.data;
};

export const deleteInvestment = async (id: string | number): Promise<void> => {
  await apiClient.delete(`/investments/${id}`);
};

export const investmentApi = {
  getAll: getInvestments,
  getById: getInvestmentById,
  getPerformanceById: getInvestmentPerformanceById,
  getDashboardAnalytics: getInvestmentDashboardAnalytics,
  getMetadata: getInvestmentMetadata,
  create: createInvestment,
  update: updateInvestment,
  delete: deleteInvestment,
};

export default investmentApi;