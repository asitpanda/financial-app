import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DashboardGoalsOverviewSection from './DashboardGoalsOverviewSection';

const goal = { id: 'goal-1', name: 'Emergency Fund', targetAmount: 1000, currentAmount: 250, deadline: '2026-12-31' };

describe('DashboardGoalsOverviewSection', () => {
  it('renders progress and sends the selected goal to edit', async () => {
    const user = userEvent.setup();
    const onEditGoal = vi.fn();
    render(<DashboardGoalsOverviewSection goals={[goal] as never} visibleGoals={[goal] as never} activeGoalsCount={1} onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={onEditGoal} />);
    expect(screen.getByText('Emergency Fund')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Emergency Fund progress' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.queryByText('Retirement wealth')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Emergency Fund' }));
    expect(onEditGoal).toHaveBeenCalledWith(goal);
  });

  it('shows the create action when there are no goals', async () => {
    const user = userEvent.setup();
    const onCreateGoal = vi.fn();
    render(<DashboardGoalsOverviewSection goals={[]} visibleGoals={[]} activeGoalsCount={0} onViewAll={vi.fn()} onCreateGoal={onCreateGoal} onEditGoal={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Create Goal' }));
    expect(onCreateGoal).toHaveBeenCalledOnce();
  });

  it('distinguishes unavailable goal data from an empty goal list', () => {
    render(<DashboardGoalsOverviewSection goals={[]} visibleGoals={[]} activeGoalsCount={0} onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={vi.fn()} unavailable />);
    expect(screen.getByRole('alert')).toHaveTextContent('Goals could not be loaded.');
    expect(screen.queryByText('No goals yet')).not.toBeInTheDocument();
  });

  it('shows goal loading without an empty-state action', () => {
    render(<DashboardGoalsOverviewSection goals={[]} visibleGoals={[]} activeGoalsCount={0} onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={vi.fn()} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading goals...');
    expect(screen.queryByRole('button', { name: 'Create Goal' })).not.toBeInTheDocument();
  });

  it('keeps missing goal amounts unavailable rather than rendering zero progress', () => {
    const missing = { ...goal, currentAmount: null };
    render(<DashboardGoalsOverviewSection goals={[missing] as never} visibleGoals={[missing] as never} activeGoalsCount={1} onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={vi.fn()} />);
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});