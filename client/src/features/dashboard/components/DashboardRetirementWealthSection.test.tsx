import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { InvestmentDashboardCategoryPerformanceRow } from '../../investments/types/investment.types';
import DashboardRetirementWealthSection from './DashboardRetirementWealthSection';

const retirementBucket: InvestmentDashboardCategoryPerformanceRow = {
  key: 'RETIREMENT', label: 'Retirement', holdings: 2,
  invested: 100, currentValue: 110, returnAmount: 15, returnPercentage: 15,
  sparkline: [], investmentIds: [1, 2],
};

const renderCard = (overrides: Partial<React.ComponentProps<typeof DashboardRetirementWealthSection>> = {}) =>
  render(<DashboardRetirementWealthSection height={380} currency="INR" bucket={retirementBucket} loading={false} unavailable={false} onOpenInvestments={vi.fn()} {...overrides} />);

describe('DashboardRetirementWealthSection', () => {
  it('shows the bucket values without recalculating its receipt-inclusive performance', () => {
    renderCard();
    expect(screen.getByText('Accumulated corpus')).toBeInTheDocument();
    expect(screen.getByText('Total invested')).toBeInTheDocument();
    expect(screen.getByText('Overall P/L')).toBeInTheDocument();
    expect(screen.getByText('₹110')).toBeInTheDocument();
    expect(screen.getByText('₹100')).toBeInTheDocument();
    expect(screen.getByText('+₹15 (15.0%)')).toBeInTheDocument();
    expect(screen.queryByText('Holdings')).not.toBeInTheDocument();
    expect(screen.getByText('Retirement trend unavailable')).toBeInTheDocument();
    expect(screen.getByText('Monthly planned funding')).toBeInTheDocument();
    expect(screen.getByText('Share of financial wealth')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows planned funding and financial wealth share with an accessible progress bar', () => {
    renderCard({ monthlyPlannedFunding: 25000, fundingMonth: '2027-01', wealthShare: 50.3 });
    expect(screen.getByText('₹25,000')).toBeInTheDocument();
    expect(screen.getByText('50.3%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Retirement share of financial wealth' })).toHaveAttribute('aria-valuenow', '50.3');
    expect(screen.queryByText('Holdings')).not.toBeInTheDocument();
  });

  it('preserves zero planned funding and zero wealth share', () => {
    renderCard({ monthlyPlannedFunding: 0, wealthShare: 0 });
    expect(screen.getByText('₹0')).toBeInTheDocument();
    expect(screen.getByText('0.0%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('retains shares above 100 percent while bounding the visual bar', () => {
    renderCard({ wealthShare: 125 });
    expect(screen.getByText('125.0%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '125.0% of overall financial wealth');
  });

  it('preserves negative performance and its return', () => {
    renderCard({ bucket: { ...retirementBucket, currentValue: 80, returnAmount: -20, returnPercentage: -20 } });
    expect(screen.getByText('₹80')).toBeInTheDocument();
    expect(screen.getByText('-₹20 (-20.0%)')).toBeInTheDocument();
  });

  it('shows the existing monthly bucket trend without claiming exact dates', () => {
    renderCard({ bucket: { ...retirementBucket, sparkline: [100, 110, 120] } });
    expect(screen.getByRole('img', { name: 'Retirement wealth trend, estimated monthly bucket values' })).toBeInTheDocument();
    expect(screen.getByText('Estimated monthly trend')).toBeInTheDocument();
    expect(screen.getByLabelText('Monthly point 2: ₹110, estimated; date unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Retirement trend unavailable')).not.toBeInTheDocument();
  });

  it('does not connect or fill across missing monthly values', () => {
    renderCard({ bucket: { ...retirementBucket, sparkline: [100, 110, Number.NaN, 120, 125] } });
    const chart = screen.getByRole('img', { name: 'Retirement wealth trend, estimated monthly bucket values' });
    expect(chart.querySelectorAll('path[fill="none"]')).toHaveLength(2);
    expect(screen.getByLabelText('Monthly point 4: ₹120, estimated; date unavailable')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Monthly point 3:/)).not.toBeInTheDocument();
  });

  it('hides the trend when only one valid value exists', () => {
    renderCard({ bucket: { ...retirementBucket, sparkline: [Number.NaN, 110] } });
    expect(screen.getByText('Retirement trend unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('keeps a valid zero-valued trend visible', () => {
    renderCard({ bucket: { ...retirementBucket, sparkline: [0, 0] } });
    expect(screen.getByRole('img', { name: 'Retirement wealth trend, estimated monthly bucket values' })).toBeInTheDocument();
    expect(screen.getByLabelText('Monthly point 1: ₹0, estimated; date unavailable')).toBeInTheDocument();
  });

  it('provides an exact-value estimated tooltip through keyboard focus', async () => {
    const user = userEvent.setup();
    renderCard({ bucket: { ...retirementBucket, sparkline: [100, 110] } });
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByLabelText('Monthly point 1: ₹100, estimated; date unavailable')).toHaveFocus();
    expect(await screen.findByText('Estimated bucket value; date unavailable.')).toBeInTheDocument();
  });

  it('preserves zero corpus and invested capital without inventing a return', () => {
    renderCard({ bucket: { ...retirementBucket, currentValue: 0, invested: 0, returnAmount: 0, returnPercentage: null } });
    expect(screen.getAllByText('₹0')).toHaveLength(2);
    expect(screen.getByText('₹0 (Return unavailable)')).toBeInTheDocument();
  });

  it('keeps corpus visible when the server reports unavailable performance', () => {
    renderCard({ bucket: { ...retirementBucket, returnAmount: null, returnPercentage: null } });
    expect(screen.getByText('₹110')).toBeInTheDocument();
    expect(screen.getByText('₹100')).toBeInTheDocument();
    expect(screen.getByText('Unavailable (Return unavailable)')).toBeInTheDocument();
    expect(screen.queryByText('+₹0 (0.0%)')).not.toBeInTheDocument();
  });

  it('keeps missing monetary values unavailable instead of displaying zero', () => {
    renderCard({ bucket: { ...retirementBucket, currentValue: Number.NaN, invested: Number.NaN, returnAmount: Number.NaN } });
    expect(screen.getAllByText('Unavailable')).toHaveLength(4);
    expect(screen.getByText('Unavailable (Return unavailable)')).toBeInTheDocument();
  });

  it('shows loading without presenting an empty bucket', () => {
    renderCard({ loading: true, bucket: undefined });
    expect(screen.getByRole('status')).toHaveTextContent('Loading retirement wealth...');
    expect(screen.queryByText('No retirement holdings')).not.toBeInTheDocument();
  });

  it('shows failed analytics without presenting an empty bucket', () => {
    renderCard({ unavailable: true, bucket: undefined });
    expect(screen.getByRole('alert')).toHaveTextContent('Retirement analytics could not be loaded.');
    expect(screen.queryByText('No retirement holdings')).not.toBeInTheDocument();
  });

  it('shows an empty state when the successful analytics has no retirement bucket', () => {
    renderCard({ bucket: undefined });
    expect(screen.getByText('No retirement holdings')).toBeInTheDocument();
  });

  it('retains Investments navigation when the bucket is empty', async () => {
    const user = userEvent.setup();
    const onOpenInvestments = vi.fn();
    renderCard({ bucket: undefined, onOpenInvestments });
    const action = screen.getByRole('button', { name: 'View Investments' });
    expect(action).toHaveTextContent('View Investments');
    await user.click(action);
    expect(onOpenInvestments).toHaveBeenCalledOnce();
  });
});