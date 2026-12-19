import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DashboardGoalsOverviewSection from './DashboardGoalsOverviewSection';

const goal = { id: 'goal-1', name: 'Emergency Fund', icon: null, target: 1000, current: 250, progress: 25, deadline: '2026-12-31' };

describe('DashboardGoalsOverviewSection', () => {
  it('renders progress and sends the selected goal to edit', async () => {
    const user = userEvent.setup();
    const onEditGoal = vi.fn();
    render(<DashboardGoalsOverviewSection overview={{ rows: [goal], totalCount: 7, activeCount: 5 }} onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={onEditGoal} />);
    expect(screen.getByText('Emergency Fund')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Emergency Fund progress' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.queryByText('Retirement wealth')).not.toBeInTheDocument();
    expect(screen.getByText('5 Active Goals')).toBeInTheDocument();
    expect(screen.getByText('Of 7')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Emergency Fund' }));
    expect(onEditGoal).toHaveBeenCalledWith(goal);
  });

  it('shows the create action when there are no goals', async () => {
    const user = userEvent.setup();
    const onCreateGoal = vi.fn();
    render(<DashboardGoalsOverviewSection overview={{ rows: [], totalCount: 0, activeCount: 0 }} onViewAll={vi.fn()} onCreateGoal={onCreateGoal} onEditGoal={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Create Goal' }));
    expect(onCreateGoal).toHaveBeenCalledOnce();
  });

  it('distinguishes unavailable goal data from an empty goal list', () => {
    render(<DashboardGoalsOverviewSection onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={vi.fn()} unavailable />);
    expect(screen.getByRole('alert')).toHaveTextContent('Goals could not be loaded.');
    expect(screen.queryByText('No goals yet')).not.toBeInTheDocument();
  });

  it('shows goal loading without an empty-state action', () => {
    render(<DashboardGoalsOverviewSection onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={vi.fn()} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading goals...');
    expect(screen.queryByRole('button', { name: 'Create Goal' })).not.toBeInTheDocument();
  });

  it('keeps missing goal amounts unavailable rather than rendering zero progress', () => {
    const missing = { ...goal, current: null, progress: null };
    render(<DashboardGoalsOverviewSection overview={{ rows: [missing], totalCount: 1, activeCount: 1 }} onViewAll={vi.fn()} onCreateGoal={vi.fn()} onEditGoal={vi.fn()} />);
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});