import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@mdi/react";
import {
  mdiDeleteOutline,
  mdiEyeOutline,
  mdiPencilOutline,
  mdiViewColumnOutline,
} from "@mdi/js";
import { Alert, Box, IconButton, Skeleton, Tooltip, Typography } from "@mui/material";
import { ColumnsPanelTrigger, Toolbar } from "@mui/x-data-grid";
import dayjs, { type Dayjs } from "dayjs";
import TransactionsAddEditDrawer from "./components/TransactionsAddEditDrawer";
import TransactionCreateDrawer from './components/TransactionCreateDrawer';
import { TransactionMovementBreakdown, TransactionTrendChart } from "./components/TransactionReportingCharts";
import { useHeaderAction } from "../../hooks/useHeaderAction";
import { useViewportTableHeight } from "../../hooks/useViewportTableHeight";
import {
  useRemoveTransaction,
  useSaveTransaction,
  useTransactionPageData,
  useTransactionReporting,
} from "./useTransactions";
import {
  DataTable,
  EmptyState,
  FilterBar,
  KpiCard,
  LabeledDateField,
  LabeledSelectField,
  SearchBar,
  SectionCard,
  StatusChip,
} from "../../components/common";
import AppButton from "../../components/common/AppButton";
import { ConfirmDialog } from "../../components/dialogs";
import { TransactionViewDrawer } from "./components/TransactionViewDrawer";
import { useDrawerStore } from "../../store/drawerStore";
import { useDialogStore } from "../../store/dialogStore";
import { useNotificationStore } from "../../store/notificationStore";
import {
  closeDialog,
  closeDrawer,
  navigateTo,
  openDialog,
  openDrawer,
} from "../../services/navigation";
import {
  getTransactionRows,
  getTransactionReportingDate,
} from "./transactions.selectors";
import type { GridColDef, GridColumnVisibilityModel, GridRowHeightParams, GridSortModel } from "@mui/x-data-grid/models";
import type {
  TransactionRecord,
  TransactionListQuery,
  TransactionPeriod,
  TransactionSavePayload,
  TransactionScopeQuery,
} from "./transaction.types";

type DateRangeShortcut = TransactionPeriod;

const TYPE_LABELS: Record<TransactionRecord["type"], string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  INVESTMENT: "Investment",
};

function TransactionGridToolbar() {
  return (
    <Toolbar aria-label="Transaction grid tools">
      <ColumnsPanelTrigger
        render={<AppButton size="small" startIcon={<Icon path={mdiViewColumnOutline} size={0.8} />} />}
      >
        Columns
      </ColumnsPanelTrigger>
    </Toolbar>
  );
}

interface TransactionDialogPayload {
  entity?: string;
  id?: string | number;
}

interface TransactionsProps {
  prefetchedTransactions?: TransactionRecord[];
  prefillFilter?: unknown;
}

interface DateFilterState {
  dateRange: [Dayjs | null, Dayjs | null];
  dateRangeShortcut: DateRangeShortcut;
}

type PrefillFilter = {
  mode?: "monthly" | "yearly";
  fiscalYearStart?: number;
  month?: number;
};

type TransactionTableRow = ReturnType<typeof getTransactionRows>[number];

const getTransactionRowHeight = ({ model }: GridRowHeightParams<TransactionTableRow>) =>
  model.accountBalancesAfter.length > 1 ? 96 : 64;

const resolveFiscalMonthYear = (fiscalYearStart: number, monthIndex: number) => {
  const year = monthIndex >= 3 ? fiscalYearStart : fiscalYearStart + 1;
  return { year, month: monthIndex };
};

const getInitialDateFilter = (prefillFilter: unknown): DateFilterState => {
  if (prefillFilter && typeof prefillFilter === "object") {
    const { mode, fiscalYearStart, month } = prefillFilter as PrefillFilter;

    if (mode === "monthly" && Number.isInteger(fiscalYearStart) && Number.isInteger(month)) {
      const resolved = resolveFiscalMonthYear(Number(fiscalYearStart), Number(month));
      const start = dayjs(new Date(resolved.year, resolved.month, 1)).startOf("month");
      const end = start.endOf("month");
      return { dateRange: [start, end], dateRangeShortcut: "custom" };
    }

    if (mode === "yearly" && Number.isInteger(fiscalYearStart)) {
      const start = dayjs(new Date(Number(fiscalYearStart), 3, 1)).startOf("day");
      const end = start.add(1, "year").subtract(1, "day").endOf("day");
      return { dateRange: [start, end], dateRangeShortcut: "custom" };
    }
  }

  return { dateRange: [null, null], dateRangeShortcut: "all" };
};

const getGoalId = (goal: { _id?: string; id?: string }) =>
  String(goal._id || goal.id || "");

const getTransactionId = (tx: TransactionRecord): string =>
  String(tx._id || tx.id);

import { useCurrencyFormatter } from "../../utils/currency";
import { useDateFormatter } from "../../utils/date";
import { getRuntimeErrorMessage } from "../../utils/errorMessage";

export default function Transactions({
  prefillFilter = null,
}: TransactionsProps) {
  const formatCurrency = useCurrencyFormatter();
  const formatDate = useDateFormatter();
  const transactionTableRef = useRef<HTMLDivElement | null>(null);
  const [uiError, setUiError] = useState<string>("");
  const pushNotification = useNotificationStore(
    (state) => state.pushNotification,
  );
  const saveTransactionMutation = useSaveTransaction();
  const deleteTransactionMutation = useRemoveTransaction();

  const drawerOpen = useDrawerStore((state) => state.open);
  const drawerType = useDrawerStore((state) => state.type);
  const drawerMode = useDrawerStore((state) => state.mode);
  const drawerEntityId = useDrawerStore((state) => state.entityId);

  const dialogOpen = useDialogStore((state) => state.open);
  const dialogType = useDialogStore((state) => state.type);
  const dialogPayload = useDialogStore((state) => state.payload);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>(
    () => getInitialDateFilter(prefillFilter).dateRange,
  );
  const [dateRangeShortcut, setDateRangeShortcut] =
    useState<DateRangeShortcut>(() => getInitialDateFilter(prefillFilter).dateRangeShortcut);
  const [columnVisibilityByMode, setColumnVisibilityByMode] = useState<{
    all: GridColumnVisibilityModel;
    account: GridColumnVisibilityModel;
  }>({
    all: {
      category: false, investment: false, source: true, destination: true,
      balanceAfter: true,
    },
    account: {
      category: false, investment: false, source: false, destination: false,
      balanceAfter: true,
    },
  });
  const [paginationModel, setPaginationModel] = useState({
    page: 0,
    pageSize: 25,
  });
  const [sortModel, setSortModel] = useState<GridSortModel>([
    { field: "date", sort: "desc" },
  ]);
  const resetPage = useCallback(() => {
    setPaginationModel((previous) => ({ ...previous, page: 0 }));
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setDebouncedSearch(search), 350);
    return () => window.clearTimeout(timeoutId);
  }, [search]);

  useEffect(() => {
    const initialDateFilter = getInitialDateFilter(prefillFilter);
    setDateRange(initialDateFilter.dateRange);
    setDateRangeShortcut(initialDateFilter.dateRangeShortcut);
    resetPage();
  }, [prefillFilter, resetPage]);

  const handleResetFilters = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
    setTypeFilter("all");
    setCategoryFilter("all");
    resetPage();
  }, [resetPage]);

  const applyDateRangeShortcut = (shortcut: DateRangeShortcut) => {
    resetPage();
    setDateRangeShortcut(shortcut);

    if (shortcut !== "custom") setDateRange([null, null]);
  };

  const customRangeError = dateRangeShortcut !== "custom"
    ? ""
    : !dateRange[0]?.isValid() || !dateRange[1]?.isValid()
      ? "Choose valid From and To dates to load transactions."
      : dateRange[0].isAfter(dateRange[1], "day")
        ? "From date must be on or before To date."
        : "";
  const scopeQuery = useMemo<TransactionScopeQuery>(() => ({
    accountId: accountFilter === "all" ? undefined : Number(accountFilter),
    period: dateRangeShortcut,
    fromDate: dateRangeShortcut === "custom" && dateRange[0]?.isValid()
      ? dateRange[0].format("YYYY-MM-DD") : undefined,
    toDate: dateRangeShortcut === "custom" && dateRange[1]?.isValid()
      ? dateRange[1].format("YYYY-MM-DD") : undefined,
  }), [accountFilter, dateRangeShortcut, dateRange]);
  const reportingQuery = useTransactionReporting(scopeQuery, !customRangeError);
  const report = customRangeError || reportingQuery.isError ? undefined : reportingQuery.data;
  const reportingLoading = !customRangeError && (reportingQuery.isPending || reportingQuery.isFetching);
  const listQuery = useMemo<TransactionListQuery>(() => ({
    ...scopeQuery,
    page: paginationModel.page + 1,
    limit: paginationModel.pageSize,
    search: debouncedSearch.trim() || undefined,
    type: typeFilter === "all" ? undefined : typeFilter as TransactionRecord["type"],
    categoryId: categoryFilter === "all" ? undefined : Number(categoryFilter),
    sortBy: "date",
    sortDirection: sortModel[0]?.sort ?? undefined,
  }), [
    paginationModel,
    debouncedSearch,
    typeFilter,
    categoryFilter,
    scopeQuery,
    sortModel,
  ]);

  const {
    transactions,
    pagination,
    categories,
    goals,
    accounts,
    loading,
    fetching,
    referenceLoading,
    referenceError,
    error: pageDataError,
    reload,
  } = useTransactionPageData(listQuery, !customRangeError);
  const errorMessage =
    uiError || (pageDataError ? "Failed to load transactions" : "");

  const categoryOptions = useMemo(
    () => [
      { value: "all", label: "All Categories" },
      ...categories
        .filter((category) => category?.type === "income" || category?.type === "expense")
        .map((category) => ({ value: String(category.id), label: category.name })),
    ],
    [categories],
  );

  const goalNameById = useMemo(() => {
    return goals.reduce((acc: Record<string, string>, goal) => {
      acc[getGoalId(goal)] = goal.name || "Untitled Goal";
      return acc;
    }, {});
  }, [goals]);

  const accountNameById = useMemo(() => {
    return accounts.reduce((acc: Record<number, string>, account) => {
      acc[Number(account.id)] =
        account.displayName || account.institutionName || account.name || "";
      return acc;
    }, {});
  }, [accounts]);

  const accountCurrencyById = useMemo(() => {
    return accounts.reduce((acc: Record<number, string>, account) => {
      acc[Number(account.id)] = account.currency;
      return acc;
    }, {});
  }, [accounts]);

  const selectedAccount = accounts.find(
    (account) => String(account.id) === accountFilter,
  );
  const columnMode = accountFilter === "all" ? "all" : "account";
  const rowCountRef = useRef(0);
  const rowCount = useMemo(() => {
    if (pagination) rowCountRef.current = pagination.total;
    return rowCountRef.current;
  }, [pagination]);

  useEffect(() => {
    if (pagination && paginationModel.page > 0 && paginationModel.page >= pagination.totalPages) {
      setPaginationModel((previous) => ({
        ...previous, page: Math.max(0, pagination.totalPages - 1),
      }));
    }
  }, [pagination, paginationModel.page]);

  const accountOptions = useMemo(
    () => [
      { value: "all", label: "All Accounts" },
      ...accounts.map((account) => ({
        value: String(account.id),
        label:
          account.displayName ||
          account.institutionName ||
          account.name ||
          String(account.id),
      })),
    ],
    [accounts],
  );

  const rows = useMemo(
    () => getTransactionRows(
      transactions,
      accountNameById,
      getTransactionId,
      formatDate,
    ),
    [transactions, accountNameById, formatDate],
  );
  const tableHeight = useViewportTableHeight(transactionTableRef, {
    bottomOffset: 50,
    minHeight: 360,
    defaultHeight: 620,
    deps: [loading, errorMessage, rows.length, dateRangeShortcut, customRangeError],
  });

  const selectedTransaction = useMemo(() => {
    if (drawerType !== "transaction" || drawerMode === 'create' || !drawerEntityId) return null;
    return (
      transactions.find((tx) => getTransactionId(tx) === drawerEntityId) || null
    );
  }, [transactions, drawerType, drawerMode, drawerEntityId]);
  const selectedTransactionGoalName = selectedTransaction?.goalId
    ? goalNameById[selectedTransaction.goalId] || "Linked goal removed"
    : "No linked goal";

  const isTransactionFormDrawerOpen =
    drawerOpen &&
    drawerType === "transaction" &&
    (drawerMode === "create" || drawerMode === "edit") &&
    !(drawerMode === "edit" && selectedTransaction?.investment?.id != null);

  const isTransactionViewDrawerOpen =
    drawerOpen && drawerType === "transaction" &&
    (drawerMode === "view" ||
      (drawerMode === "edit" && selectedTransaction?.investment?.id != null));

  const handleSubmitTransaction = useCallback(
    async (payload: TransactionSavePayload) => {
      try {
        await saveTransactionMutation.mutateAsync({
          payload,
          selectedTransaction,
        });
        closeDrawer();
        setUiError("");
        pushNotification({
          type: "success",
          message: selectedTransaction
            ? "Transaction updated successfully"
            : "Transaction added successfully",
        });
        await reload();
        return null;
      } catch (error: unknown) {
        const runtimeError = error as {
          response?: { data?: { message?: unknown } };
          message?: unknown;
        };
        const runtimeMessage =
          runtimeError?.response?.data?.message ||
          runtimeError?.message ||
          (selectedTransaction
            ? "Failed to update transaction"
            : "Failed to add transaction");
        const message = Array.isArray(runtimeMessage)
          ? String(runtimeMessage[0])
          : String(runtimeMessage);

        pushNotification({ type: "error", message });
        return message;
      }
    },
    [selectedTransaction, saveTransactionMutation, reload, pushNotification],
  );

  const handleDelete = useCallback(async () => {
    const payload =
      dialogPayload && typeof dialogPayload === "object"
        ? (dialogPayload as TransactionDialogPayload)
        : null;
    const targetId = payload && payload.id ? payload.id : null;
    if (!targetId) {
      pushNotification({
        type: "error",
        message: "Failed to delete transaction",
      });
      return;
    }

    try {
      await deleteTransactionMutation.mutateAsync(String(targetId));
      closeDialog();
      setUiError("");
      pushNotification({
        type: "success",
        message: "Transaction deleted successfully",
      });
      await reload();
    } catch (error: unknown) {
      const runtimeError = error as {
        response?: { data?: { message?: unknown } };
        message?: unknown;
      };
      const runtimeMessage =
        runtimeError?.response?.data?.message ||
        runtimeError?.message ||
        "Failed to delete transaction";
      const message = Array.isArray(runtimeMessage)
        ? String(runtimeMessage[0])
        : String(runtimeMessage);
      pushNotification({ type: "error", message });
    }
  }, [dialogPayload, deleteTransactionMutation, reload, pushNotification]);

  const isTransactionDeleteDialogOpen =
    dialogOpen &&
    dialogType === "confirmDelete" &&
    dialogPayload &&
    typeof dialogPayload === "object" &&
    (dialogPayload as TransactionDialogPayload).entity === "transaction";

  const openEditDrawer = useCallback((transaction: TransactionRecord) => {
    openDrawer({
      type: "transaction",
      mode: transaction.investment?.id != null ? "view" : "edit",
      entityId: getTransactionId(transaction),
      step: "form",
    });
  }, []);

  const openViewDrawer = useCallback((transaction: TransactionRecord) => {
    openDrawer({
      type: "transaction",
      mode: "view",
      entityId: getTransactionId(transaction),
      step: "overview",
    });
  }, []);

  const getRowCurrency = useCallback((row: TransactionTableRow) => {
    const isReceipt = row.financialClassification === "ORDINARY_INCOME"
      || row.financialClassification === "INVESTMENT_RECEIPT"
      || row.financialClassification === "INSURANCE_BENEFIT"
      || row.type === "INCOME";
    const accountId = selectedAccount?.id ?? (isReceipt
      ? row.tx.destinationAccountId ?? row.tx.sourceAccountId
      : row.tx.sourceAccountId ?? row.tx.destinationAccountId);
    return row.accountBalancesAfter.find((balance) => balance.accountId === Number(accountId))?.currency
      || accountCurrencyById[Number(accountId)];
  }, [selectedAccount?.id, accountCurrencyById]);

  const formatFinancialValue = useCallback((value: number | null, currency?: string | null) =>
    value == null || !Number.isFinite(value) || !currency
      ? "Unavailable"
      : formatCurrency(value, currency, { maximumFractionDigits: 20 }),
  [formatCurrency]);

  const renderMovement = useCallback((credit: number | null, debit: number | null, currency?: string | null) => {
    if (credit == null || debit == null || !Number.isFinite(credit) || !Number.isFinite(debit)
      || credit < 0 || debit < 0 || (!currency && (credit > 0 || debit > 0))) {
      return <Typography variant="caption" color="text.secondary">Movement unavailable</Typography>;
    }
    if (credit === 0 && debit === 0) {
      return <Typography variant="caption" color="text.secondary">No cash movement</Typography>;
    }
    return (
      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, whiteSpace: "nowrap" }}>
        {credit > 0 ? (
          <Typography variant="caption" component="span" aria-label={`Credit ${formatFinancialValue(credit, currency)}`} sx={{ color: "success.main" }}>
            +{formatFinancialValue(credit, currency)}
          </Typography>
        ) : null}
        {debit > 0 ? (
          <Typography variant="caption" component="span" aria-label={`Debit ${formatFinancialValue(debit, currency)}`} sx={{ color: "error.main" }}>
            -{formatFinancialValue(debit, currency)}
          </Typography>
        ) : null}
      </Box>
    );
  }, [formatFinancialValue]);

  const columns: GridColDef[] = useMemo(
    () => [
      {
        field: "transactionId",
        headerName: "TRX#",
        flex: 0.75,
        minWidth: 100,
        sortable: false,
      },
      {
        field: "date",
        headerName: "Date",
        flex: 0.9,
        minWidth: 120,
        valueGetter: (_value, row) => (row as TransactionTableRow).date,
        valueFormatter: (_value, row) => (row as TransactionTableRow).dateLabel,
      },
      {
        field: "description",
        headerName: "Description",
        flex: 1.4,
        minWidth: 200,
        sortable: false,
        valueGetter: (_value, row) => (row as TransactionTableRow).notes || (row as TransactionTableRow).category,
        renderCell: (params) => {
          const row = params.row as TransactionTableRow;
          return (
            <Box sx={{ display: "grid", alignContent: "center", minWidth: 0, height: "100%" }}>
              <Typography variant="body2" noWrap title={row.notes || row.category}>{row.notes || row.category}</Typography>
              {row.investment !== "—" ? (
                <Typography variant="caption" color="text.secondary" noWrap title={row.investment}>
                  {row.investment}
                </Typography>
              ) : null}
            </Box>
          );
        },
      },
      {
        field: "category",
        headerName: "Category",
        flex: 1.1,
        minWidth: 150,
        sortable: false,
      },
      {
        field: "source",
        headerName: "Source account",
        flex: 1.15,
        minWidth: 170,
        sortable: false,
      },
      {
        field: "destination",
        headerName: "Destination account",
        flex: 1.15,
        minWidth: 170,
        sortable: false,
      },
      {
        field: "type",
        headerName: "Type",
        flex: 0.9,
        minWidth: 160,
        sortable: false,
        renderCell: (params) => {
          const { type } = (params.row as TransactionTableRow).tx;
          return (
          <Box sx={{ display: "flex", alignItems: "center", height: "100%" }}>
            <StatusChip
              label={TYPE_LABELS[type]}
              tone={type === "TRANSFER" ? "transfer" : type === "INVESTMENT" ? "investment" : type === "EXPENSE" ? "error" : "success"}
            />
          </Box>
          );
        },
      },
      {
        field: "investment",
        headerName: "Investment",
        flex: 1.25,
        minWidth: 170,
        sortable: false,
        renderCell: (params) => (
          <Box sx={{ display: "flex", alignItems: "center", height: "100%" }}>
            <Typography variant="body2">
              {String(params.value)}
            </Typography>
          </Box>
        ),
      },
      {
        field: "balanceAfter",
        headerName: "Balance After",
        type: "number",
        flex: 1,
        minWidth: 220,
        sortable: false,
        renderCell: (params) => {
          const row = params.row as TransactionTableRow;
          const balances = row.accountBalancesAfter;
          return (
            <Box tabIndex={params.hasFocus ? 0 : -1} sx={{ display: "grid", alignContent: "center", width: "100%", height: "100%", gap: 0.5 }}>
              {balances.length ? balances.map((balance) => (
                <Box key={balance.accountId} role="group" aria-label={`${balance.accountName} balance and movement`}
                  sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 1 }}>
                  {balances.length > 1 ? (
                    <Typography variant="caption" noWrap title={balance.accountName} sx={{ mr: "auto", minWidth: 0 }}>
                      {balance.accountName}
                    </Typography>
                  ) : null}
                  <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                      {formatFinancialValue(balance.balance, balance.currency)}
                    </Typography>
                    {renderMovement(balance.creditAmount, balance.debitAmount, balance.currency)}
                  </Box>
                </Box>
              )) : (
                <Box sx={{ textAlign: "right" }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {formatFinancialValue(row.balanceAfter, getRowCurrency(row))}
                  </Typography>
                  {renderMovement(row.creditAmount, row.debitAmount, getRowCurrency(row))}
                </Box>
              )}
            </Box>
          );
        },
      },
      {
        field: "actions",
        headerName: "Actions",
        sortable: false,
        filterable: false,
        flex: 0.8,
        minWidth: 170,
        renderCell: (params) => {
          const row = params.row as TransactionTableRow;
          const transactionName = row.category || "transaction";
          const isInvestmentLinked = row.tx.investment?.id != null;
          const restriction = "Linked investment activity cannot be edited or deleted separately.";

          return (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                height: "100%",
              }}
            >
              <IconButton
                size="small"
                title={`View ${transactionName}`}
                aria-label={`View ${transactionName}`}
                onClick={() => openViewDrawer(row.tx)}
                sx={{ minWidth: 36, width: 36, height: 36, p: 0 }}
              >
                <Icon path={mdiEyeOutline} size={0.8} />
              </IconButton>
              <Tooltip title={isInvestmentLinked ? restriction : `Edit ${transactionName}`}>
                <span>
                  <IconButton
                    size="small"
                    disabled={isInvestmentLinked}
                    aria-label={`Edit ${transactionName}`}
                    onClick={() => openEditDrawer(row.tx)}
                    sx={{ minWidth: 36, width: 36, height: 36, p: 0 }}
                  >
                    <Icon path={mdiPencilOutline} size={0.8} />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title={isInvestmentLinked ? restriction : `Delete ${transactionName}`}>
                <span>
                  <IconButton
                    size="small"
                    color="error"
                    disabled={isInvestmentLinked}
                    aria-label={`Delete ${transactionName}`}
                    onClick={() =>
                      openDialog("confirmDelete", {
                        entity: "transaction",
                        id: row.id,
                      })
                    }
                    sx={{ minWidth: 36, width: 36, height: 36, p: 0 }}
                  >
                    <Icon path={mdiDeleteOutline} size={0.8} />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          );
        },
      },
    ],
    [
      openEditDrawer,
      openViewDrawer,
      getRowCurrency,
      formatFinancialValue,
      renderMovement,
    ],
  );

  const handleOpenAdd = useCallback(() => {
    if (categories.length === 0) {
      setUiError("Please add a category before adding a transaction.");
      pushNotification({
        type: "warning",
        message: "Please add a category before adding a transaction.",
      });
      return;
    }

    if (accounts.length === 0) {
      setUiError("Please add a financial account before adding a transaction.");
      pushNotification({
        type: "warning",
        message: "Please add a financial account before adding a transaction.",
      });
      return;
    }

    openDrawer({ type: "transaction", mode: "create", step: "form" });
  }, [accounts.length, categories.length, pushNotification]);
  const hasTransactionFilters =
    Boolean(search.trim()) ||
    typeFilter !== "all" ||
    categoryFilter !== "all" ||
    accountFilter !== "all" ||
    dateRangeShortcut !== "all" ||
    Boolean(dateRange[0]) ||
    Boolean(dateRange[1]);
  const isFirstTransactionSetup =
    (pagination?.total ?? 0) === 0 && !hasTransactionFilters;
  const transactionTableEmptyState = isFirstTransactionSetup
    ? {
        title: "No transactions yet",
        description:
          "Add your first transaction to start tracking cash flow and category trends.",
        actionLabel: "Add Transaction",
        onAction: handleOpenAdd,
      }
    : {
        title: "No transactions found",
        description:
          "Adjust your filters to widen results, or add a new transaction.",
        actionLabel: "Add Transaction",
        onAction: handleOpenAdd,
      };

  useHeaderAction("transactions", {
    label: "Add Transaction",
    onClick: handleOpenAdd,
    disabled: referenceLoading || Boolean(referenceError),
  });

  const renderEmptyGrid = () => (
    <Box sx={{ display: "grid", alignContent: "center", height: "100%", p: 2 }}>
      {pageDataError ? (
        <EmptyState title="Transaction records unavailable" description="Retry loading the records to continue." actionLabel="Retry" onAction={() => void reload()} />
      ) : customRangeError ? (
        <Typography color="text.secondary" textAlign="center">{customRangeError}</Typography>
      ) : (
        <EmptyState {...transactionTableEmptyState} />
      )}
    </Box>
  );

  const reportingInfo = report
    ? `Scope: ${report.context.accountId == null ? "All owned accounts, including inactive accounts" : accountNameById[report.context.accountId] || `Account ${report.context.accountId}`}. `
      + `${formatDate(getTransactionReportingDate(report.context.from, report.context.timezone))} to ${formatDate(getTransactionReportingDate(report.context.to, report.context.timezone))}, ${report.context.timezone}. `
      + `Partial recorded history; as of ${formatDate(getTransactionReportingDate(report.context.asOf, report.context.timezone))}. `
      + (report.context.availableFrom ? `Combined balance history available from ${formatDate(getTransactionReportingDate(report.context.availableFrom, report.context.timezone))}. ` : "")
      + report.context.unavailableReasons.join(" ")
    : "";
  const reportingValue = (value: number | null | undefined) => {
    if (customRangeError) return "Select dates";
    if (reportingLoading) return <Skeleton width="70%" />;
    return value == null || !Number.isFinite(value) || !report?.context.currency || report.context.multiCurrency
      ? "Unavailable"
      : formatCurrency(value, report.context.currency, { maximumFractionDigits: 20 });
  };
  const reportingStatus = customRangeError ? <Alert severity="info">{customRangeError}</Alert>
    : reportingQuery.isError ? (
      <Alert severity="error" action={<AppButton color="inherit" size="small" onClick={() => void reportingQuery.refetch()}>Retry</AppButton>}>
        {getRuntimeErrorMessage(reportingQuery.error, "Failed to load transaction reporting")}
      </Alert>
    ) : reportingLoading ? (
      <Box sx={{ width: "100%" }}>
        <Typography role="status" variant="body2" color="text.secondary">Loading financial reporting...</Typography>
        <Skeleton variant="rounded" height={120} sx={{ mt: 2 }} />
      </Box>
    ) : !report ? <Alert severity="info">Financial reporting is unavailable.</Alert>
      : !report.context.accountIds.length ? <Alert severity="info">No financial accounts are available for this scope.</Alert>
        : report.context.multiCurrency || !report.context.currency ? (
          <Alert severity="info">Account currencies cannot be combined without verified conversion. Select an individual account.</Alert>
        ) : null;

  return (
    <div className="w-full">
      <div className="w-full">
        {errorMessage && !drawerOpen && !dialogOpen ? (
          <Alert severity="error" sx={{ mb: 2 }}
            action={pageDataError ? <AppButton color="inherit" size="small" onClick={() => void reload()}>Retry</AppButton> : undefined}
          >
            {errorMessage}
          </Alert>
        ) : null}

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
              alignItems: "start",
              gap: 1.5,
              mb: 1.5,
            }}
          >
            <Box sx={{ gridColumn: { xs: "span 12", sm: "span 6" }, minWidth: 0 }}>
            <LabeledSelectField
              labelText="Account"
              value={accountFilter}
              onChange={(e) => {
                setAccountFilter((e.target as HTMLInputElement).value);
                resetPage();
              }}
              options={accountOptions}
              size="small"
              fullWidth
              disabled={referenceLoading}
            />
            </Box>
            <Box sx={{ gridColumn: { xs: "span 12", sm: "span 6" }, minWidth: 0 }}>
            <LabeledSelectField
              labelText="Period"
              value={dateRangeShortcut}
              onChange={(e) =>
                applyDateRangeShortcut(
                  (e.target as HTMLInputElement).value as DateRangeShortcut,
                )
              }
              options={[
                { value: "all", label: "All Time" },
                { value: "last7", label: "Last 7 Days" },
                { value: "last30", label: "Last 30 Days" },
                { value: "lastMonth", label: "Last Month" },
                { value: "thisMonth", label: "This Month" },
                { value: "thisYear", label: "This Year" },
                { value: "currentFinancialYear", label: "Current Financial Year" },
                { value: "previousFinancialYear", label: "Previous Financial Year" },
                { value: "custom", label: "Custom Range" },
              ]}
              size="small"
              fullWidth
            />
            </Box>
            {dateRangeShortcut === "custom" ? (
              <>
                <Box sx={{ gridColumn: { xs: "span 12", sm: "span 6" }, minWidth: 0 }}>
                  <LabeledDateField
                    labelText="From"
                    value={dateRange[0]}
                    onChange={(value) => {
                      setDateRange([value, dateRange[1]]);
                      resetPage();
                    }}
                    disableFuture
                    errorMessage={customRangeError}
                  />
                </Box>
                <Box sx={{ gridColumn: { xs: "span 12", sm: "span 6" }, minWidth: 0 }}>
                  <LabeledDateField
                    labelText="To"
                    value={dateRange[1]}
                    onChange={(value) => {
                      setDateRange([dateRange[0], value]);
                      resetPage();
                    }}
                    minDate={dateRange[0]?.isValid() ? dateRange[0] : undefined}
                  />
                </Box>
              </>
            ) : null}

            {[
              {
                key: "openingBalance" as const,
                title: "Opening Balance",
                info: "Cash balance at the start of the selected period, combined across accounts or for the selected account.",
              },
              {
                key: "moneyIn" as const,
                title: "Money In",
                info: "External cash inflows across all accounts, or all credits to the selected account, during the selected period.",
              },
              {
                key: "moneyOut" as const,
                title: "Money Out",
                info: "External cash outflows across all accounts, or all debits from the selected account, during the selected period.",
              },
              {
                key: "closingBalance" as const,
                title: "Closing Balance",
                info: "Cash balance at the end of the selected period: opening balance plus money in minus money out.",
              },
            ].map((kpi) => (
              <Box key={kpi.title} sx={{ gridColumn: { xs: "span 12", sm: "span 6", lg: "span 3" }, minWidth: 0 }}>
                <KpiCard title={kpi.title} value={reportingValue(report?.kpis[kpi.key])} info={`${kpi.info} ${reportingInfo}`} />
              </Box>
            ))}

            <Box sx={{ gridColumn: { xs: "span 12", md: "span 6" }, minWidth: 0 }}>
              <SectionCard
                title="Cash Balance Trend"
                info={`Historical as-of cash balances for the selected account and period, or consolidated balances across all accounts. Missing values remain gaps, never zero or fabricated history. ${reportingInfo}`}
                action={report ? <StatusChip label="Partial history" tone="default" /> : undefined}
                contentSx={{ display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden", scrollbarGutter: "auto" }}
              >
                {reportingStatus || (report ? <TransactionTrendChart report={report} kind="balance" /> : null)}
              </SectionCard>
            </Box>
            <Box sx={{ gridColumn: { xs: "span 12", md: "span 6" }, minWidth: 0 }}>
              <SectionCard
                title="Cash Flow Trend"
                info={`Server-aggregated daily, monthly or annual Money In and Money Out. Net Cash Movement is Money In minus Money Out. Internal transfers are excluded across all accounts and included as applicable for a selected account. ${reportingInfo}`}
                contentSx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, overflow: "hidden", scrollbarGutter: "auto" }}
              >
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 1 }}>
                  <Typography variant="body2" color="text.secondary">Net Cash Movement</Typography>
                  <Typography variant="body2" component="div" sx={{ fontWeight: 600, minWidth: 80 }}>{reportingValue(report?.netCashMovement)}</Typography>
                </Box>
                {reportingStatus || (report ? <TransactionTrendChart report={report} kind="flow" /> : null)}
              </SectionCard>
            </Box>

          <Box sx={{ gridColumn: "span 12", minWidth: 0 }}>
            <SectionCard
              title="Transaction Records"
              info="Recorded financial movements for the selected account and period. Search, category, type, sorting and pagination affect only these records. Balance After shows the server-resolved balance with a signed movement beneath it: + for credit, - for debit. Internal transfers show each affected account's balance and movement in All Accounts mode, without contributing to external cash flow. Running balances are independent of grid filters. Unverified balances or movements are unavailable, never assumed zero."
              height="auto"
              contentSx={{ minWidth: 0 }}
            >
          <FilterBar onReset={handleResetFilters} resetLabel="Reset Grid Filters">
            <SearchBar
              className="self-center"
              value={search}
              onChange={(value) => {
                setSearch(value);
                resetPage();
              }}
              placeholder="Search description or notes"
            />

            <LabeledSelectField
              labelText="Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter((e.target as HTMLInputElement).value)
                resetPage();
              }}
              options={categoryOptions}
              size="small"
              fullWidth
            />

            <LabeledSelectField
              labelText="Type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter((e.target as HTMLInputElement).value)
                resetPage();
              }}
              options={[
                { value: "all", label: "All Types" },
                { value: "INCOME", label: "Income" },
                { value: "EXPENSE", label: "Expense" },
                { value: "TRANSFER", label: "Transfer" },
                { value: "INVESTMENT", label: "Investment" },
              ]}
              size="small"
              fullWidth
            />

          </FilterBar>

          <Box ref={transactionTableRef}>
                <DataTable
                  aria-label="Transaction records"
                  rows={rows}
                  columns={columns}
                  loading={loading || fetching}
                  showToolbar
                  slots={{ toolbar: TransactionGridToolbar, noRowsOverlay: renderEmptyGrid }}
                  disableColumnFilter
                  rowHeight={64}
                  getRowHeight={columnVisibilityByMode[columnMode].balanceAfter === false ? undefined : getTransactionRowHeight}
                  pagination
                  paginationMode="server"
                  sortingMode="server"
                  rowCount={customRangeError ? 0 : rowCount}
                  pageSizeOptions={[25, 50, 100]}
                  paginationModel={paginationModel}
                  onPaginationModelChange={setPaginationModel}
                  sortModel={sortModel}
                  onSortModelChange={(model) => {
                    setSortModel(model);
                    setPaginationModel((previous) => ({ ...previous, page: 0 }));
                  }}
                  columnVisibilityModel={columnVisibilityByMode[columnMode]}
                  onColumnVisibilityModelChange={(model) => setColumnVisibilityByMode((previous) => ({
                    ...previous, [columnMode]: model,
                  }))}
                  rowBufferPx={400}
                  columnBufferPx={300}
                  containerSx={{ height: tableHeight }}
                />
          </Box>
            </SectionCard>
          </Box>

            <Box sx={{ gridColumn: "span 12", minWidth: 0 }}>
              <SectionCard
                title="Financial Movement Breakdown"
                info={`Money In separates ordinary income, investment receipts, insurance benefits and applicable incoming transfers. Money Out separates investment funding, insurance premiums, recorded expenses and applicable outgoing transfers. Internal transfers are included only for individual accounts. Amounts and proportional distribution come from reporting, never grid pages. ${reportingInfo}`}
                height="auto"
                contentSx={{ minWidth: 0 }}
              >
                {reportingStatus || (report ? <TransactionMovementBreakdown report={report} /> : null)}
              </SectionCard>
            </Box>
          </Box>

        {isTransactionFormDrawerOpen && drawerMode === 'create' ? (
          <TransactionCreateDrawer
            open
            onClose={closeDrawer}
            onSaved={closeDrawer}
          />
        ) : null}

        <TransactionsAddEditDrawer
          open={Boolean(isTransactionFormDrawerOpen && drawerMode === 'edit')}
          onClose={closeDrawer}
          onSubmit={handleSubmitTransaction}
          initialValues={selectedTransaction}
          title={selectedTransaction ? "Edit Transaction" : "Add Transaction"}
          submitLabel={selectedTransaction ? "Update" : "Add"}
          categories={categories}
          goals={goals}
        />

        <TransactionViewDrawer
          open={Boolean(isTransactionViewDrawerOpen)}
          onClose={closeDrawer}
          transaction={selectedTransaction}
          goalName={selectedTransactionGoalName}
          accountNameById={accountNameById}
          onViewInvestment={(investmentId) => {
            closeDrawer();
            navigateTo("investments", `?investmentId=${encodeURIComponent(investmentId)}`);
          }}
          onEdit={(transaction) => {
            openEditDrawer(transaction);
          }}
          onDelete={(transaction) => {
            closeDrawer();
            openDialog("confirmDelete", {
              entity: "transaction",
              id: getTransactionId(transaction),
            });
          }}
        />

        <ConfirmDialog
          open={Boolean(isTransactionDeleteDialogOpen)}
          title="Delete Transaction"
          description="Are you sure you want to delete this transaction? This action cannot be undone."
          confirmLabel="Delete"
          confirmColor="error"
          onCancel={closeDialog}
          onConfirm={handleDelete}
        />
      </div>
    </div>
  );
}
