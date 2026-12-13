import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent } from '../../../test/test-utils';
import { useInvestmentDashboardAnalytics } from '../../investments/hooks/useInvestments';
import DashboardCashAvailabilitySection from './DashboardCashAvailabilitySection';

vi.mock('../../investments/hooks/useInvestments', () => ({ useInvestmentDashboardAnalytics: vi.fn() }));

describe('DashboardCashAvailabilitySection', () => {
  const cashSummary = { balance: 1000, currency: 'INR', unavailableReason: '' };
  beforeEach(() => {
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: {
      responseContext: { currency: 'INR' }, widgets: {
        contributionSchedule: { month: '2026-12', nextMonth: '2027-01', quality: 'complete', cashNeeded: 400, arrears: 100, overdue: 50, nextMonthCashNeeded: 200 },
        kpis: { upcomingMaturity: { value: 300, unrecordedCount: 1 } },
      },
    }, isLoading: false, isError: false } as never);
  });
  it('shows projected cash with separate dues and expected receipts, and retains investment navigation', async () => {
    const user = userEvent.setup();
    const onOpenInvestments = vi.fn();
    renderWithProviders(<DashboardCashAvailabilitySection cashSummary={cashSummary} onOpenInvestments={onOpenInvestments} />);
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
    renderWithProviders(<DashboardCashAvailabilitySection cashSummary={{ ...cashSummary, balance: 100 }} onOpenInvestments={vi.fn()} />);
    expect(screen.getByText('-₹300')).toBeInTheDocument();
  });
  it('shows a load failure rather than zero cash or zero obligations', () => {
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: undefined, isLoading: false, isError: true } as never);
    renderWithProviders(<DashboardCashAvailabilitySection cashSummary={cashSummary} onOpenInvestments={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Cash outlook could not be loaded.');
    expect(screen.queryByText('₹0')).not.toBeInTheDocument();
  });
  it('does not display unloaded account balances as available cash', () => {
    renderWithProviders(<DashboardCashAvailabilitySection cashSummary={cashSummary} loading onOpenInvestments={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading cash outlook...');
    expect(screen.queryByText('₹1,000')).not.toBeInTheDocument();
  });
});