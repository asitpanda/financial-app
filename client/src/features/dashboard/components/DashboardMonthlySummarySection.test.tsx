import { renderWithProviders, screen, userEvent } from '../../../test/test-utils';
import { describe, expect, it, vi } from 'vitest';
import DashboardMonthlySummarySection from './DashboardMonthlySummarySection';
import type { DashboardFinancialMovement } from '../dashboard.types';

const movement = (overrides: Partial<DashboardFinancialMovement> = {}): DashboardFinancialMovement => ({
  income: 0, expense: 0, investmentContributions: 0, investmentReceipts: 0, internalTransfers: 0,
  netCashMovement: 0, currency: 'INR', count: 0, from: null, to: '2026-12-13', month: null, unavailableReason: '', ...overrides,
});
const emptyMovements = { thisMonth: movement(), lastMonth: movement(), all: movement() };

describe('DashboardMonthlySummarySection', () => {
  it('shows actual movement and changes only its local reporting period', async () => {
    const user = userEvent.setup();
    const onOpenTransactions = vi.fn();
    renderWithProviders(<DashboardMonthlySummarySection onOpenTransactions={onOpenTransactions}
      movements={{
        thisMonth: movement({ income: 500, investmentContributions: 200, netCashMovement: 300, count: 2 }),
        lastMonth: movement({ income: 100, netCashMovement: 100, count: 1 }),
        all: movement({ income: 600, investmentContributions: 200, netCashMovement: 400, count: 3 }),
      }} />);
    expect(screen.getByText('Financial Movement Summary')).toBeInTheDocument();
    expect(screen.getByText('₹300')).toBeInTheDocument();
    expect(screen.getByText('2 recorded transactions')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Financial movement period' }));
    await user.click(screen.getByRole('option', { name: 'Last Month' }));
    expect(screen.getByText('1 recorded transactions')).toBeInTheDocument();
    expect(screen.getAllByText('₹100')).toHaveLength(2);
    await user.click(screen.getByRole('combobox', { name: 'Financial movement period' }));
    await user.click(screen.getByRole('option', { name: 'All Recorded' }));
    expect(screen.getByText('₹400')).toBeInTheDocument();
    expect(screen.getByText('3 recorded transactions')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });

  it('shows an empty period and retains the bottom transaction action', async () => {
    const user = userEvent.setup();
    const onOpenTransactions = vi.fn();
    renderWithProviders(<DashboardMonthlySummarySection height={380} movements={emptyMovements} onOpenTransactions={onOpenTransactions} />);
    expect(screen.getByText('No financial movements')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });

  it('distinguishes unavailable activity and retains transaction navigation', async () => {
    const user = userEvent.setup();
    const onOpenTransactions = vi.fn();
    renderWithProviders(<DashboardMonthlySummarySection height={380} unavailable onOpenTransactions={onOpenTransactions} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Financial movement data could not be loaded.');
    expect(screen.queryByText('No financial movements')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });

  it('keeps server-unavailable totals distinct from empty periods and loading', () => {
    const { rerender } = renderWithProviders(<DashboardMonthlySummarySection movements={{
      ...emptyMovements, thisMonth: movement({ count: 1, income: null, netCashMovement: null, unavailableReason: 'Currency evidence missing.' }),
    }} onOpenTransactions={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Currency evidence missing.');
    expect(screen.queryByText('No financial movements')).not.toBeInTheDocument();
    rerender(<DashboardMonthlySummarySection loading onOpenTransactions={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading financial movements...');
    expect(screen.getByRole('button', { name: 'View Transactions' })).toBeEnabled();
  });
});