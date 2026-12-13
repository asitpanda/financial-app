import { renderWithProviders, screen, userEvent } from '../../../test/test-utils';
import { describe, expect, it, vi } from 'vitest';
import DashboardMonthlySummarySection from './DashboardMonthlySummarySection';

describe('DashboardMonthlySummarySection', () => {
  it('shows actual movement and changes only its local reporting period', async () => {
    const user = userEvent.setup();
    const onOpenTransactions = vi.fn();
    renderWithProviders(<DashboardMonthlySummarySection accounts={[{ id: 1, currency: 'INR' }]} asOf={new Date('2026-12-13T12:00:00Z')} onOpenTransactions={onOpenTransactions}
      transactions={[
        { id: 'income', type: 'INCOME', amount: 500, destinationAccountId: 1, date: '2026-12-01' },
        { id: 'contribution', type: 'INVESTMENT', amount: 200, sourceAccountId: 1, date: '2026-12-02' },
        { id: 'earlier', type: 'INCOME', amount: 100, destinationAccountId: 1, date: '2026-11-01' },
      ] as never} />);
    expect(screen.getByText('Financial Movement Summary')).toBeInTheDocument();
    expect(screen.getByText('₹300')).toBeInTheDocument();
    expect(screen.getByText('2 recorded transactions')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Financial movement period' }));
    await user.click(screen.getByRole('option', { name: 'Last Month' }));
    expect(screen.getByText('1 recorded transactions')).toBeInTheDocument();
    expect(screen.getAllByText('₹100')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });

  it('shows an empty period and retains the bottom transaction action', async () => {
    const user = userEvent.setup();
    const onOpenTransactions = vi.fn();
    renderWithProviders(<DashboardMonthlySummarySection height={420} transactions={[]} accounts={[]} onOpenTransactions={onOpenTransactions} />);
    expect(screen.getByText('No financial movements')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });

  it('distinguishes unavailable activity and retains transaction navigation', async () => {
    const user = userEvent.setup();
    const onOpenTransactions = vi.fn();
    renderWithProviders(<DashboardMonthlySummarySection height={420} transactions={[]} accounts={[]} unavailable onOpenTransactions={onOpenTransactions} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Financial movement data could not be loaded.');
    expect(screen.queryByText('No financial movements')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Transactions' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });
});