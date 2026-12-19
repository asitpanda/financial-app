// @ts-nocheck
import React, { useMemo, useState } from "react";
import { Alert, Box, Button } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { useNotificationStore } from "../../store/notificationStore";
import { useDashboard, useDashboardAnalytics, useDashboardEditDetails, useDashboardPrerequisites } from "./useDashboard";
import AddTransactionModal from "../transactions/components/TransactionsAddEditDrawer";
import GoalFormDrawer from "../goals/components/GoalFormDrawer";
import CategoryFormDrawer from "../categories/components/CategoriesFormDrawer";
import FinancialAccountFormDrawer from "../accounts/components/FinancialAccountFormDrawer";
import InvestmentSaveDrawer from "../investments/components/InvestmentSaveDrawer";

import { useSaveTransaction } from "../transactions/useTransactions";
import { useSaveGoal } from "../goals/useGoals";
import { useCreateCategory } from "../categories/useCategories";
import { getRuntimeErrorMessage } from "../../utils/errorMessage";
import { navigateTo } from "../../services/navigation";
import {
  getDashboardRecentTransactions,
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
  const [goals, setGoals] = useState([]);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const prerequisites = useDashboardPrerequisites();
  const [pendingAction, setPendingAction] = useState(false);
  const [retryAction, setRetryAction] = useState(null);
  const dashboardAnalytics = useDashboardAnalytics();
  const editDetails = useDashboardEditDetails();

  const {
    data: dashboardData,
    loading,
    error: dashboardQueryError,
    reload,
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
  const createCategoryMutation = useCreateCategory();

  const retirementSummary = dashboardAnalytics.data?.widgets.retirementWealth;

  const recentTransactions = useMemo(() => {
    return getDashboardRecentTransactions(dashboardData?.transactions ?? []);
  }, [dashboardData]);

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

  const handleUpdateGoal = async (goal) => {
    try {
      const detail = await editDetails.loadGoal(goal.id);
      setEditGoal(detail);
      setShowGoalDrawer(true);
    } catch (error) {
      pushNotification({ type: "error", message: getRuntimeErrorMessage(error, "Failed to load goal") });
    }
  };

  const handleCreateCategory = async (payload) => {
    try {
      await createCategoryMutation.mutateAsync(payload);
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

  const handleOpenEditAccount = async (accountId) => {
    try {
      const detail = await editDetails.loadAccount(accountId);
      setEditAccount(detail);
      setShowAccountDrawer(true);
    } catch (error) {
      pushNotification({ type: "error", message: getRuntimeErrorMessage(error, "Failed to load account") });
    }
  };

  const handleAccountsUpdated = () => {
    queryClient.invalidateQueries({ queryKey: ["financial-accounts"] });
    queryClient.invalidateQueries({ queryKey: ["investments", "reference-data"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["investments", "dashboard"] });
    setError("");
    pushNotification({
      type: "success",
      message: editAccount
        ? "Account updated successfully"
        : "Account added successfully",
    });
  };

  const handleOpenTransactions = () => {
    if (typeof onOpenTransactionsFromDashboard !== "function") return;

    onOpenTransactionsFromDashboard({
      // This recent page is not a complete ledger; load the Transactions screen normally.
      prefetchedTransactions: [],
      prefillFilter: null,
    });
  };

  const runPrerequisiteAction = async (action) => {
    if (pendingAction) return;
    setPendingAction(true);
    setError("");
    setRetryAction(null);
    try {
      await action();
    } catch (error) {
      const message = getRuntimeErrorMessage(error, "Failed to load form prerequisites. Please retry.");
      setError(message);
      setRetryAction(() => action);
      pushNotification({ type: "error", message });
    } finally {
      setPendingAction(false);
    }
  };

  const openTransaction = async () => {
    const [nextCategories, nextAccounts, nextGoals] = await Promise.all([
      prerequisites.loadCategories(), prerequisites.loadAccounts(), prerequisites.loadGoals(),
    ]);
    setCategories(nextCategories);
    setAccounts(nextAccounts);
    setGoals(nextGoals);
    if (nextCategories.length === 0) {
      const message =
        "Add at least one category before creating a transaction.";
      setError(message);
      pushNotification({ type: "warning", message });
      return;
    }

    if (nextAccounts.length === 0) {
      const message =
        "Add at least one financial account before creating a transaction.";
      setError(message);
      pushNotification({ type: "warning", message });
      return;
    }

    setShowAddTx(true);
  };

  const handleOpenAddTransactionDrawer = () => runPrerequisiteAction(openTransaction);

  const openInvestment = async () => {
    const nextAccounts = await prerequisites.loadAccounts();
    if (nextAccounts.length === 0) {
      const message =
        "Add at least one financial account before creating an investment.";
      setError(message);
      pushNotification({ type: "warning", message });
      return;
    }

    setShowInvestmentDrawer(true);
  };
  const handleOpenAddInvestmentDrawer = () => runPrerequisiteAction(openInvestment);

  const hasOverlayOpen =
    showAddTx ||
    showGoalDrawer ||
    showAddCategory ||
    showAccountDrawer ||
    showInvestmentDrawer;

  if (loading) return <div>Loading...</div>;

  return (
    <div className="space-y-3">
      {(error || dashboardQueryError) && !hasOverlayOpen ? (
        <Alert severity="error" action={retryAction ? <Button disabled={pendingAction} onClick={() => runPrerequisiteAction(retryAction)}>Retry</Button> : undefined}>{error || "Failed to load dashboard"}</Alert>
      ) : null}
      {pendingAction ? <Alert severity="info" role="status">Loading form prerequisites...</Alert> : null}

      <DashboardKpiStrip
        position={dashboardAnalytics.data?.financialPosition}
        loading={dashboardAnalytics.isLoading}
        unavailable={dashboardAnalytics.isError}
      />

      <Box component="section" aria-label="Wealth progression and accounts" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, alignItems: 'start' }}>
        <Box sx={{ gridColumn: 'span 8', minWidth: 0 }}>
          <DashboardWealthProgressionSection history={dashboardAnalytics.data?.widgets.financialWealthProgression} loading={dashboardAnalytics.isLoading} unavailable={dashboardAnalytics.isError} />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardAccountsSection
            accountOverviewRows={dashboardAnalytics.data?.widgets.accountOverview?.rows ?? []}
            unavailable={dashboardAnalytics.isError}
            loading={dashboardAnalytics.isLoading}
            onAddAccount={handleOpenAddAccount}
            onEditAccount={handleOpenEditAccount}
          />
        </Box>
      </Box>

      <Box component="section" aria-label="Cash outlook, financial movements and goals" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, alignItems: 'start' }}>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardCashAvailabilitySection height={DASHBOARD_SUMMARY_ROW_HEIGHT} outlook={dashboardAnalytics.data?.widgets.cashAvailabilityOutlook} loading={dashboardAnalytics.isLoading} unavailable={dashboardAnalytics.isError} onOpenInvestments={() => navigateTo('investments')} />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
        <DashboardMonthlySummarySection
          height={DASHBOARD_SUMMARY_ROW_HEIGHT}
          movements={dashboardAnalytics.data?.widgets.financialMovementSummary}
          unavailable={dashboardAnalytics.isError}
          loading={dashboardAnalytics.isLoading}
          onOpenTransactions={handleOpenTransactions}
        />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
        <DashboardGoalsOverviewSection
          height={DASHBOARD_SUMMARY_ROW_HEIGHT}
          overview={dashboardAnalytics.data?.widgets.goalsOverview}
          onViewAll={() => navigateTo("goals")}
          onCreateGoal={() => {
            setEditGoal(null);
            setShowGoalDrawer(true);
          }}
          onEditGoal={handleUpdateGoal}
          unavailable={dashboardAnalytics.isError}
          loading={dashboardAnalytics.isLoading}
        />
        </Box>
      </Box>

      <Box component="section" aria-label="Recent transactions, retirement wealth and quick actions" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, alignItems: 'start' }}>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardRecentTransactionsSection recentTransactions={recentTransactions} unavailable={!!dashboardQueryError} onRetry={() => reload()} actionLoading={pendingAction} onOpenTransactions={handleOpenTransactions} onAddTransaction={handleOpenAddTransactionDrawer} />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
          <DashboardRetirementWealthSection
            bucket={retirementSummary?.bucket ?? undefined}
            currency={retirementSummary?.currency}
            monthlyPlannedFunding={retirementSummary?.monthlyPlannedFunding}
            fundingMonth={retirementSummary?.fundingMonth}
            wealthShare={retirementSummary?.wealthShare}
            loading={dashboardAnalytics.isLoading}
            unavailable={dashboardAnalytics.isError || !!retirementSummary?.unavailableReason}
            onOpenInvestments={() => navigateTo('investments')}
          />
        </Box>
        <Box sx={{ gridColumn: 'span 4', minWidth: 0 }}>
        <DashboardQuickActionsSection
          actionLoading={pendingAction}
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

      {showAddTx ? <AddTransactionModal
        open={showAddTx}
        onClose={() => setShowAddTx(false)}
        onSubmit={handleAddTransaction}
        categories={categories}
        goals={goals}
        accounts={accounts}
        submitting={saveTransactionMutation.isPending}
      /> : null}

      {showInvestmentDrawer ? (
        <InvestmentSaveDrawer
          onClose={() => setShowInvestmentDrawer(false)}
          onSaved={() => setError("")}
        />
      ) : null}

      {showGoalDrawer ? <GoalFormDrawer
        open={showGoalDrawer}
        onClose={() => {
          setShowGoalDrawer(false);
          setEditGoal(null);
        }}
        onSubmit={handleSubmitGoal}
        initialValues={editGoal}
        title={editGoal ? "Edit Goal" : "Add Goal"}
        submitLabel={editGoal ? "Update" : "Add"}
      /> : null}

      {showAddCategory ? <CategoryFormDrawer
        open={showAddCategory}
        onClose={() => setShowAddCategory(false)}
        onSubmit={handleCreateCategory}
        title="Add Category"
        submitLabel="Add"
      /> : null}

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
