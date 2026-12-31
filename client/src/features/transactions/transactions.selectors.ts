import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import type {
  TransactionAccountBalanceAfter,
  TransactionFinancialClassification,
  TransactionListRow,
  TransactionRecord,
} from "./transaction.types";
import { formatDate as formatPreferenceDate } from "../../utils/date";

export const getTransactionReportingDate = (value: string, timeZone: string): string => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(value)).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

interface TransactionFilterInput {
  dateRange: [Dayjs | null, Dayjs | null];
  typeFilter: string;
  categoryFilter: string;
  sourceAccountFilter: string;
  destinationAccountFilter: string;
  search: string;
  goalNameById: Record<string, string>;
  accountNameById: Record<number, string>;
}

interface TransactionInsights {
  totalIncome: number;
  totalExpense: number;
  transactionCount: number;
  net: number;
}

interface TransactionTableRow {
  id: string;
  transactionId: string;
  tx: TransactionRecord;
  date: Date;
  dateLabel: string;
  category: string;
  source: string;
  destination: string;
  type: string;
  amount: number;
  notes: string;
  investment: string;
  investmentEventType: string;
  debitAmount: number | null;
  creditAmount: number | null;
  balanceAfter: number | null;
  accountBalancesAfter: TransactionAccountBalanceAfter[];
  financialClassification: TransactionFinancialClassification | null;
  financialUnavailableReason: string | null;
}

export const getSortedTransactions = (transactions: TransactionRecord[]) => {
  return [...transactions].sort(
    (a: TransactionRecord, b: TransactionRecord) =>
      new Date(b.date || b.createdAt).getTime() -
      new Date(a.date || a.createdAt).getTime(),
  );
};

export const getFilteredTransactions = (
  sortedTransactions: TransactionRecord[],
  {
    dateRange,
    typeFilter,
    categoryFilter,
    sourceAccountFilter,
    destinationAccountFilter,
    search,
    goalNameById,
    accountNameById,
  }: TransactionFilterInput,
) => {
  const [from, to] = dateRange;

  return sortedTransactions.filter((tx: TransactionRecord) => {
    const date = new Date(tx.date || tx.createdAt || Date.now());
    const txDate = dayjs(date);
    const goalName = tx.goalId
      ? goalNameById[String(tx.goalId)] || "Linked goal removed"
      : "";
    const txCategory = tx.category || tx.categoryLabelSnapshot || "";
    const sourceLabel =
      accountNameById[Number(tx.sourceAccountId)] ||
      tx.source ||
      (tx.sourceAccountId != null
        ? String(tx.sourceAccountId)
        : "Unknown source");

    if (from && txDate.isBefore(from.startOf("day"))) return false;
    if (to && txDate.isAfter(to.endOf("day"))) return false;

    if (typeFilter !== "all" && tx.type !== typeFilter) return false;
    if (categoryFilter !== "all" && txCategory !== categoryFilter) return false;
    if (
      sourceAccountFilter !== "all" &&
      String(tx.sourceAccountId) !== sourceAccountFilter
    )
      return false;
    if (
      destinationAccountFilter !== "all" &&
      String(tx.destinationAccountId) !== destinationAccountFilter
    )
      return false;

    const haystack =
      `${txCategory} ${tx.type || ""} ${sourceLabel} ${goalName} ${tx.notes || ""}`.toLowerCase();
    if (search.trim() && !haystack.includes(search.trim().toLowerCase()))
      return false;

    return true;
  });
};

export const getTransactionInsights = (
  filteredTransactions: TransactionRecord[],
): TransactionInsights => {
  const summary = filteredTransactions.reduce(
    (acc: Omit<TransactionInsights, "net">, tx: TransactionRecord) => {
      const amount = Number(tx.amount || 0);
      const isExpense = tx.type === "EXPENSE";

      if (isExpense) {
        acc.totalExpense += amount;
      } else {
        acc.totalIncome += amount;
      }

      acc.transactionCount += 1;

      return acc;
    },
    { totalIncome: 0, totalExpense: 0, transactionCount: 0 },
  );

  return {
    ...summary,
    net: summary.totalIncome - summary.totalExpense,
  };
};

export const getTransactionRows = (
  tableTransactions: Array<TransactionListRow | TransactionRecord>,
  accountNameById: Record<number, string>,
  getTransactionId: (tx: TransactionRecord) => string,
  formatDate: (value: Date | string) => string = formatPreferenceDate,
): TransactionTableRow[] => {
  return tableTransactions.map((tx) => {
    const txDate = new Date(tx.date || tx.createdAt || Date.now());
    const txId = getTransactionId(tx);

    return {
      id: txId,
      transactionId: txId,
      tx,
      date: txDate,
      dateLabel: formatDate(tx.date || tx.createdAt || txDate),
      category: tx.category || tx.categoryLabelSnapshot || tx.categoryName || "Uncategorized",
      source:
        accountNameById[Number(tx.sourceAccountId)] ||
        (tx.source && tx.source !== String(tx.sourceAccountId)
          ? tx.source
          : tx.sourceAccountId != null ? "Unknown source" : "No source"),
      destination:
        accountNameById[Number(tx.destinationAccountId)] ||
        (tx.destinationAccountId != null ? "Unknown destination" : "No destination"),
      type: tx.type || "unknown",
      amount: Number(tx.amount || 0),
      notes: tx.notes || "",
      investment: tx.investment?.name || "—",
      investmentEventType: tx.investmentEventType || "—",
      debitAmount: "debitAmount" in tx ? tx.debitAmount : null,
      creditAmount: "creditAmount" in tx ? tx.creditAmount : null,
      balanceAfter: "balanceAfter" in tx ? tx.balanceAfter : null,
      accountBalancesAfter: "accountBalancesAfter" in tx ? tx.accountBalancesAfter : [],
      financialClassification: "financialClassification" in tx ? tx.financialClassification : null,
      financialUnavailableReason: "financialUnavailableReason" in tx ? tx.financialUnavailableReason : null,
    };
  });
};
