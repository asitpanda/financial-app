// @ts-nocheck
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Box } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { useNotificationStore } from "../../store/notificationStore";
import { useDashboard } from "./useDashboard";
import AddTransactionModal from "../transactions/components/TransactionsAddEditDrawer";
import GoalFormDrawer from "../goals/components/GoalFormDrawer";
import CategoryFormDrawer from "../categories/components/CategoriesFormDrawer";
import FinancialAccountFormDrawer from "../accounts/components/FinancialAccountFormDrawer";
import InvestmentSaveDrawer from "../investments/components/InvestmentSaveDrawer";
import { getFinancialAccounts } from "../accounts/financialAccounts.api";

import { useSaveTransaction } from "../transactions/useTransactions";
import { useSaveGoal } from "../goals/useGoals";
import { createCategory } from "../categories/categories.api";
import { useInvestmentDashboardAnalytics } from "../investments/hooks/useInvestments";
import { getRuntimeErrorMessage } from "../../utils/errorMessage";
import { navigateTo } from "../../services/navigation";
import {
  getDashboardAccountOverviewRows,
  getDashboardCashSummary,
  getDashboardRetirementBucketSummary,
  getDashboardActiveGoalsCount,
  getDashboardCategoryLookup,
  getDashboardRecentTransactions,
  getDashboardSortedGoals,
  getDashboardVisibleGoals,
} from "./dashboard.selectors";
import DashboardAccountsSection from "./components/DashboardAccountsSection";
import DashboardWealthProgressionSection from "./components/DashboardWealthProgressionSection";
import DashboardGoalsOverviewSection from "./components/DashboardGoalsOverviewSection";
import DashboardCashAvailabilitySection from "./components/DashboardCashAvailabilitySection";
import DashboardKpiStrip from "./components/DashboardKpiStrip";
import DashboardMonthlySummarySection from "./components/DashboardMonthlySummarySection";
import DashboardQuickActionsSection from "./components/DashboardQuickActionsSection";
import DashboardRecentTransactionsSection from "./components/DashboardRecentTransactionsSection";
import DashboardRetirementWealthSection from "./components/DashboardRetirementWealthSection";

const DASHBOARD_SUMMARY_ROW_HEIGHT = 380;

export default function Dashboard({ onOpenTransactionsFromDashboard }) {
  const queryClient = useQueryClient();
  const [transactions, setTransactions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [investments, setInvestments] = useState([]);
  const investmentAnalytics = useInvestmentDashboardAnalytics();

  const {
    data: dashboardData,
    loading,
    error: dashboardQueryError,
  } = useDashboard();
  const [error, setError] = useState("");
  const [showAddTx, setShowAddTx] = useState(false);
  const [showGoalDrawer, setShowGoalDrawer] = useState(false);
  const [editGoal, setEditGoal] = useState(null);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [showAccountDrawer, setShowAccountDrawer] = useState(false);
  const [showInvestmentDrawer, setShowInvestmentDrawer] = useState(false);
  const [editAccount, setEditAccount] = useState(null);
  const pushNotification = useNotificationStore(
    (state) => state.pushNotification,
  );
  const saveGoalMutation = useSaveGoal();
  const saveTransactionMutation = useSaveTransaction();

  useEffect(() => {
    if (!dashboardData) return;

    setTransactions(
      Array.isArray(dashboardData.transactions)
        ? dashboardData.transactions.map((item) => ({
            ...item,
            category: item.category || item.categoryLabelSnapshot || "",
          }))
        : [],
    );
    setGoals(Array.isArray(dashboardData.goals) ? dashboardData.goals : []);
    setCategories(
      Array.isArray(dashboardData.categories) ? dashboardData.categories : [],
    );
    setAccounts(
      Array.isArray(dashboardData.accounts) ? dashboardData.accounts : [],
    );
    setInvestments(
      Array.isArray(dashboardData.investments) ? dashboardData.investments : [],
    );
  }, [dashboardData]);

  useEffect(() => {
    if (dashboardQueryError) {
      setError("Failed to load dashboard");
    }
  }, [dashboardQueryError]);

  const transactionCountByAccountId = useMemo(
    () =>
      transactions.reduce((acc, transaction) => {
        const sourceId = Number(transaction.sourceAccountId);
        if (!sourceId) return acc;
        acc[sourceId] = (acc[sourceId] || 0) + 1;
        return acc;
      }, {}),
    [transactions],
  );

  const accountOverviewRows = useMemo(() => {
    return getDashboardAccountOverviewRows(accounts, transactionCountByAccountId);
  }, [accounts, transactionCountByAccountId]);

  const cashSummary = useMemo(
    () => getDashboardCashSummary(accounts, dashboardData?.accountsUnavailable ?? false),
    [accounts, dashboardData?.accountsUnavailable],
  );
  const retirementSummary = getDashboardRetirementBucketSummary(cashSummary, investmentAnalytics.data);

  const recentTransactions = useMemo(() => {
    return getDashboardRecentTransactions(transactions);
  }, [transactions]);

  const categoryLookup = useMemo(() => {
    return getDashboardCategoryLookup(categories);
  }, [categories]);

  const sortedGoals = useMemo(() => {
    return getDashboardSortedGoals(goals);
  }, [goals]);

  const visibleGoals = useMemo(
    () => getDashboardVisibleGoals(sortedGoals),
    [sortedGoals],
  );

  const activeGoalsCount = useMemo(() => {
    return getDashboardActiveGoalsCount(goals);
  }, [goals]);

  const handleAddTransaction = async (payload) => {
    try {
      await saveTransactionMutation.mutateAsync({ payload });
      setShowAddTx(false);
      setError("");
      pushNotification({
        type: "success",
        message: "Transaction added successfully",
      });
      return null;
    } catch (error) {
      return getRuntimeErrorMessage(error, "Failed to add transaction");
    }
  };

  const handleSubmitGoal = async (payload) => {
    try {
      if (editGoal) {
        await saveGoalMutation.mutateAsync({ payload, selectedGoal: editGoal });
        pushNotification({
          type: "success",
          message: "Goal updated successfully",
        });
      } else {
        await saveGoalMutation.mutateAsync({ payload });
        pushNotification({
          type: "success",
          message: "Goal added successfully",
        });
      }

      setShowGoalDrawer(false);
      setEditGoal(null);
      setError("");
      return null;
    } catch (error) {
      return getRuntimeErrorMessage(
        error,
        editGoal ? "Failed to update goal" : "Failed to create goal",
      );
    }
  };

  const handleUpdateGoal = (goal) => {
    setEditGoal(goal);
    setShowGoalDrawer(true);
  };

  const handleCreateCategory = async (payload) => {
    try {
      const created = await createCategory(payload);
      setCategories((prev) => [created, ...prev]);
      // Bypasses useCreateCategory, so the Categories screen's cache needs a manual refresh
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setShowAddCategory(false);
      setError("");
      pushNotification({
        type: "success",
        message: "Category added successfully",
      });
      return null;
    } catch (error) {
      return getRuntimeErrorMessage(error, "Failed to create category");
    }
  };

  const handleOpenAddAccount = () => {
    setEditAccount(null);
    setShowAccountDrawer(true);
  };

  const handleOpenEditAccount = (accountName) => {
    const matchedAccount = accounts.find(
      (account) =>
        (account.displayName || account.institutionName || account.name) ===
        accountName,
    );

    if (!matchedAccount) return;

    setEditAccount(matchedAccount);
    setShowAccountDrawer(true);
  };

  const handleAccountsUpdated = async () => {
    try {
      const nextAccounts = await getFinancialAccounts();
      setAccounts(Array.isArray(nextAccounts) ? nextAccounts : []);
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["investments", "dashboard"] });
      setError("");
      pushNotification({
        type: "success",
        message: editAccount
          ? "Account updated successfully"
          : "Account added successfully",
      });
    } catch (error) {
      pushNotification({
        type: "error",
        message: getRuntimeErrorMessage(error, "Failed to refresh accounts"),
      });
    }
  };

  const handleOpenTransactions = () => {
    if (typeof onOpenTransactionsFromDashboard !== "function") return;

    onOpenTransactionsFromDashboard({
      prefetchedTransactions: transactions,
      prefillFilter: null,
    });
  };

  const handleOpenAddTransactionDrawer = () => {
    if (categories.length === 0) {
      const message =
        "Add at least one category before creating a transaction.";
      setError(message);
      pushNotification({ type: "warning", message });
      return;
    }

    if (accounts.length === 0) {
      const message =
        "Add at least one financial account before creating a transaction.";
      setError(message);
      pushNotification({ type: "warning", message });
      return;
    }

    setShowAddTx(true);
  };

  const handleOpenAddInvestmentDrawer = () => {
    if (accounts.length === 0) {
      const message =
        "Add at least one financial account before creating an investment.";
      setError(message);
      pushNotification({ type: "warning", message });
      return;
    }

    setShowInvestmentDrawer(true);
  };

  const hasOverlayOpen =
    showAddTx ||
    showGoalDrawer ||
    showAddCategory ||
    showAccountDrawer ||
    showInvestmentDrawer;

  if (loading) return <div>Loading...</div>;

  return (
    <div className="space-y-3">
      {error && !hasOverlayOpen ? (
        <Alert severity="error">{error}</Alert>
      ) : null}

      <DashboardKpiStrip
        cashSummary={cashSummary}
      />

      <Box component="section" aria-label="Wealth progression and accounts" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, alignItems: 'start' }}>
        <Box sx={{ gridColumn: 'span 8', minWidth: 0 }}>
          <DashboardWealthProgressionSection />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardAccountsSection
            accountOverviewRows={accountOverviewRows}
            unavailable={dashboardData?.accountsUnavailable ?? false}
            onAddAccount={handleOpenAddAccount}
            onEditAccount={handleOpenEditAccount}
          />
        </Box>
      </Box>

      <Box component="section" aria-label="Cash outlook, financial movements and goals" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, alignItems: 'start' }}>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardCashAvailabilitySection height={DASHBOARD_SUMMARY_ROW_HEIGHT} cashSummary={cashSummary} loading={loading} onOpenInvestments={() => navigateTo('investments')} />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
        <DashboardMonthlySummarySection
          height={DASHBOARD_SUMMARY_ROW_HEIGHT}
          transactions={transactions}
          accounts={accounts}
          unavailable={dashboardData?.transactionsUnavailable || dashboardData?.accountsUnavailable}
          loading={loading}
          asOf={investmentAnalytics.data?.responseContext.generatedAt ? new Date(investmentAnalytics.data.responseContext.generatedAt) : undefined}
          timezone={investmentAnalytics.data?.responseContext.timezone}
          onOpenTransactions={handleOpenTransactions}
        />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
        <DashboardGoalsOverviewSection
          height={DASHBOARD_SUMMARY_ROW_HEIGHT}
          goals={goals}
          visibleGoals={visibleGoals}
          activeGoalsCount={activeGoalsCount}
          onViewAll={() => navigateTo("goals")}
          onCreateGoal={() => {
            setEditGoal(null);
            setShowGoalDrawer(true);
          }}
          onEditGoal={handleUpdateGoal}
          unavailable={dashboardData?.goalsUnavailable}
          loading={loading}
        />
        </Box>
      </Box>

      <Box component="section" aria-label="Recent transactions, retirement wealth and quick actions" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, alignItems: 'start' }}>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardRecentTransactionsSection recentTransactions={recentTransactions} categoryLookup={categoryLookup} unavailable={dashboardData?.transactionsUnavailable ?? false} onOpenTransactions={handleOpenTransactions} onAddTransaction={handleOpenAddTransactionDrawer} />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardRetirementWealthSection
            bucket={retirementSummary.bucket}
            currency={investmentAnalytics.data?.responseContext.currency}
            monthlyPlannedFunding={retirementSummary.monthlyPlannedFunding}
            fundingMonth={retirementSummary.fundingMonth}
            wealthShare={retirementSummary.wealthShare}
            loading={investmentAnalytics.isLoading}
            unavailable={investmentAnalytics.isError || (!investmentAnalytics.isLoading && !investmentAnalytics.data?.widgets.assetTypePerformance)}
            onOpenInvestments={() => navigateTo('investments')}
          />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
        <DashboardQuickActionsSection
          categories={categories}
          goals={goals}
          transactions={transactions}
          investments={investments}
          onAddTransaction={handleOpenAddTransactionDrawer}
          onAddGoal={() => {
            setEditGoal(null);
            setShowGoalDrawer(true);
          }}
          onAddCategory={() => setShowAddCategory(true)}
          onAddInvestment={handleOpenAddInvestmentDrawer}
        />
        </Box>
      </Box>

      <AddTransactionModal
        open={showAddTx}
        onClose={() => setShowAddTx(false)}
        onSubmit={handleAddTransaction}
        categories={categories}
        goals={goals}
      />

      {showInvestmentDrawer ? (
        <InvestmentSaveDrawer
          onClose={() => setShowInvestmentDrawer(false)}
          onSaved={() => setError("")}
        />
      ) : null}

      <GoalFormDrawer
        open={showGoalDrawer}
        onClose={() => {
          setShowGoalDrawer(false);
          setEditGoal(null);
        }}
        onSubmit={handleSubmitGoal}
        initialValues={editGoal}
        title={editGoal ? "Edit Goal" : "Add Goal"}
        submitLabel={editGoal ? "Update" : "Add"}
      />

      <CategoryFormDrawer
        open={showAddCategory}
        onClose={() => setShowAddCategory(false)}
        onSubmit={handleCreateCategory}
        title="Add Category"
        submitLabel="Add"
      />

      <FinancialAccountFormDrawer
        open={showAccountDrawer}
        onClose={() => {
          setShowAccountDrawer(false);
          setEditAccount(null);
        }}
        initialValues={editAccount}
        onUpdated={handleAccountsUpdated}
        title={editAccount ? "Edit Account" : "Add Account"}
        submitLabel={editAccount ? "Update" : "Add"}
      />
    </div>
  );
}
