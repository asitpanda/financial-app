import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DashboardAccountsSection from './DashboardAccountsSection';

describe('DashboardAccountsSection', () => {
  it('renders balances and opens the matching account for editing', async () => {
    const user = userEvent.setup();
    const onEditAccount = vi.fn();
    render(<DashboardAccountsSection accountOverviewRows={[{ id: 2, name: 'Savings', balance: 1250, currency: 'INR', percentage: 100 }]} onAddAccount={vi.fn()} onEditAccount={onEditAccount} />);
    expect(screen.getByText('₹1,250')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Savings balance share in INR' })).toHaveAttribute('aria-valuenow', '100');
    await user.click(screen.getByRole('button', { name: /Savings/ }));
    expect(onEditAccount).toHaveBeenCalledWith(2);
  });

  it('shows the empty state and invokes add account', async () => {
    const user = userEvent.setup();
    const onAddAccount = vi.fn();
    render(<DashboardAccountsSection accountOverviewRows={[]} onAddAccount={onAddAccount} onEditAccount={vi.fn()} />);
    expect(screen.getByText('No active accounts')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Add Account' })[1]);
    expect(onAddAccount).toHaveBeenCalledOnce();
  });

  it('distinguishes an account loading failure from an empty account list', () => {
    render(<DashboardAccountsSection unavailable accountOverviewRows={[]} onAddAccount={vi.fn()} onEditAccount={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Account balances could not be loaded.');
    expect(screen.queryByText('No active accounts')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Account' })).toBeEnabled();
  });

  it('shows missing balances as unavailable and preserves a recorded zero', () => {
    render(<DashboardAccountsSection accountOverviewRows={[
      { id: 1, name: 'Missing', balance: null, currency: 'INR' },
      { id: 2, name: 'Empty wallet', balance: 0, currency: 'INR' },
    ]} onAddAccount={vi.fn()} onEditAccount={vi.fn()} />);
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText('₹0')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('distinguishes loading from an empty account list and preserves add access', () => {
    render(<DashboardAccountsSection loading accountOverviewRows={[]} onAddAccount={vi.fn()} onEditAccount={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading accounts...');
    expect(screen.queryByText('No active accounts')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Account' })).toBeEnabled();
  });
});