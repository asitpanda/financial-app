import { QueryClient } from '@tanstack/react-query';
import { renderWithProviders, screen, userEvent, waitFor, within } from '../../test/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';
import { useDashboard, useDashboardAnalytics } from './useDashboard';
import { useInvestmentMetadata, useInvestmentReferenceData } from '../investments/hooks/useInvestments';
import { useSaveGoal } from '../goals/useGoals';
import { saveTransaction } from '../transactions/transactions.service';
import { createCategory, getCategories } from '../categories/categories.api';
import { createInvestment, getInvestments } from '../investments/api/investments.api';
import { getFinancialAccounts, getFinancialAccountById } from '../accounts/financialAccounts.api';
import { getGoalById, getGoals } from '../goals/goals.api';
import { navigateTo } from '../../services/navigation';

vi.mock('./useDashboard', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./useDashboard')>();
  return { ...actual, useDashboard: vi.fn(), useDashboardAnalytics: vi.fn() };
});
vi.mock('../investments/hooks/useInvestments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../investments/hooks/useInvestments')>();
  return { ...actual, useInvestmentMetadata: vi.fn(), useInvestmentReferenceData: vi.fn() };
});
vi.mock('../goals/useGoals', () => ({ useSaveGoal: vi.fn() }));
vi.mock('../transactions/transactions.service', () => ({ saveTransaction: vi.fn() }));
vi.mock('../transactions/components/TransactionsAddEditDrawer', () => ({
  default: ({ open, onSubmit }: { open: boolean; onSubmit: (payload: unknown) => void }) =>
    open ? <button type="button" onClick={() => onSubmit({ type: 'INCOME', amount: 10, category: 'Salary' })}>Submit Transaction</button> : null,
}));
vi.mock('../goals/components/GoalFormDrawer', () => ({
  default: ({ open, onSubmit, initialValues }: { open: boolean; onSubmit: (payload: unknown) => void; initialValues?: { id: string } }) =>
    open ? <button type="button" data-goal-id={initialValues?.id} onClick={() => onSubmit({ name: 'Emergency Fund' })}>Submit Goal</button> : null,
}));
vi.mock('../categories/components/CategoriesFormDrawer', () => ({
  default: ({ open, onSubmit }: { open: boolean; onSubmit: (payload: unknown) => void }) =>
    open ? <button type="button" onClick={() => onSubmit({ name: 'Food', type: 'expense' })}>Submit Category</button> : null,
}));
vi.mock('../investments/components/InvestmentFormDrawer', () => ({
  default: ({ open, onSubmit }: { open: boolean; onSubmit: (payload: unknown) => void }) =>
    open ? <button type="button" onClick={() => onSubmit({ name: 'Index Fund', type: 'equity', category: 'equity', institution: '', totalInvested: '100', currentValue: '100', startDate: '2026-01-01', maturityDate: '', status: 'active', accountId: '1', insuranceCover: '', contributionType: 'one_time', referenceNumber: '', notes: '', expectedBenefits: [] })}>Submit Investment</button> : null,
}));
vi.mock('../accounts/components/FinancialAccountFormDrawer', () => ({
  default: ({ open, onUpdated, initialValues }: { open: boolean; onUpdated: () => void; initialValues?: { id: string } }) =>
    open ? <button type="button" data-account-id={initialValues?.id} onClick={onUpdated}>Refresh Account</button> : null,
}));
vi.mock('../categories/categories.api', () => {
  const createCategory = vi.fn();
  return { createCategory, getCategories: vi.fn(), default: { create: createCategory } };
});
vi.mock('../investments/api/investments.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../investments/api/investments.api')>();
  const createInvestment = vi.fn();
  return {
    ...actual,
    createInvestment,
    getInvestments: vi.fn(),
    default: { ...actual.default, create: createInvestment },
  };
});
vi.mock('../accounts/financialAccounts.api', () => ({ getFinancialAccounts: vi.fn(), getFinancialAccountById: vi.fn() }));
vi.mock('../goals/goals.api', () => ({ getGoalById: vi.fn(), getGoals: vi.fn() }));
vi.mock('../../services/navigation', () => ({ navigateTo: vi.fn() }));

const emptyData = {
  transactions: [],
  goals: [],
  categories: [],
  accounts: [],
  investments: [],
  taxonomyNodes: [],
};

const renderDashboard = (queryClient?: QueryClient) =>
  renderWithProviders(
    <Dashboard onOpenTransactionsFromDashboard={vi.fn()} />,
    queryClient ? { queryClient } : undefined,
  );

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategories).mockResolvedValue([{ id: 1, name: 'Salary', type: 'income' }] as never);
    vi.mocked(getFinancialAccounts).mockResolvedValue([{ id: 1, name: 'Savings' }] as never);
    vi.mocked(getGoals).mockResolvedValue([]);
    vi.mocked(useDashboardAnalytics).mockReturnValue({ data: undefined, isLoading: false, isError: false } as never);
    vi.mocked(useInvestmentMetadata).mockReturnValue({ data: { asset_configs: [] } } as never);
    vi.mocked(useInvestmentReferenceData).mockReturnValue({
      taxonomyNodes: [],
      accounts: [{ id: '1', name: 'Savings' }],
      assetTypeConfigs: [],
      loading: false,
      error: null,
      ready: true,
      reload: vi.fn(),
    } as never);
    vi.mocked(useSaveGoal).mockReturnValue({ mutateAsync: vi.fn() } as never);
  });

  it('shows the loading state before page data arrives', () => {
    vi.mocked(useDashboard).mockReturnValue({ data: undefined, loading: true, error: null } as never);
    renderDashboard();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders the dashboard and warns when a transaction prerequisite is missing', async () => {
    vi.mocked(getCategories).mockResolvedValue([]);
    vi.mocked(getFinancialAccounts).mockResolvedValue([]);
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    renderDashboard();
    expect(screen.getByText('Account Overview')).toBeInTheDocument();
    expect(screen.getByText('Goals Overview')).toBeInTheDocument();
    expect(screen.getByText('Cash Availability Outlook')).toBeInTheDocument();
    expect(screen.getByText('Financial Movement Summary')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Cash outlook, financial movements and goals' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Recent transactions, retirement wealth and quick actions' })).toBeInTheDocument();
    expect(screen.getByText('Retirement Wealth')).toBeInTheDocument();
    expect(screen.queryByText('Investment Snapshot')).not.toBeInTheDocument();
    expect(screen.queryByText('Top Spending Categories')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Wealth progression and accounts' })).toBeInTheDocument();
    expect(screen.getByText('Financial Wealth Progression')).toBeInTheDocument();
    expect(screen.getByText('Recorded wealth history is not available yet.')).toBeInTheDocument();
    expect(getCategories).not.toHaveBeenCalled();
    expect(getFinancialAccounts).not.toHaveBeenCalled();
    expect(getGoals).not.toHaveBeenCalled();
    expect(getInvestments).not.toHaveBeenCalled();

    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Add Transaction' })[0]);
    await waitFor(() => expect(screen.getByText('Add at least one category before creating a transaction.')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Add Investment/ }));
    expect(await screen.findByText('Add at least one financial account before creating an investment.')).toBeInTheDocument();
  });

  it('shows the dashboard error banner when the page query fails', async () => {
    vi.mocked(useDashboard).mockReturnValue({ data: undefined, loading: false, error: new Error('offline') } as never);
    renderDashboard();
    expect(await screen.findByText('Failed to load dashboard')).toBeInTheDocument();
  });

  it('wires the dedicated retirement payload without other Investment performance rows', () => {
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    vi.mocked(useDashboardAnalytics).mockReturnValue({
      isLoading: false, isError: false,
      data: {
        responseContext: { currency: 'INR' },
        financialPosition: { currency: 'INR', cashBalance: 0, portfolioValue: 200, overallWealth: 200, profitLoss: null, returnPercentage: null, estimatedCount: 0, compatibleCurrency: true },
        widgets: {
          retirementWealth: {
            currency: 'INR', monthlyPlannedFunding: 25, fundingMonth: '2027-01', wealthShare: 55, unavailableReason: '',
            bucket: { key: 'RETIREMENT', currentValue: 110, invested: 100, returnAmount: 15, returnPercentage: 15, holdings: 2, investmentIds: [12] },
          },
        },
      },
    } as never);
    renderDashboard();
    const row = within(screen.getByRole('region', { name: 'Recent transactions, retirement wealth and quick actions' }));
    expect(row.getByText('₹110')).toBeInTheDocument();
    expect(row.getByText('₹100')).toBeInTheDocument();
    expect(row.getByText('+₹15 (15.0%)')).toBeInTheDocument();
    expect(row.getByText('₹25')).toBeInTheDocument();
    expect(row.getByText('55.0%')).toBeInTheDocument();
    expect(row.getByRole('progressbar', { name: 'Retirement share of financial wealth' })).toBeInTheDocument();
    expect(row.queryByText('₹999')).not.toBeInTheDocument();
  });

  it('opens the ordinary transaction screen from both actions without treating recent rows as the full ledger', async () => {
    const user = userEvent.setup();
    const onOpenTransactionsFromDashboard = vi.fn();
    const transaction = { id: 'tx-1', type: 'INCOME', amount: 50, categoryLabelSnapshot: 'Salary', date: '2026-01-01' };
    vi.mocked(useDashboard).mockReturnValue({ data: { ...emptyData, transactions: [transaction] }, loading: false, error: null } as never);
    renderWithProviders(<Dashboard onOpenTransactionsFromDashboard={onOpenTransactionsFromDashboard} />);

    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactionsFromDashboard).toHaveBeenCalledWith({
      prefetchedTransactions: [],
      prefillFilter: null,
    });
    await user.click(within(screen.getByRole('region', { name: 'Recent transactions, retirement wealth and quick actions' })).getByRole('button', { name: 'View All' }));
    expect(onOpenTransactionsFromDashboard).toHaveBeenCalledTimes(2);
    expect(onOpenTransactionsFromDashboard).toHaveBeenLastCalledWith({
      prefetchedTransactions: [],
      prefillFilter: null,
    });
    expect(screen.getByText('Salary')).toBeInTheDocument();
    expect(screen.getByText('+₹50')).toBeInTheDocument();
  });

    it('wires server account, goal and movement nodes independently of the legacy page lists and resolves full edit records by ID', async () => {
      const user = userEvent.setup();
      const detail = { id: 'goal-2', name: 'Projected goal', description: 'Full editable detail', trackingMode: 'PURCHASE' };
      const mutateAsync = vi.fn().mockResolvedValue(detail);
      vi.mocked(useSaveGoal).mockReturnValue({ mutateAsync } as never);
      vi.mocked(getGoalById).mockResolvedValue(detail as never);
      vi.mocked(getFinancialAccountById).mockResolvedValue({ id: 'account-2', displayName: 'Duplicate', openingBalance: 987 } as never);
      vi.mocked(useDashboard).mockReturnValue({ data: {
        ...emptyData, accounts: [{ id: 'account-1', displayName: 'Duplicate', currentBalance: 999 }],
        goals: [{ id: 'legacy', name: 'Legacy goal' }],
      }, loading: false, error: null } as never);
      const movement = { currency: 'INR', income: 700, expense: 0, investmentContributions: 0,
        investmentReceipts: 0, internalTransfers: 0, netCashMovement: 432, count: 8, unavailableReason: '' };
      vi.mocked(useDashboardAnalytics).mockReturnValue({ isLoading: false, isError: false, data: { widgets: {
        accountOverview: { rows: [{ id: 'account-2', name: 'Duplicate', currency: 'INR', balance: 125, percentage: 100 }] },
        goalsOverview: { totalCount: 6, activeCount: 4, rows: [{ id: 'goal-2', name: 'Projected goal',
          current: 250, target: 1000, progress: 17, deadline: null, icon: null }] },
        financialMovementSummary: { thisMonth: movement, lastMonth: movement, all: movement },
      } } } as never);
      renderDashboard();
      expect(screen.getByText('₹125')).toBeInTheDocument();
      expect(screen.queryByText('₹999')).not.toBeInTheDocument();
      expect(screen.getByText('17%')).toBeInTheDocument();
      expect(screen.getByText('4 Active Goals')).toBeInTheDocument();
      expect(screen.getByText('Of 6')).toBeInTheDocument();
      expect(screen.getByText('₹432')).toBeInTheDocument();
      expect(screen.getByText('8 recorded transactions')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Edit Duplicate' }));
      expect(getFinancialAccountById).toHaveBeenCalledWith('account-2');
      expect(await screen.findByRole('button', { name: 'Refresh Account' })).toHaveAttribute('data-account-id', 'account-2');
      await user.click(screen.getByRole('button', { name: 'Edit Projected goal' }));
      expect(getGoalById).toHaveBeenCalledWith('goal-2');
      expect(await screen.findByRole('button', { name: 'Submit Goal' })).toHaveAttribute('data-goal-id', 'goal-2');
      await user.click(screen.getByRole('button', { name: 'Submit Goal' }));
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ payload: { name: 'Emergency Fund' }, selectedGoal: detail }));
    });

    it('does not open edit drawers with incomplete projections when detail fetching fails', async () => {
      const user = userEvent.setup();
      vi.mocked(getGoalById).mockRejectedValue(new Error('Goal detail unavailable'));
      vi.mocked(getFinancialAccountById).mockRejectedValue(new Error('Account detail unavailable'));
      vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
      vi.mocked(useDashboardAnalytics).mockReturnValue({ isLoading: false, isError: false, data: { widgets: {
        accountOverview: { rows: [{ id: 2, name: 'Savings', balance: 100, currency: 'INR', percentage: 100 }] },
        goalsOverview: { totalCount: 1, activeCount: 1, rows: [{ id: 3, name: 'Goal', current: 0, target: 100, progress: 0 }] },
      } } } as never);
      renderDashboard();
      await user.click(screen.getByRole('button', { name: 'Edit Savings' }));
      await user.click(screen.getByRole('button', { name: 'Edit Goal' }));
      expect(getFinancialAccountById).toHaveBeenCalledWith('2');
      expect(getGoalById).toHaveBeenCalledWith('3');
      expect(screen.queryByRole('button', { name: 'Refresh Account' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Submit Goal' })).not.toBeInTheDocument();
    });

  it('navigates from the cash outlook and goal overview actions', async () => {
    const user = userEvent.setup();
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    renderDashboard();

    await user.click(within(screen.getByRole('region', { name: 'Cash outlook, financial movements and goals' })).getByRole('button', { name: 'View Investments' }));
    await user.click(within(screen.getByRole('region', { name: 'Recent transactions, retirement wealth and quick actions' })).getByRole('button', { name: 'View Investments' }));
    await user.click(within(screen.getByRole('region', { name: 'Cash outlook, financial movements and goals' })).getByRole('button', { name: 'View All' }));
    expect(navigateTo).toHaveBeenCalledWith('investments');
    expect(navigateTo).toHaveBeenCalledWith('goals');
  });

  it('keeps the category drawer open and returns an API error', async () => {
    const user = userEvent.setup();
    vi.mocked(createCategory).mockRejectedValue(new Error('Category exists'));
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /Add Category/ }));
    await user.click(screen.getByRole('button', { name: 'Submit Category' }));
    expect(await screen.findByRole('button', { name: 'Submit Category' })).toBeInTheDocument();
    expect(createCategory).toHaveBeenCalledWith({ name: 'Food', type: 'expense' });
  });

  it('keeps the goal drawer open when goal creation fails', async () => {
    const user = userEvent.setup();
    const mutateAsync = vi.fn().mockRejectedValue(new Error('Goal failed'));
    vi.mocked(useSaveGoal).mockReturnValue({ mutateAsync } as never);
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /Add Goal/ }));
    await user.click(screen.getByRole('button', { name: 'Submit Goal' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ payload: { name: 'Emergency Fund' } }));
    expect(screen.getByRole('button', { name: 'Submit Goal' })).toBeInTheDocument();
  });

  it('closes the category drawer and invalidates categories after creation', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(createCategory).mockResolvedValue({ id: 'category-1', name: 'Food' } as never);
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    renderDashboard(queryClient);

    await user.click(screen.getByRole('button', { name: /Add Category/ }));
    await user.click(screen.getByRole('button', { name: 'Submit Category' }));
    await waitFor(() => expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['categories'] }));
    expect(screen.queryByRole('button', { name: 'Submit Category' })).not.toBeInTheDocument();
  });

  it('closes the goal drawer after a successful goal creation', async () => {
    const user = userEvent.setup();
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'goal-1' });
    vi.mocked(useSaveGoal).mockReturnValue({ mutateAsync } as never);
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /Add Goal/ }));
    await user.click(screen.getByRole('button', { name: 'Submit Goal' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ payload: { name: 'Emergency Fund' } }));
    expect(screen.queryByRole('button', { name: 'Submit Goal' })).not.toBeInTheDocument();
  });

  it('invalidates accounts after an update without an extra dashboard collection fetch', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(getFinancialAccounts).mockResolvedValue([{ id: 'account-1', displayName: 'Savings' }] as never);
    vi.mocked(useDashboard).mockReturnValue({ data: { ...emptyData, accounts: [{ id: 'account-1', displayName: 'Savings' }] }, loading: false, error: null } as never);
    renderDashboard(queryClient);

    await user.click(screen.getByRole('button', { name: /Add Account/ }));
    await user.click(screen.getByRole('button', { name: 'Refresh Account' }));
    expect(getFinancialAccounts).not.toHaveBeenCalled();
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['financial-accounts'] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['investments', 'dashboard'] });
  });

  it('creates an investment and closes its drawer', async () => {
    const user = userEvent.setup();
    vi.mocked(createInvestment).mockResolvedValue({ id: 'investment-1' } as never);
    vi.mocked(getInvestments).mockResolvedValue({ data: [{ id: 'investment-1' }] } as never);
    vi.mocked(useDashboard).mockReturnValue({ data: { ...emptyData, accounts: [{ id: '1', name: 'Savings' }] }, loading: false, error: null } as never);
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /Add Investment/ }));
    await user.click(await screen.findByRole('button', { name: 'Submit Investment' }));
    await waitFor(() => expect(createInvestment).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Index Fund', accountId: 1 }),
    ));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit Investment' })).not.toBeInTheDocument());
  });

  it('defers transaction choices until action and invalidates Dashboard after a successful quick add', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(saveTransaction).mockResolvedValue({ id: 'tx-1', type: 'INCOME', amount: 10 } as never);
    const initialData = { ...emptyData, categories: [{ id: 'category-1', name: 'Salary' }], accounts: [{ id: 'account-1', name: 'Savings', displayName: 'Savings', accountType: 'BANK', currency: 'INR', isActive: true, openingBalance: 0, currentBalance: 0, userId: 1, createdAt: '2026-01-01', updatedAt: '2026-01-01' }] };
    vi.mocked(getFinancialAccounts).mockResolvedValue(initialData.accounts as never);
    vi.mocked(useDashboard).mockReturnValue({ data: { transactions: [] }, loading: false, error: null } as never);

    renderDashboard(queryClient);
    await user.click(screen.getAllByRole('button', { name: 'Add Transaction' })[0]);
    expect(getFinancialAccounts).not.toHaveBeenCalled();
    expect(getCategories).not.toHaveBeenCalled();
    expect(getGoals).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Submit Transaction' }));
    await waitFor(() => expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['transactions'] }));
    await waitFor(() => expect(getFinancialAccounts).toHaveBeenCalledOnce());
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit Transaction' })).not.toBeInTheDocument());
  });

  it('keeps form resource failures distinct from no accounts and retries the requested action', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(getFinancialAccounts).mockRejectedValueOnce(new Error('Accounts offline'));
    vi.mocked(useDashboard).mockReturnValue({ data: { transactions: [] }, loading: false, error: null } as never);
    renderDashboard(queryClient);
    await user.click(screen.getAllByRole('button', { name: 'Add Transaction' })[0]);
    expect(await screen.findByText('Accounts offline')).toBeInTheDocument();
    expect(screen.queryByText('Add at least one financial account before creating a transaction.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit Transaction' })).not.toBeInTheDocument();
    vi.mocked(getFinancialAccounts).mockResolvedValue([{ id: 1, name: 'Savings' }] as never);
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'Submit Transaction' })).toBeInTheDocument();
  });

  it('shows accessible prerequisite loading and prevents duplicate quick actions', async () => {
    const user = userEvent.setup();
    let resolveAccounts!: (value: never) => void;
    vi.mocked(getFinancialAccounts).mockReturnValue(new Promise((resolve) => { resolveAccounts = resolve; }));
    vi.mocked(useDashboard).mockReturnValue({ data: { transactions: [] }, loading: false, error: null } as never);
    renderDashboard();
    await user.click(screen.getAllByRole('button', { name: 'Add Transaction' })[0]);
    expect(screen.getByRole('status')).toHaveTextContent('Loading form prerequisites...');
    expect(screen.getByRole('button', { name: 'Add Investment' })).toBeDisabled();
    resolveAccounts([{ id: 1 }] as never);
    expect(await screen.findByRole('button', { name: 'Submit Transaction' })).toBeInTheDocument();
  });
});