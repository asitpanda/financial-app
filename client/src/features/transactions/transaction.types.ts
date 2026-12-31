export interface Transaction {
  id: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER" | "INVESTMENT";
  amount: number;
  category?: string | null;
  categoryId?: string | number | null;
  categoryLabelSnapshot?: string;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  source?: string;
  sourceAccountId?: number | null;
  destinationAccountId?: number | null;
  date: string;
  notes?: string;
  goalId?: string | number | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
  investment?: {
    id: number;
    name: string;
    institutionName?: string | null;
  } | null;
  investmentEventType?: string | null;
}

export interface CreateTransactionDto {
  type: "INCOME" | "EXPENSE" | "TRANSFER" | "INVESTMENT";
  amount: number;
  categoryId?: number | null;
  categoryLabelSnapshot?: string | null;
  sourceAccountId?: number | null;
  destinationAccountId?: number | null;
  date: string;
  notes?: string;
  goalId?: number | null;
}

export interface UpdateTransactionDto extends Partial<CreateTransactionDto> {}

export interface TransactionRecord extends Transaction {
  _id?: string;
}

export type TransactionPeriod =
  | "all"
  | "custom"
  | "last7"
  | "last30"
  | "lastMonth"
  | "thisMonth"
  | "thisYear"
  | "currentFinancialYear"
  | "previousFinancialYear";

export interface TransactionScopeQuery {
  accountId?: number;
  period?: TransactionPeriod;
  fromDate?: string;
  toDate?: string;
}

export interface TransactionListQuery extends TransactionScopeQuery {
  page: number;
  limit: number;
  search?: string;
  type?: Transaction["type"];
  categoryId?: number;
  sortBy?: "date" | "amount" | "createdAt";
  sortDirection?: "asc" | "desc";
}

export interface TransactionListRow extends TransactionRecord {
  debitAmount: number | null;
  creditAmount: number | null;
  balanceAfter: number | null;
  accountBalancesAfter: TransactionAccountBalanceAfter[];
  financialClassification: TransactionFinancialClassification;
  financialUnavailableReason: string | null;
}

export interface TransactionAccountBalance {
  accountId: number;
  accountName: string;
  currency: string | null;
  balance: number | null;
}

export interface TransactionAccountBalanceAfter extends TransactionAccountBalance {
  debitAmount: number | null;
  creditAmount: number | null;
}

export type TransactionFinancialClassification =
  | "ORDINARY_INCOME"
  | "EXPENSE"
  | "INVESTMENT_FUNDING"
  | "INVESTMENT_RECEIPT"
  | "INSURANCE_PREMIUM"
  | "INSURANCE_BENEFIT"
  | "INTERNAL_TRANSFER"
  | "NON_CASH"
  | "UNVERIFIED";

export interface TransactionListResponse {
  data: TransactionListRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}

export interface TransactionMovementBreakdownItem {
  key: Exclude<TransactionFinancialClassification, "NON_CASH" | "UNVERIFIED" | "INTERNAL_TRANSFER">
    | "INCOMING_TRANSFER" | "OUTGOING_TRANSFER";
  label: string;
  amount: number | null;
  percentage: number | null;
}

export interface TransactionReportingResponse {
  context: {
    accountId: number | null;
    accountIds: number[];
    currency: string | null;
    multiCurrency: boolean;
    from: string;
    to: string;
    asOf: string;
    timezone: string;
    fiscalYearStartMonth: number;
    granularity: "DAY" | "MONTH" | "YEAR";
    availableFrom: string | null;
    historyQuality: "partial";
    unavailableReasons: string[];
  };
  kpis: {
    openingBalance: number | null;
    moneyIn: number | null;
    moneyOut: number | null;
    closingBalance: number | null;
  };
  netCashMovement: number | null;
  cashBalanceTrend: Array<{
    date: string;
    balance: number | null;
    position: "opening" | "closing";
  }>;
  cashFlowTrend: Array<{
    key: string;
    label: string;
    from: string;
    to: string;
    moneyIn: number | null;
    moneyOut: number | null;
  }>;
  financialMovementBreakdown: {
    moneyIn: TransactionMovementBreakdownItem[];
    moneyOut: TransactionMovementBreakdownItem[];
  };
}

export interface TransactionSavePayload {
  type?: "INCOME" | "EXPENSE" | "TRANSFER";
  amount?: number;
  category?: string;
  categoryId?: string | number | null;
  source?: string;
  destination?: string;
  date?: Date | string;
  notes?: string;
  goalId?: string | number | null;
  investmentId?: string | number | null;
}
