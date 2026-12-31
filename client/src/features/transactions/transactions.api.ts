import apiClient from "../../api/client";
import type {
  Transaction,
  CreateTransactionDto,
  UpdateTransactionDto,
  TransactionListQuery,
  TransactionListResponse,
  TransactionScopeQuery,
  TransactionReportingResponse,
} from "./transaction.types";

const getTransactionById = async (id: string): Promise<Transaction> => {
  const response = await apiClient.get(`/transactions/${id}`);
  return response.data;
};

const createTransaction = async (
  data: CreateTransactionDto,
): Promise<Transaction> => {
  const response = await apiClient.post("/transactions", data);
  return response.data;
};

const updateTransaction = async (
  id: string,
  data: UpdateTransactionDto,
): Promise<Transaction> => {
  const response = await apiClient.patch(`/transactions/${id}`, data);
  return response.data;
};

const deleteTransaction = async (id: string): Promise<void> => {
  await apiClient.delete(`/transactions/${id}`);
};

const getTransactionPage = async (
  query: TransactionListQuery,
): Promise<TransactionListResponse> => {
  const response = await apiClient.get("/transactions", { params: query });
  return response.data;
};

const getTransactionHistory = async (
  filters: Omit<TransactionListQuery, "page" | "limit"> = {},
): Promise<TransactionListResponse["data"]> => {
  const transactions: TransactionListResponse["data"] = [];
  let page = 1;
  // Category insights, goal history and linking options require complete history.
  while (true) {
    const response = await getTransactionPage({ ...filters, page, limit: 100 });
    if (
      !Array.isArray(response?.data) ||
      response.pagination?.page !== page ||
      typeof response.pagination.hasNextPage !== "boolean" ||
      (response.pagination.hasNextPage && response.data.length === 0)
    ) {
      throw new Error("Failed to load complete transaction history");
    }
    transactions.push(...response.data);
    if (!response.pagination.hasNextPage) return transactions;
    page += 1;
  }
};

export const transactionApi = {
  getReporting: async (scope: TransactionScopeQuery): Promise<TransactionReportingResponse> => {
    const response = await apiClient.get<TransactionReportingResponse>("/transactions/reporting", { params: scope });
    return response.data;
  },

  getPage: getTransactionPage,

  getHistory: getTransactionHistory,

  getById: getTransactionById,

  create: createTransaction,

  update: updateTransaction,

  delete: deleteTransaction,

  getByDateRange: async (
    startDate: string,
    endDate: string,
  ): Promise<Transaction[]> => {
    const response = await apiClient.get(
      `/transactions/date-range?startDate=${startDate}&endDate=${endDate}`,
    );
    return response.data;
  },
};

export default transactionApi;
