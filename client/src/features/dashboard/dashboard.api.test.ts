import { describe, expect, it, vi } from 'vitest';
import apiClient from '../../api/client';
import { getDashboardAnalytics } from './dashboard.api';

vi.mock('../../api/client', () => ({ default: { get: vi.fn() } }));

describe('getDashboardAnalytics', () => {
  it('uses the main Dashboard endpoint and preserves nulls and widget nodes', async () => {
    const data = { financialPosition: { overallWealth: null }, responseContext: { currency: 'INR' },
      widgets: { financialWealthProgression: { points: [] }, cashAvailabilityOutlook: { cashAfterCommitments: -300 },
        retirementWealth: { bucket: null }, financialMovementSummary: { all: { netCashMovement: null } },
        accountOverview: { rows: [] }, goalsOverview: { totalCount: 0, activeCount: 0, rows: [] } } };
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data });
    expect(await getDashboardAnalytics()).toBe(data);
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard');
  });
});
