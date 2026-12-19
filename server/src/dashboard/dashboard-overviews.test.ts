import { describe, expect, it } from 'vitest';
import { getAccountOverview, getGoalsOverview } from './dashboard-overviews';
import type { FinancialAccountsService } from '../financial-accounts/financial-accounts.service';
import type { GoalRecord } from '../goals/goal.types';

describe('dashboard-overviews', () => {
  const accounts = (values: object[]) => values as Awaited<ReturnType<FinancialAccountsService['findAll']>>;
  const goals = (values: object[]) => values as GoalRecord[];

  describe('getAccountOverview', () => {
    it('sorts known active balances descending, retains ties in read order and compares only within each currency', () => {
      expect(getAccountOverview(accounts([
        { id: 1, displayName: 'Savings', currentBalance: 25, currency: 'INR' },
        { id: 2, name: 'Wallet', currentBalance: 75, currency: 'INR' },
        { id: 3, institutionName: 'Bank', openingBalance: 75, currency: 'USD' },
        { id: 4, currentBalance: 1000, currency: 'INR', isActive: false },
      ])).rows).toEqual([
        { id: 2, name: 'Wallet', balance: 75, currency: 'INR', percentage: 75 },
        { id: 3, name: 'Bank', balance: 75, currency: 'USD', percentage: 100 },
        { id: 1, name: 'Savings', balance: 25, currency: 'INR', percentage: 25 },
      ]);
    });

    it('preserves negative and zero balances while suppressing bars for missing or negative currency groups', () => {
      const result = getAccountOverview(accounts([
        { id: 1, currentBalance: 100, currency: 'INR' }, { id: 2, currency: 'INR' },
        { id: 3, currentBalance: -10, currency: 'USD' }, { id: 4, currentBalance: 100, currency: 'USD' },
        { id: 5, currentBalance: 0, openingBalance: 50, currency: 'EUR' }, { id: 6, currentBalance: 20 },
        { id: 7, currentBalance: NaN, currency: 'EUR' },
      ])).rows;
      expect(result.every((row) => row.percentage === null)).toBe(true);
      expect(result.map((row) => row.id)).toEqual([1, 4, 6, 5, 3, 2, 7]);
      expect(result.find((row) => row.id === 5)?.balance).toBe(0);
      expect(result.find((row) => row.id === 2)?.balance).toBeNull();
      expect(getAccountOverview([])).toEqual({ rows: [] });
    });
  });

  describe('getGoalsOverview', () => {
    it('uses persisted progress, preserves ratio ordering, counts all goals and limits visible rows to three', () => {
      const result = getGoalsOverview(goals([
        { id: 1, name: 'Low', targetAmount: 100, currentAmount: 10 },
        { id: 2, name: 'Complete', icon: 'gift', deadline: new Date('2027-01-01'), targetAmount: 100, currentAmount: 150 },
        { id: 3, name: 'Mid', targetAmount: 100, currentAmount: 50 },
        { id: 4, name: 'No target', targetAmount: 0, currentAmount: 20 },
      ]));
      expect(result).toMatchObject({ totalCount: 4, activeCount: 3 });
      expect(result.rows.map((row) => row.id)).toEqual([2, 3, 1]);
      expect(result.rows[0]).toMatchObject({ current: 150, target: 100, progress: 100, icon: 'gift', deadline: new Date('2027-01-01') });
    });

    it('keeps missing amounts unavailable, bounds negative progress and retains equal-ratio order', () => {
      const result = getGoalsOverview(goals([
        { id: 1, targetAmount: 100, currentAmount: null },
        { id: 2, targetAmount: null, currentAmount: 10 },
        { id: 3, targetAmount: 100, currentAmount: -10 },
      ]));
      expect(result.rows.map((row) => row.progress)).toEqual([null, null, 0]);
      expect(result).toMatchObject({ totalCount: 3, activeCount: 3 });
      expect(getGoalsOverview([])).toEqual({ totalCount: 0, activeCount: 0, rows: [] });
    });
  });
});
