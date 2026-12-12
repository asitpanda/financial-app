import { mockInvestmentsData } from './investments';
import { mockInvestmentEventsData } from './investmentEvents';
import { mockInvestmentContributionPlansData } from './investmentContributionPlans';
import { mockInvestmentBenefitsData } from './investmentBenefits';
import { mockValuationSnapshotsData } from './valuationSnapshots';
import { mockFinancialAccountsData } from './financialAccounts';
import { mockTransactionsStore } from './transactions';
import { mockGoalsStore } from './goals';
import { createMockStore } from './mock-unit-of-work';

export const mockInvestmentsStore = createMockStore(mockInvestmentsData);
export const mockInvestmentEventsStore = createMockStore(
  mockInvestmentEventsData,
);
export const mockContributionPlansStore = createMockStore(
  mockInvestmentContributionPlansData,
);
export const mockBenefitsStore = createMockStore(mockInvestmentBenefitsData);
export const mockValuationSnapshotsStore = createMockStore(
  mockValuationSnapshotsData,
);
export const mockFinancialAccountsStore = createMockStore(
  mockFinancialAccountsData,
);

function checkpoint<T>(store: T[]) {
  const snapshot = structuredClone(Array.from(store));
  return () => {
    store.splice(0, store.length, ...snapshot);
  };
}

// Keep each operation synchronous so no request can observe a partially applied mock write.
export function withMockFinancialTransaction<T>(work: () => T): T {
  const restore = [
    checkpoint(mockInvestmentsStore),
    checkpoint(mockInvestmentEventsStore),
    checkpoint(mockContributionPlansStore),
    checkpoint(mockBenefitsStore),
    checkpoint(mockValuationSnapshotsStore),
    checkpoint(mockFinancialAccountsStore),
    checkpoint(mockTransactionsStore),
    checkpoint(mockGoalsStore),
  ];
  try {
    return work();
  } catch (error) {
    restore.forEach((rollback) => rollback());
    throw error;
  }
}
