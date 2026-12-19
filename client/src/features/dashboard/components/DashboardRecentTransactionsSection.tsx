import Icon from "@mdi/react";
import { Alert, Box, Button, Typography } from "@mui/material";
import { SectionCard } from "../../../components/common";
import { getIconPathByKey } from "../../../constants/categoryIcons";
import type { CategoryRecord } from "../../categories/categories.types";
import type { TransactionRecord } from "../../transactions/transaction.types";
import { alpha, useTheme } from "@mui/material/styles";

interface DashboardRecentTransactionsSectionProps {
  height?: number;
  unavailable?: boolean;
  recentTransactions: TransactionRecord[];
  categoryLookup?: Map<string, CategoryRecord>;
  actionLoading?: boolean;
  onRetry?: () => void;
  onOpenTransactions: () => void;
  onAddTransaction: () => void;
}

const TRANSACTION_PRESENTATION = {
  INCOME: { label: "Income", icon: "briefcase", sign: "+" },
  EXPENSE: { label: "Expense", icon: "cart", sign: "-" },
  TRANSFER: { label: "Transfer", icon: "cash", sign: "" },
  INVESTMENT: { label: "Investment activity", icon: "briefcase", sign: "" },
};

import { useCurrencyFormatter } from "../../../utils/currency";
import { useDateFormatter } from "../../../utils/date";

const getTransactionId = (transaction: TransactionRecord) =>
  transaction?._id || transaction?.id;

export default function DashboardRecentTransactionsSection({
  height,
  unavailable = false,
  recentTransactions,
  categoryLookup,
  actionLoading = false,
  onRetry,
  onOpenTransactions,
  onAddTransaction,
}: DashboardRecentTransactionsSectionProps) {
  const theme = useTheme();
  const formatCurrency = useCurrencyFormatter();
  const formatShortDate = useDateFormatter("Unavailable");

  return (
    <SectionCard height={height}
      title="Recent Transactions"
      info="Latest 10 recorded transactions, with their recorded dates and amounts. Scroll to see more entries. Transfers and investment activity remain distinct from ordinary income and expenses. Missing amounts or dates are unavailable, not zero or today's date."
      action={
        <Button
          size="small"
          onClick={onOpenTransactions}
          sx={{ height: 32 }}
        >
          View All
        </Button>
      }
      empty={!unavailable && !actionLoading && recentTransactions.length === 0}
      emptyState={{
        title: "No recent transactions",
        description: "No recorded transactions are available.",
        actionLabel: "Add Transaction",
        onAction: onAddTransaction,
      }}
    >
      {unavailable ? <Alert severity="error" action={onRetry ? <Button onClick={onRetry}>Retry transactions</Button> : undefined}>Transactions could not be loaded.</Alert> : <Box sx={{ '& > * + *': { borderTop: '1px solid', borderColor: 'divider' } }}>
        {recentTransactions.map((transaction) => {
          const amount = transaction.amount;
          const presentation = TRANSACTION_PRESENTATION[transaction.type] ?? { label: "Transaction", icon: "cash", sign: "" };
          const matchedCategory = categoryLookup?.get(String(transaction.categoryId ?? "").trim().toLowerCase()) ?? categoryLookup?.get(
            String(transaction.category || transaction.categoryId || "")
              .trim()
              .toLowerCase(),
          );
          const iconKey = transaction.categoryIcon || matchedCategory?.icon || presentation.icon;
          const iconPath =
            getIconPathByKey(iconKey) || getIconPathByKey("cash") || "";
          const categoryColor = transaction.categoryColor || matchedCategory?.color || theme.palette.primary.main;
          const iconContainerStyle = {
            backgroundColor: alpha(categoryColor, 0.12),
            color: categoryColor,
          };

          return (
            <Box
              key={getTransactionId(transaction)}
              sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, py: 2, pr: 2 }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-base font-semibold"
                  style={iconContainerStyle}
                >
                  <Icon path={iconPath} size={0.82} color="currentColor" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold" style={{ color: theme.palette.text.primary }}>
                       {transaction.categoryLabelSnapshot || transaction.categoryName || transaction.category || "Transaction"}
                  </div>
                  <div className="text-xs" style={{ color: theme.palette.text.secondary }}>
                      {presentation.label}
                  </div>
                </div>
              </div>
              <Box sx={{ minWidth: 0, flexShrink: 0, maxWidth: '55%', textAlign: 'right', overflowWrap: 'anywhere' }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {amount != null && Number.isFinite(amount) ? `${presentation.sign}${formatCurrency(amount)}` : "Unavailable"}
                </Typography>
                <div className="mt-1 text-xs" style={{ color: theme.palette.text.secondary }}>
                  {formatShortDate(
                    transaction.date,
                  )}
                </div>
              </Box>
            </Box>
          );
        })}
      </Box>}
    </SectionCard>
  );
}
