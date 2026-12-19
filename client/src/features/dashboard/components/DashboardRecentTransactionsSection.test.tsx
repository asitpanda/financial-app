import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DashboardRecentTransactionsSection from './DashboardRecentTransactionsSection';

describe('DashboardRecentTransactionsSection', () => {
  it('renders signed amounts and category labels', () => {
    render(<DashboardRecentTransactionsSection recentTransactions={[{ id: 'tx-1', type: 'EXPENSE', amount: 250, category: 'Food', date: '2026-01-02' } as never]} categoryLookup={new Map()} onOpenTransactions={vi.fn()} onAddTransaction={vi.fn()} />);
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('-₹250')).toBeInTheDocument();
    expect(screen.getByText('Expense')).toBeInTheDocument();
  });

  it('offers add transaction from the empty state', async () => {
    const user = userEvent.setup();
    const onAddTransaction = vi.fn();
    render(<DashboardRecentTransactionsSection recentTransactions={[]} categoryLookup={new Map()} onOpenTransactions={vi.fn()} onAddTransaction={onAddTransaction} />);
    await user.click(screen.getByRole('button', { name: 'Add Transaction' }));
    expect(onAddTransaction).toHaveBeenCalledOnce();
  });

  it('keeps transfers and investment activity distinct from income', () => {
    render(<DashboardRecentTransactionsSection recentTransactions={[
      { id: 'transfer', type: 'TRANSFER', amount: 50, category: 'Between accounts', date: '2026-01-02' } as never,
      { id: 'investment', type: 'INVESTMENT', amount: 100, category: 'Retirement contribution', date: '2026-01-02' } as never,
    ]} categoryLookup={new Map()} onOpenTransactions={vi.fn()} onAddTransaction={vi.fn()} />);
    expect(screen.getByText('Transfer')).toBeInTheDocument();
    expect(screen.getByText('Investment activity')).toBeInTheDocument();
    expect(screen.queryByText('Income')).not.toBeInTheDocument();
    expect(screen.getByText('₹50')).toBeInTheDocument();
    expect(screen.getByText('₹100')).toBeInTheDocument();
  });

  it('keeps missing amounts and dates unavailable while preserving zero', () => {
    render(<DashboardRecentTransactionsSection recentTransactions={[
      { id: 'unknown', type: 'INCOME', amount: null, category: 'Unknown', date: '' } as never,
      { id: 'zero', type: 'INCOME', amount: 0, category: 'Zero', date: '2026-01-02' } as never,
    ]} categoryLookup={new Map()} onOpenTransactions={vi.fn()} onAddTransaction={vi.fn()} />);
    expect(screen.getAllByText('Unavailable')).toHaveLength(2);
    expect(screen.getByText('+₹0')).toBeInTheDocument();
  });

  it('shows a failed read instead of the empty state and retains navigation', async () => {
    const onOpenTransactions = vi.fn();
    const user = userEvent.setup();
    render(<DashboardRecentTransactionsSection unavailable recentTransactions={[]} categoryLookup={new Map()} onOpenTransactions={onOpenTransactions} onAddTransaction={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Transactions could not be loaded.');
    expect(screen.queryByText('No recent transactions')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View All' }));
    expect(onOpenTransactions).toHaveBeenCalledOnce();
  });

  it('uses paginated category presentation while preserving the recorded label', () => {
    const { container } = render(<DashboardRecentTransactionsSection recentTransactions={[
      { id: '1', type: 'EXPENSE', amount: 5, date: '2026-01-02', categoryLabelSnapshot: 'Old name', categoryName: 'Renamed', categoryColor: '#4ECDC4', categoryIcon: 'home' } as never,
      { id: '2', type: 'INCOME', amount: 1, date: '2026-01-02', categoryName: 'Salary' } as never,
    ]} onOpenTransactions={vi.fn()} onAddTransaction={vi.fn()} />);
    expect(screen.getByText('Old name')).toBeInTheDocument();
    expect(screen.queryByText('Renamed')).not.toBeInTheDocument();
    expect(screen.getByText('Salary')).toBeInTheDocument();
    expect(container.querySelector('[style*="color: rgb(78, 205, 196)"]')).not.toBeNull();
  });
});