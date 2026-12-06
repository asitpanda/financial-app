import { describe, expect, it } from 'vitest';
import { GoalTrackingMode } from '@prisma/client';
import { resolveGoalTransactionDelta } from './goal-progress';

describe('resolveGoalTransactionDelta', () => {
  it.each([
    ['EXPENSE', 150000], ['INCOME', -150000], ['TRANSFER', 0], ['INVESTMENT', 0],
  ])('counts %s correctly toward purchase achievement', (type, expected) => {
    expect(resolveGoalTransactionDelta({ type, amount: 150000 }, GoalTrackingMode.PURCHASE)).toBe(expected);
  });
  it.each([
    ['EXPENSE', -100], ['INCOME', 100], ['TRANSFER', 100], ['INVESTMENT', 100],
  ])('preserves the default savings effect for %s', (type, expected) => {
    expect(resolveGoalTransactionDelta({ type, amount: 100 })).toBe(expected);
  });
  it('leaves progress unchanged for zero amounts', () => {
    expect(resolveGoalTransactionDelta({ type: 'EXPENSE', amount: 0 }, GoalTrackingMode.PURCHASE)).toBe(0);
  });
});