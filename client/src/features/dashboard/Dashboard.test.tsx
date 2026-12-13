import { QueryClient, useQuery } from '@tanstack/react-query';
import { renderWithProviders, screen, userEvent, waitFor, within } from '../../test/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';
import { useDashboard } from './useDashboard';
import { useInvestmentDashboardAnalytics, useInvestmentMetadata, useInvestmentReferenceData } from '../investments/hooks/useInvestments';
import { useSaveGoal } from '../goals/useGoals';
import { saveTransaction } from '../transactions/transactions.service';
import { createCategory } from '../categories/categories.api';
import { createInvestment, getInvestments } from '../investments/api/investments.api';
import { getFinancialAccounts } from '../accounts/financialAccounts.api';
import { navigateTo } from '../../services/navigation';

vi.mock('./useDashboard', () => ({ useDashboard: vi.fn() }));
vi.mock('../investments/hooks/useInvestments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../investments/hooks/useInvestments')>();
  return { ...actual, useInvestmentDashboardAnalytics: vi.fn(), useInvestmentMetadata: vi.fn(), useInvestmentReferenceData: vi.fn() };
});
vi.mock('../goals/useGoals', () => ({ useSaveGoal: vi.fn() }));
vi.mock('../transactions/transactions.service', () => ({ saveTransaction: vi.fn() }));
vi.mock('../transactions/components/TransactionsAddEditDrawer', () => ({
  default: ({ open, onSubmit }: { open: boolean; onSubmit: (payload: unknown) => void }) =>
    open ? <button type="button" onClick={() => onSubmit({ type: 'INCOME', amount: 10, category: 'Salary' })}>Submit Transaction</button> : null,
}));
vi.mock('../goals/components/GoalFormDrawer', () => ({
  default: ({ open, onSubmit }: { open: boolean; onSubmit: (payload: unknown) => void }) =>
    open ? <button type="button" onClick={() => onSubmit({ name: 'Emergency Fund' })}>Submit Goal</button> : null,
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
  default: ({ open, onUpdated }: { open: boolean; onUpdated: () => void }) =>
    open ? <button type="button" onClick={onUpdated}>Refresh Account</button> : null,
}));
vi.mock('../categories/categories.api', () => ({ createCategory: vi.fn() }));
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
vi.mock('../accounts/financialAccounts.api', () => ({ getFinancialAccounts: vi.fn() }));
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
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: undefined, isLoading: false, isError: false } as never);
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

    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Add Transaction' })[0]);
    await waitFor(() => expect(screen.getByText('Add at least one category before creating a transaction.')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Add Investment/ }));
    expect(screen.getByText('Add at least one financial account before creating an investment.')).toBeInTheDocument();
  });

  it('shows the dashboard error banner when the page query fails', async () => {
    vi.mocked(useDashboard).mockReturnValue({ data: undefined, loading: false, error: new Error('offline') } as never);
    renderDashboard();
    expect(await screen.findByText('Failed to load dashboard')).toBeInTheDocument();
  });

  it('selects the Retirement asset-type bucket rather than another performance row', () => {
    vi.mocked(useDashboard).mockReturnValue({ data: emptyData, loading: false, error: null } as never);
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({
      isLoading: false, isError: false,
      data: {
        responseContext: { currency: 'INR' },
        lifetimePerformance: [{ currency: 'INR', currentValue: 200 }],
        widgets: {
          kpis: { upcomingMaturity: { value: 0 } },
          contributionSchedule: { nextMonth: '2027-01', nextMonthScheduledPayments: [{ investmentId: 12, planId: 7, dueDate: '2027-01-01', amount: 25 }] },
          assetTypePerformance: { rows: [
            { key: 'EQUITY', currentValue: 999, invested: 900, returnAmount: 99, returnPercentage: 11, holdings: 1 },
            { key: 'RETIREMENT', currentValue: 110, invested: 100, returnAmount: 15, returnPercentage: 15, holdings: 2, investmentIds: [12] },
          ] },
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

  it('passes prefetched transactions through the dashboard navigation callback', async () => {
    const user = userEvent.setup();
    const onOpenTransactionsFromDashboard = vi.fn();
    const transaction = { id: 'tx-1', type: 'INCOME', amount: 50, category: 'Salary', date: '2026-01-01' };
    vi.mocked(useDashboard).mockReturnValue({ data: { ...emptyData, transactions: [transaction] }, loading: false, error: null } as never);
    renderWithProviders(<Dashboard onOpenTransactionsFromDashboard={onOpenTransactionsFromDashboard} />);

    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactionsFromDashboard).toHaveBeenCalledWith({
      prefetchedTransactions: [expect.objectContaining({ id: 'tx-1' })],
      prefillFilter: null,
    });
    await user.click(within(screen.getByRole('region', { name: 'Recent transactions, retirement wealth and quick actions' })).getByRole('button', { name: 'View All' }));
    expect(onOpenTransactionsFromDashboard).toHaveBeenCalledTimes(2);
    expect(onOpenTransactionsFromDashboard).toHaveBeenCalledWith({
      prefetchedTransactions: [expect.objectContaining({ id: 'tx-1' })],
      prefillFilter: null,
    });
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

  it('refreshes accounts after the account drawer reports an update', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(getFinancialAccounts).mockResolvedValue([{ id: 'account-1', displayName: 'Savings' }] as never);
    vi.mocked(useDashboard).mockReturnValue({ data: { ...emptyData, accounts: [{ id: 'account-1', displayName: 'Savings' }] }, loading: false, error: null } as never);
    renderDashboard(queryClient);

    await user.click(screen.getByRole('button', { name: /Add Account/ }));
    await user.click(screen.getByRole('button', { name: 'Refresh Account' }));
    await waitFor(() => expect(getFinancialAccounts).toHaveBeenCalled());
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
    await user.click(screen.getByRole('button', { name: 'Submit Investment' }));
    await waitFor(() => expect(createInvestment).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Index Fund', accountId: 1 }),
    ));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit Investment' })).not.toBeInTheDocument());
  });

  it('refreshes Dashboard accounts and transaction data after a successful quick add', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(saveTransaction).mockResolvedValue({ id: 'tx-1', type: 'INCOME', amount: 10 } as never);
    const initialData = { ...emptyData, categories: [{ id: 'category-1', name: 'Salary' }], accounts: [{ id: 'account-1', name: 'Savings' }] };
    const refreshedAccounts = [{ id: 'account-1', name: 'Savings', currentBalance: 110 }];
    vi.mocked(getFinancialAccounts).mockResolvedValue(refreshedAccounts as never);
    vi.mocked(useDashboard).mockImplementation(() => {
      const query = useQuery({
        queryKey: ['dashboard', 'page-data'],
        queryFn: async () => ({ ...initialData, accounts: await getFinancialAccounts() }),
        initialData,
        staleTime: Infinity,
      });
      return { ...query, loading: query.isLoading } as never;
    });

    renderDashboard(queryClient);
    await user.click(screen.getAllByRole('button', { name: 'Add Transaction' })[0]);
    await user.click(screen.getByRole('button', { name: 'Submit Transaction' }));
    await waitFor(() => expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['transactions'] }));
    await waitFor(() => expect(getFinancialAccounts).toHaveBeenCalledOnce());
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    await waitFor(() => expect(queryClient.getQueryData(['dashboard', 'page-data'])).toMatchObject({ accounts: refreshedAccounts }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit Transaction' })).not.toBeInTheDocument());
  });
});