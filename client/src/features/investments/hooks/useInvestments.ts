import { useEffect } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getFinancialAccounts } from '../../accounts/financialAccounts.api';
import type { FinancialAccountRecord } from '../../accounts/types/account.types';
import investmentEventsApi from '../api/investmentEvents.api';
import investmentApi from '../api/investments.api';
import investmentAssetTaxonomyApi from '../api/investmentAssetTaxonomy.api';
import valuationSnapshotsApi from '../api/valuationSnapshots.api';
import { useNotificationStore } from '../../../store/notificationStore';
import { removeInvestment, saveInvestment } from '../service/investments.service';
import type {
  CreateInvestmentDto,
  InvestmentDashboardWidgetResponse,
  InvestmentAssetTypeConfig,
  InvestmentMetadataResponse,
  InvestmentListParams,
  UpdateInvestmentDto,
} from '../types/investment.types';
import type { InvestmentAssetTaxonomyNode } from '../types/investmentAssetTaxonomy.types';

interface InvestmentReferenceData {
  taxonomyNodes: InvestmentAssetTaxonomyNode[];
  accounts: FinancialAccountRecord[];
  assetTypeConfigs: InvestmentAssetTypeConfig[];
}

const INVESTMENT_METADATA_QUERY_KEY = ['investments', 'metadata'] as const;

const getMetadataQueryOptions = {
  queryKey: INVESTMENT_METADATA_QUERY_KEY,
  queryFn: () => investmentApi.getMetadata(),
  staleTime: Infinity,
  gcTime: Infinity,
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

const invalidateInvestmentSummaryQueries = (queryClient: ReturnType<typeof useQueryClient>) => {
  queryClient.invalidateQueries({ queryKey: ['transactions'] });
  queryClient.invalidateQueries({ queryKey: ['financial-accounts'] });
  queryClient.invalidateQueries({ queryKey: ['investments'] });
  queryClient.invalidateQueries({ queryKey: ['investments', 'dashboard'], exact: true });
  queryClient.invalidateQueries({ queryKey: ['investments', 'reference-data'], exact: true });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  queryClient.invalidateQueries({ queryKey: ['investment-benefits'] });
};

const invalidateInvestmentDetailQuery = (
  queryClient: ReturnType<typeof useQueryClient>,
  id?: string | number | null,
) => {
  if (id == null || id === '') return;
  queryClient.invalidateQueries({ queryKey: ['investment', Number(id)] });
  queryClient.invalidateQueries({ queryKey: ['investment-events', Number(id)] });
};

export const useInvestmentSummaryData = (params: InvestmentListParams = { page: 1, limit: 25 }) => {
  return useQuery({
    queryKey: ['investments', params],
    queryFn: () => investmentApi.getAll(params),
    placeholderData: keepPreviousData,
  });
};

export const useInvestments = () => useInvestmentSummaryData();

export const useInvestment = (id: string | number, portfolioValuation = false) => {
  return useQuery({
    queryKey: portfolioValuation ? ['investment', Number(id), 'portfolio'] : ['investment', Number(id)],
    queryFn: () => portfolioValuation ? investmentApi.getById(id, true) : investmentApi.getById(id),
    enabled: Boolean(id),
  });
};

export const useInvestmentPerformance = (id: string | number, enabled = true, portfolioValuation = false) => {
  return useQuery({
    queryKey: portfolioValuation ? ['investment', Number(id), 'performance', 'portfolio'] : ['investment', Number(id), 'performance'],
    queryFn: () => portfolioValuation ? investmentApi.getPerformanceById(id, true) : investmentApi.getPerformanceById(id),
    enabled: Boolean(id) && enabled,
  });
};

export const useInvestmentEventsByInvestment = (
  investmentId: string | number,
  enabled = true,
) => {
  return useQuery({
    queryKey: ['investment-events', Number(investmentId)],
    queryFn: () => investmentEventsApi.getByInvestmentId(investmentId),
    enabled: Boolean(investmentId) && enabled,
  });
};

export const useInvestmentSnapshotsByInvestment = (
  investmentId: string | number,
  enabled = true,
) => {
  return useQuery({
    queryKey: ['investment-snapshots', Number(investmentId)],
    queryFn: () => valuationSnapshotsApi.getByInvestment(investmentId),
    enabled: Boolean(investmentId) && enabled,
  });
};

export const useInvestmentDashboardAnalytics = (enabled = true) => {
  return useQuery<InvestmentDashboardWidgetResponse>({
    queryKey: ['investments', 'dashboard'],
    queryFn: () => investmentApi.getDashboardAnalytics(),
    enabled,
  });
};

export const useInvestmentMetadata = (enabled = true) => {
  return useQuery<InvestmentMetadataResponse>({
    ...getMetadataQueryOptions,
    enabled,
  });
};

export const useInvestmentReferenceData = () => {
  const pushNotification = useNotificationStore((state) => state.pushNotification);
  const queryClient = useQueryClient();

  const query = useQuery<InvestmentReferenceData>({
    queryKey: ['investments', 'reference-data'],
    queryFn: async () => {
      const [taxonomyNodes, accounts, metadata] = await Promise.all([
        investmentAssetTaxonomyApi.getAll(),
        queryClient.fetchQuery({
          queryKey: ['financial-accounts'],
          queryFn: async () => {
            const accounts = await getFinancialAccounts();
            if (!Array.isArray(accounts)) throw new Error('Failed to load financial accounts');
            return accounts;
          },
          staleTime: 30_000,
        }),
        queryClient.fetchQuery(getMetadataQueryOptions),
      ]);

      const assetConfigs =
        (metadata as InvestmentMetadataResponse | undefined)?.asset_configs;

      return {
        taxonomyNodes: Array.isArray(taxonomyNodes) ? taxonomyNodes : [],
        accounts: Array.isArray(accounts) ? accounts : [],
        assetTypeConfigs: Array.isArray(assetConfigs)
          ? assetConfigs
          : [],
      };
    },
  });

  useEffect(() => {
    if (!query.error) return;
    pushNotification({ type: 'error', message: 'Failed to load investment reference data' });
  }, [query.error, pushNotification]);

  return {
    taxonomyNodes: query.data?.taxonomyNodes || [],
    accounts: query.data?.accounts || [],
    assetTypeConfigs: query.data?.assetTypeConfigs || [],
    loading: query.isLoading,
    error: query.error,
    ready: query.data != null,
    reload: query.refetch,
  };
};

export const useCreateInvestment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateInvestmentDto) => investmentApi.create(data),
    onSuccess: (savedInvestment) => {
      invalidateInvestmentSummaryQueries(queryClient);
      invalidateInvestmentDetailQuery(queryClient, savedInvestment?.id);
    },
  });
};

export const useUpdateInvestment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string | number;
      data: UpdateInvestmentDto;
    }) => investmentApi.update(id, data),
    onSuccess: (_savedInvestment, variables) => {
      invalidateInvestmentSummaryQueries(queryClient);
      invalidateInvestmentDetailQuery(queryClient, variables.id);
    },
  });
};

export const useDeleteInvestment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string | number) => investmentApi.delete(id),
    onSuccess: (_result, id) => {
      invalidateInvestmentSummaryQueries(queryClient);
      queryClient.removeQueries({ queryKey: ['investment', Number(id)] });
    },
  });
};

export const useSaveInvestment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      payload,
      selectedInvestmentId,
    }: {
      payload: CreateInvestmentDto;
      selectedInvestmentId?: string | number | null;
    }) => saveInvestment({ payload, selectedInvestmentId }),
    onSuccess: (savedInvestment, variables) => {
      invalidateInvestmentSummaryQueries(queryClient);
      invalidateInvestmentDetailQuery(
        queryClient,
        variables.selectedInvestmentId ?? savedInvestment?.id,
      );
    },
  });
};

export const useRemoveInvestment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string | number) => removeInvestment(id),
    onSuccess: (_result, id) => {
      invalidateInvestmentSummaryQueries(queryClient);
      queryClient.removeQueries({ queryKey: ['investment', Number(id)] });
    },
  });
};

export const useInvestmentSummaryPageData = (
  params: InvestmentListParams = { page: 1, limit: 25 },
) => {
  const pushNotification = useNotificationStore((state) => state.pushNotification);

  const query = useInvestmentSummaryData(params);

  useEffect(() => {
    if (!query.error) return;
    pushNotification({ type: 'error', message: 'Failed to load investments' });
  }, [query.error, pushNotification]);

  return {
    investments: Array.isArray(query.data?.data) ? query.data.data : [],
    pagination: query.data?.pagination ?? {
      page: params.page,
      limit: params.limit,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
    },
    loading: query.isLoading,
    error: query.error,
    reload: query.refetch,
  };
};

export const useInvestmentPageData = () => useInvestmentSummaryPageData();
