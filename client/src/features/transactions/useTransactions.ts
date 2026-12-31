import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import transactionApi from "./transactions.api";
import { saveTransaction } from "./transactions.service";
import { getCategories } from "../categories/categories.api";
import { getGoals } from "../goals/goals.api";
import { getFinancialAccounts } from "../accounts/financialAccounts.api";
import type { FinancialAccountRecord } from "../accounts/types/account.types";
import { useNotificationStore } from "../../store/notificationStore";
import { getRuntimeErrorMessage } from "../../utils/errorMessage";
import type { Goal } from "../../types";
import type {
  CreateTransactionDto,
  UpdateTransactionDto,
  TransactionRecord,
  TransactionListQuery,
  TransactionListResponse,
  TransactionSavePayload,
  TransactionScopeQuery,
} from "./transaction.types";

interface TransactionGoalRecord extends Goal {
  _id?: string;
}

interface TransactionReferenceData {
  categories: Array<{
    id: string;
    name: string;
    type: "income" | "expense" | "goal";
  }>;
  goals: TransactionGoalRecord[];
  accounts: FinancialAccountRecord[];
}

export const useTransactionHistory = (
  filters: Omit<TransactionListQuery, "page" | "limit">,
  enabled = true,
) => {
  return useQuery({
    queryKey: ["transactions", "history", filters],
    queryFn: () => transactionApi.getHistory(filters),
    enabled,
  });
};

export const useTransactionReporting = (scope: TransactionScopeQuery, enabled = true) => {
  const pushNotification = useNotificationStore((state) => state.pushNotification);
  const query = useQuery({
    queryKey: ["transactions", "reporting", scope],
    queryFn: () => transactionApi.getReporting(scope),
    enabled,
  });
  useEffect(() => {
    if (query.error) {
      pushNotification({
        type: "error",
        message: getRuntimeErrorMessage(query.error, "Failed to load transaction reporting"),
      });
    }
  }, [query.error, pushNotification]);
  return query;
};

export const useTransaction = (id: string) => {
  return useQuery({
    queryKey: ["transaction", id],
    queryFn: () => transactionApi.getById(id),
    enabled: !!id,
  });
};

export const useCreateTransaction = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTransactionDto) => transactionApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["financial-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
      queryClient.invalidateQueries({ queryKey: ["goal"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["investments", "dashboard"] });
    },
  });
};

export const useUpdateTransaction = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTransactionDto }) =>
      transactionApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["financial-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
      queryClient.invalidateQueries({ queryKey: ["goal"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["investments", "dashboard"] });
    },
  });
};

export const useSaveTransaction = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      payload,
      selectedTransaction,
    }: {
      payload: TransactionSavePayload;
      selectedTransaction?: TransactionRecord | null;
    }) => saveTransaction({ payload, selectedTransaction }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["financial-accounts"] }),
        queryClient.invalidateQueries({ queryKey: ["goals"] }),
        queryClient.invalidateQueries({ queryKey: ["goal"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["investments", "dashboard"] }),
      ]);
    },
  });
};

export const useRemoveTransaction = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => transactionApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["financial-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
      queryClient.invalidateQueries({ queryKey: ["goal"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["investments", "dashboard"] });
    },
  });
};

export const useTransactionsByDateRange = (
  startDate: string,
  endDate: string,
) => {
  return useQuery({
    queryKey: ["transactions", "dateRange", startDate, endDate],
    queryFn: () => transactionApi.getByDateRange(startDate, endDate),
    enabled: !!startDate && !!endDate,
  });
};

export const useTransactionReferenceData = (enabled = true) =>
  useQuery<TransactionReferenceData>({
    queryKey: ["transactions", "reference-data"],
    enabled,
    queryFn: async () => {
      const [cs, gs, ac] = await Promise.all([
        getCategories(),
        getGoals(),
        getFinancialAccounts(),
      ]);

      return {
        categories: Array.isArray(cs) ? cs : [],
        goals: Array.isArray(gs) ? gs : [],
        accounts: Array.isArray(ac) ? ac : [],
      };
    },
  });

export const useTransactionPageData = (
  listQuery: TransactionListQuery = { page: 1, limit: 25 },
  enabled = true,
) => {
  const pushNotification = useNotificationStore(
    (state) => state.pushNotification,
  );
  const referenceQuery = useTransactionReferenceData();

  const listQueryResult = useQuery<TransactionListResponse>({
    queryKey: ["transactions", "list", listQuery],
    queryFn: () => transactionApi.getPage(listQuery),
    enabled,
  });

  useEffect(() => {
    if (!referenceQuery.error && !listQueryResult.error) return;
    pushNotification({ type: "error", message: "Failed to load transactions" });
  }, [referenceQuery.error, listQueryResult.error, pushNotification]);

  const reload = async () => {
    await Promise.all([
      referenceQuery.refetch(),
      ...(enabled ? [listQueryResult.refetch()] : []),
    ]);
  };

  return {
    transactions: listQueryResult.data?.data || [],
    pagination: listQueryResult.data?.pagination,
    categories: referenceQuery.data?.categories || [],
    goals: referenceQuery.data?.goals || [],
    accounts: referenceQuery.data?.accounts || [],
    loading: listQueryResult.isLoading || referenceQuery.isLoading,
    fetching: listQueryResult.isFetching,
    referenceLoading: referenceQuery.isLoading,
    referenceError: referenceQuery.error,
    error: referenceQuery.error || listQueryResult.error,
    reload,
  };
};
