import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderWithProviders, screen, userEvent } from '../../../test/test-utils';
import { useInvestmentDashboardAnalytics } from '../../investments/hooks/useInvestments';
import type { FinancialWealthProgression } from '../../investments/types/investment.types';
import DashboardWealthProgressionSection from './DashboardWealthProgressionSection';

vi.mock('../../investments/hooks/useInvestments', () => ({ useInvestmentDashboardAnalytics: vi.fn() }));

const history = (): FinancialWealthProgression => ({
  currency: 'INR', historyQuality: 'partial', from: '2026-01-01T23:59:59.999Z', to: '2026-02-28T23:59:59.999Z', unavailableReasons: [],
  points: [
    { date: '2026-01-01T23:59:59.999Z', cashBalance: 500, investmentWealth: 1000, overallWealth: 1500, estimated: true, onboardingCount: 1, unavailableReasons: [] },
    { date: '2026-02-28T23:59:59.999Z', cashBalance: 400, investmentWealth: 1200, overallWealth: 1600, estimated: false, onboardingCount: 0, unavailableReasons: [] },
  ],
});

describe('DashboardWealthProgressionSection', () => {
  beforeEach(() => {
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: { widgets: { financialWealthProgression: history() } }, isLoading: false, isError: false } as never);
  });

  it('shows consolidated and investment series with supported periods and no redundant coverage badge', () => {
    renderWithProviders(<DashboardWealthProgressionSection />);
    expect(screen.getByRole('group', { name: 'Recorded overall and investment wealth history' })).toBeInTheDocument();
    expect(screen.queryByText('Recorded history · Partial')).not.toBeInTheDocument();
    expect(screen.getByText('Jan', { selector: 'text' })).toBeInTheDocument();
    expect(screen.getByText('Feb', { selector: 'text' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1Y' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '3Y' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'All' })).toBeEnabled();
  });

  it('uses fiscal-year ticks for multi-year history and month ticks for one year without dropping observations', async () => {
    const user = userEvent.setup();
    const longHistory = history();
    longHistory.points = Array.from({ length: 72 }, (_, index) => ({
      ...longHistory.points[0], date: new Date(Date.UTC(2021, index + 1, 0, 23, 59, 59, 999)).toISOString(),
    }));
    longHistory.from = longHistory.points[0].date;
    longHistory.to = longHistory.points[71].date;
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: { widgets: { financialWealthProgression: longHistory } }, isLoading: false, isError: false } as never);
    renderWithProviders(<DashboardWealthProgressionSection />);
    const chart = screen.getByRole('group', { name: 'Recorded overall and investment wealth history' });
    const ticks = () => Array.from(chart.querySelectorAll(':scope > text'));
    expect(ticks()[0]).toHaveTextContent('FY 2020-21');
    expect(ticks().at(-1)).toHaveTextContent('FY 2026-27');
    expect(ticks().length).toBeLessThanOrEqual(7);
    expect(chart.querySelectorAll('g[tabindex="0"]')).toHaveLength(72);
    await user.click(screen.getByRole('button', { name: '1Y' }));
    expect(ticks()[0]).toHaveTextContent('Dec');
    expect(ticks().at(-1)).toHaveTextContent('Dec');
    expect(ticks().every((tick) => /^[A-Z][a-z]{2}$/.test(tick.textContent ?? ''))).toBe(true);
    expect(chart.querySelectorAll('g[tabindex="0"]')).toHaveLength(13);
  });

  it('fits the plot to its available content width and height when the card is resized', () => {
    const callbacks: ResizeObserverCallback[] = [];
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { callbacks.push(callback); }
      observe = observe;
      disconnect = disconnect;
    });
    try {
      const { unmount } = renderWithProviders(<DashboardWealthProgressionSection />);
      const chart = screen.getByRole('group', { name: 'Recorded overall and investment wealth history' });
      expect(observe).toHaveBeenCalledWith(chart.parentElement);
      act(() => callbacks[0]([{ contentRect: { width: 640, height: 360 } } as ResizeObserverEntry], {} as ResizeObserver));
      expect(chart).toHaveAttribute('viewBox', '0 0 640 360');
      expect(chart.querySelectorAll('circle')[2]).toHaveAttribute('cx', '616');
      expect(chart.querySelector('path')?.getAttribute('d')).toContain('L 616 316 L 100 316 Z');
      act(() => callbacks[0]([{ contentRect: { width: 840, height: 400 } } as ResizeObserverEntry], {} as ResizeObserver));
      expect(chart).toHaveAttribute('viewBox', '0 0 840 400');
      expect(chart.querySelectorAll('circle')[2]).toHaveAttribute('cx', '816');
      expect(chart.querySelector('path')?.getAttribute('d')).toContain('L 816 356 L 100 356 Z');
      unmount();
      expect(disconnect).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('provides exact cash and wealth values and onboarding context in a tooltip', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardWealthProgressionSection />);
    const point = screen.getByLabelText(/overall wealth ₹1,500, investment wealth ₹1,000/);
    await user.pointer([{ target: point, coords: { clientX: 200, clientY: 100 } }, { target: point, coords: { clientX: 220, clientY: 120 } }]);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Cash: ₹500');
    expect(tooltip).toHaveTextContent('Includes estimated investment values');
    expect(tooltip).toHaveTextContent('1 holding onboarded; not investment gains');
  });

  it('keeps exact-value tooltips accessible through keyboard focus without mouse coordinates', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardWealthProgressionSection />);
    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.tab();
    expect(screen.getByLabelText(/overall wealth ₹1,500, investment wealth ₹1,000/)).toHaveFocus();
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Overall wealth: ₹1,500');
    expect(tooltip).toHaveTextContent('Investment wealth: ₹1,000');
  });

  it('fills overall wealth to zero even when recorded wealth is negative, without stacking investment wealth', () => {
    const signed = history();
    signed.points[1].cashBalance = -1600;
    signed.points[1].overallWealth = -400;
    signed.points.push({ date: '2026-03-31T23:59:59.999Z', cashBalance: 0, investmentWealth: 0, overallWealth: 0, estimated: false, onboardingCount: 0, unavailableReasons: [] });
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: { widgets: { financialWealthProgression: signed } }, isLoading: false, isError: false } as never);
    renderWithProviders(<DashboardWealthProgressionSection />);
    const chart = screen.getByRole('group', { name: 'Recorded overall and investment wealth history' });
    const paths = chart.querySelectorAll('path');
    const circles = chart.querySelectorAll('circle');
    const zeroY = circles[4].getAttribute('cy');
    expect(paths[0].getAttribute('d')).toContain(`L ${circles[4].getAttribute('cx')} ${zeroY} L ${circles[0].getAttribute('cx')} ${zeroY} Z`);
    expect(Number(circles[2].getAttribute('cy'))).toBeGreaterThan(Number(zeroY));
    expect(paths[1]).toHaveAttribute('fill', 'none');
    expect(paths[2]).toHaveAttribute('fill', 'none');
    expect(paths[2]).toHaveAttribute('stroke-dasharray', '7 4');
  });

  it('splits the overall wealth fill at unknown observations rather than bridging the gap', () => {
    const partial = history();
    partial.points[1].overallWealth = null;
    partial.points[1].cashBalance = null;
    partial.points.push({ ...partial.points[0], date: '2026-03-31T23:59:59.999Z' });
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: { widgets: { financialWealthProgression: partial } }, isLoading: false, isError: false } as never);
    renderWithProviders(<DashboardWealthProgressionSection />);
    const chart = screen.getByRole('group', { name: 'Recorded overall and investment wealth history' });
    const path = chart.querySelector('path')?.getAttribute('d') ?? '';
    expect(path.match(/M /g)).toHaveLength(2);
    expect(path.match(/Z/g)).toHaveLength(2);
    expect(screen.getByText('Overall wealth is unavailable for some dates.')).toBeInTheDocument();
  });

  it('keeps missing combined wealth visibly unavailable while retaining known investment values', () => {
    const partial = history();
    partial.points[0].overallWealth = null;
    partial.points[0].cashBalance = null;
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: { widgets: { financialWealthProgression: partial } }, isLoading: false, isError: false } as never);
    renderWithProviders(<DashboardWealthProgressionSection />);
    expect(screen.getByText('Overall wealth is unavailable for some dates.')).toBeInTheDocument();
    expect(screen.getByLabelText(/overall wealth Unavailable, investment wealth ₹1,000/)).toBeInTheDocument();
  });

  it('distinguishes an unavailable response from a failed analytics request', () => {
    vi.mocked(useInvestmentDashboardAnalytics).mockReturnValue({ data: undefined, isLoading: false, isError: true } as never);
    renderWithProviders(<DashboardWealthProgressionSection />);
    expect(screen.getByRole('alert')).toHaveTextContent('Wealth history could not be loaded.');
    expect(screen.queryByRole('group', { name: 'Recorded overall and investment wealth history' })).not.toBeInTheDocument();
  });
});