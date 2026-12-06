import { fireEvent } from '@testing-library/react';
import type { ComponentProps, ComponentType } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GoalViewDrawer as GoalViewDrawerComponent } from './GoalViewDrawer';
import { renderWithProviders, screen } from '../../../test/test-utils';

const transactions = [
  { id: 'tx-1', goalId: 'goal-1', amount: 100, type: 'income', date: '2026-02-01' },
  { id: 'tx-2', goalId: 'goal-1', amount: 25, type: 'expense', date: '2026-02-02' },
];

const GoalViewDrawer = GoalViewDrawerComponent as ComponentType<
  Omit<ComponentProps<typeof GoalViewDrawerComponent>, 'transactions'> & {
    transactions?: typeof transactions;
  }
>;

const goal = {
  id: 'goal-1',
  name: 'Emergency fund',
  category: 'Savings',
  targetAmount: 1000,
  currentAmount: 400,
  deadline: '2099-12-31',
  userId: 'user-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('GoalViewDrawer', () => {
  it('shows a not-found state when the goal is missing', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <GoalViewDrawer
        open
        goal={null}
        onClose={onClose}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onAddTransaction={vi.fn()}
        onCreateGoal={vi.fn()}
        onViewAllTransactions={vi.fn()}
      />,
    );

    expect(screen.getByText('Goal not found')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders goal progress, linked contributions, and actions', () => {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onAddTransaction = vi.fn();
    const onViewAllTransactions = vi.fn();
    renderWithProviders(
      <GoalViewDrawer
        open
        goal={goal}
        onClose={onClose}
        onEdit={onEdit}
        onDelete={onDelete}
        onAddTransaction={onAddTransaction}
        onCreateGoal={vi.fn()}
        onViewAllTransactions={onViewAllTransactions}
        transactions={transactions}
      />,
    );

    expect(screen.getByText('Emergency fund')).toBeInTheDocument();
    expect(screen.getByText('Transaction Contributions')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Transaction ID' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'tx-1' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'tx-2' })).toBeInTheDocument();
    expect(screen.getByText('+₹100')).toBeInTheDocument();
    expect(screen.getByText('-₹25')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Goal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Transaction' }));

    expect(onEdit).toHaveBeenCalledWith(goal);
    expect(onDelete).toHaveBeenCalledWith(goal);
    expect(onAddTransaction).toHaveBeenCalledWith(goal);
  });

  it('shows an API expense as purchase progress without labeling it income', () => {
    renderWithProviders(<GoalViewDrawer
      open
      goal={{ ...goal, trackingMode: 'PURCHASE', currentAmount: 600, category: undefined, categoryLabelSnapshot: 'Gifts' }}
      onClose={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onAddTransaction={vi.fn()}
      onCreateGoal={vi.fn()}
      onViewAllTransactions={vi.fn()}
      transactions={[{ id: 'tx-1', goalId: 'goal-1', amount: 600, type: 'EXPENSE', date: '2026-02-01' }]}
    />);
    expect(screen.getByText('Purchased/Paid Amount')).toBeInTheDocument();
    expect(screen.getByText('₹600 purchased/paid of ₹1,000')).toBeInTheDocument();
    expect(screen.getByText('+₹600')).toBeInTheDocument();
    expect(screen.getByText('Gifts')).toBeInTheDocument();
    expect(screen.getByText('expense')).toBeInTheDocument();
    expect(screen.queryByText('Income')).not.toBeInTheDocument();
  });
});
