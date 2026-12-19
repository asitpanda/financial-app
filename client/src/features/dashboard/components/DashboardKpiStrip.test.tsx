import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DashboardKpiStrip from './DashboardKpiStrip';

describe('DashboardKpiStrip', () => {
  it('renders balance, portfolio, investment, and return values', () => {
    render(<DashboardKpiStrip position={{ currency: 'INR', cashCurrency: 'INR', cashBalance: 1250, portfolioValue: 1200, overallWealth: 2450,
      profitLoss: 200, returnPercentage: 20, compatibleCurrency: true, estimatedCount: 0, cashUnavailableReason: '', unavailableReason: '',
      historyQuality: 'partial', unresolvedInvestmentIds: [] }} />);
    expect(screen.getByText('₹1,250')).toBeInTheDocument();
    expect(screen.getByText('₹1,200')).toBeInTheDocument();
    expect(screen.getByText('₹2,450')).toBeInTheDocument();
    expect(screen.getByText('₹200 (+20.0%)')).toBeInTheDocument();
  });
});