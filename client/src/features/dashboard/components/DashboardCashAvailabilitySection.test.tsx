import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent } from '../../../test/test-utils';
import DashboardCashAvailabilitySection from './DashboardCashAvailabilitySection';

describe('DashboardCashAvailabilitySection', () => {
  const outlook = { currency: 'INR', cashCurrency: 'INR', cashBalance: 1000, month: '2026-12', nextMonth: '2027-01',
    remaining: 400, overdue: 150, nextMonthNeeded: 200, expectedMaturities: 300,
    cashAfterCommitments: 600, unrecordedMaturities: 1, unavailableReason: '' };
  it('shows projected cash with separate dues and expected receipts, and retains investment navigation', async () => {
    const user = userEvent.setup();
    const onOpenInvestments = vi.fn();
    renderWithProviders(<DashboardCashAvailabilitySection outlook={outlook} onOpenInvestments={onOpenInvestments} />);
    expect(screen.getByText('₹400')).toBeInTheDocument();
    expect(screen.getByText('₹300')).toBeInTheDocument();
    expect(screen.getByText('Projected cash after scheduled payments')).toBeInTheDocument();
    expect(screen.getByText('₹600')).toBeInTheDocument();
    expect(screen.queryByText('Unavailable')).not.toBeInTheDocument();
    expect(screen.queryByText(/Schedules do not identify verified bank-funded/)).not.toBeInTheDocument();
    expect(screen.getByText(/Outstanding overdue payments/)).toHaveTextContent('₹150');
    expect(screen.getByText(/no recorded payout amount/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Investments' }));
    expect(onOpenInvestments).toHaveBeenCalledOnce();
  });
  it('displays a projected shortfall rather than clamping it to zero', () => {
    renderWithProviders(<DashboardCashAvailabilitySection outlook={{ ...outlook, cashBalance: 100, cashAfterCommitments: -300 }} onOpenInvestments={vi.fn()} />);
    expect(screen.getByText('-₹300')).toBeInTheDocument();
  });
  it('shows a load failure rather than zero cash or zero obligations', () => {
    renderWithProviders(<DashboardCashAvailabilitySection unavailable onOpenInvestments={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Cash outlook could not be loaded.');
    expect(screen.queryByText('₹0')).not.toBeInTheDocument();
  });
  it('does not display unloaded account balances as available cash', () => {
    renderWithProviders(<DashboardCashAvailabilitySection outlook={outlook} loading onOpenInvestments={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading cash outlook...');
    expect(screen.queryByText('₹1,000')).not.toBeInTheDocument();
  });
});