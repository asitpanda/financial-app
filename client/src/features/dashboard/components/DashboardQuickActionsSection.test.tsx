import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DashboardQuickActionsSection from './DashboardQuickActionsSection';

describe('DashboardQuickActionsSection', () => {
  it('fires each quick action', async () => {
    const user = userEvent.setup();
    const actions = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    render(<DashboardQuickActionsSection onAddTransaction={actions[0]} onAddGoal={actions[1]} onAddCategory={actions[2]} onAddInvestment={actions[3]} />);
    for (const name of ['Add Transaction', 'Add Goal', 'Add Category', 'Add Investment']) {
      await user.click(screen.getByRole('button', { name: new RegExp(name) }));
    }
    actions.forEach((action) => expect(action).toHaveBeenCalledOnce());
  });

  it('disables duplicate actions while prerequisites are loading', () => {
    render(<DashboardQuickActionsSection actionLoading onAddTransaction={vi.fn()} onAddGoal={vi.fn()} onAddCategory={vi.fn()} onAddInvestment={vi.fn()} />);
    for (const button of screen.getAllByRole('button').filter((button) => button.textContent?.startsWith('Add'))) {
      expect(button).toBeDisabled();
    }
  });
});