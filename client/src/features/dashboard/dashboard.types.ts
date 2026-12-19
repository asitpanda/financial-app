import type { CategoryRecord } from '../categories/categories.types';
import type { GoalRecord } from '../goals/goal.types';
import type { TransactionRecord } from '../transactions/transaction.types';
import type { InvestmentDashboardCategoryPerformanceRow } from '../investments/types/investment.types';

export interface DashboardInvestmentContributionPlan {
  id: string | number;
  cadenceUnit: string;
  cadenceInterval: number;
  amount: number;
  nextDueDate?: string | null;
  isActive?: boolean;
}

export interface DashboardInvestmentRecord {
  id: string | number;
  assetTaxonomyId?: string | number | null;
  name: string;
  assetType?: string;
  assetCategory?: string;
  type?: string;
  category?: string;
  institutionName?: string | null;
  institution?: string;
  totalInvested: number;
  currentValue?: number;
  accountingTreatment?: 'INVESTMENT' | 'INSURANCE_SAVINGS' | 'PROTECTION_EXPENSE' | null;
  startDate?: string | null;
  status: 'active' | 'matured' | 'closed';
  maturityDate?: string | null;
  insuranceCover?: number;
  referenceNumber?: string | null;
  createdAt?: string;
  lastValuationAt?: string | null;
  activeContributionPlan?: DashboardInvestmentContributionPlan | null;
}

export interface DashboardInvestmentActionItem {
  id: string | number;
  name: string;
  kind: 'overdue' | 'due' | 'maturing';
  date: string;
  amount: number;
}

export interface DashboardTaxonomyNode {
  id: string | number;
  label: string;
  level?: number;
  isActive?: boolean;
  parentId?: string | number | null;
  sortOrder?: number;
}

export interface DashboardAccountRecord {
  id: string | number;
  name?: string;
  displayName?: string;
  institutionName?: string;
  openingBalance?: number;
  currentBalance?: number;
  accountType?: string;
  currency?: string;
  isActive?: boolean;
}

export interface DashboardPageData {
  transactions: TransactionRecord[];
  transactionsUnavailable?: boolean;
  goals: GoalRecord[];
  goalsUnavailable?: boolean;
  categories: CategoryRecord[];
  accounts: DashboardAccountRecord[];
  accountsUnavailable?: boolean;
  investments: DashboardInvestmentRecord[];
  taxonomyNodes: DashboardTaxonomyNode[];
}

export interface DashboardAccountOverviewRow {
  id: string | number;
  name: string;
  balance: number | null;
  currency: string | null;
  percentage?: number | null;
}

export type DashboardMovementPeriod = 'thisMonth' | 'lastMonth' | 'all';

export interface DashboardFinancialMovement {
  month: string | null; currency: string | null; count: number;
  from: string | null; to: string; unavailableReason: string;
  income: number | null; expense: number | null; investmentContributions: number | null;
  investmentReceipts: number | null; internalTransfers: number | null; netCashMovement: number | null;
}

export interface DashboardGoalOverviewRow {
  id: string | number; name: string; icon: string | null; deadline: string | null;
  current: number | null; target: number | null; progress: number | null;
}

export interface DashboardCategoryPieItem {
  name: string;
  value: number;
  color: string;
  percentage: number;
}

export interface DashboardMonthlySummary {
  highestIncome: TransactionRecord | null;
  highestExpense: TransactionRecord | null;
  totalTransactions: number;
  averageExpense: number;
  savingsRate: number;
}

export interface DashboardInvestmentSummary {
  activeCount: number;
  periodTotalInvested: number;
  periodCurrentValue: number;
  periodUnrealisedGain: number;
  periodUnrealisedGainPct: number;
  insuranceCover: number;
  insuranceSavingsContribution: number;
  protectionExpenseTotal: number;
  allocationBreakdown: Array<{
    key: string;
    label: string;
    value: number;
    pct: number;
  }>;
  upcomingContributionAmount: number;
  upcomingMaturityAmount: number;
  actionItems: DashboardInvestmentActionItem[];
  actionItemsTotalCount: number;
  staleValuationCount: number;
}
export interface FinancialWealthProgression {
  currency: string;
  historyQuality: 'partial';
  from: string | null;
  to: string;
  unavailableReasons: string[];
  points: Array<{
    date: string;
    cashBalance: number | null;
    investmentWealth: number | null;
    overallWealth: number | null;
    estimated: boolean;
    onboardingCount: number;
    unavailableReasons: string[];
  }>;
}

export interface DashboardAnalyticsResponse {
  financialPosition: {
    currency: string; cashCurrency?: string; cashBalance: number | null;
    portfolioValue: number | null; overallWealth: number | null;
    profitLoss: number | null; returnPercentage: number | null;
    compatibleCurrency: boolean; estimatedCount: number;
    cashUnavailableReason: string; unavailableReason: string;
    historyQuality: 'partial'; unresolvedInvestmentIds: number[];
  };
  responseContext: {
    generatedAt: string; calculationVersion: string; currency: string;
    timezone: string; calendar: string; fiscalYearStartMonth: number;
    availableFrom: string | null; availableTo: string;
  };
  widgets: {
    financialWealthProgression: FinancialWealthProgression;
    cashAvailabilityOutlook: {
      currency: string; cashCurrency?: string; cashBalance: number | null;
      month?: string; nextMonth?: string; remaining: number | null;
      overdue: number | null; nextMonthNeeded: number | null;
      cashAfterCommitments: number | null; expectedMaturities: number | null;
      unrecordedMaturities: number; unavailableReason: string;
    };
    retirementWealth: {
      bucket: InvestmentDashboardCategoryPerformanceRow | null;
      currency: string; monthlyPlannedFunding: number | null; fundingMonth?: string;
      wealthShare: number | null; unavailableReason: string;
    };
    financialMovementSummary: Record<DashboardMovementPeriod, DashboardFinancialMovement>;
    accountOverview: { rows: DashboardAccountOverviewRow[] };
    goalsOverview: { totalCount: number; activeCount: number; rows: DashboardGoalOverviewRow[] };
  };
}
