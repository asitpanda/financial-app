import type { InvestmentEventType } from '@prisma/client';
import type { EventLike, SnapshotLike, SummaryInvestment } from '../investment.types';

export type AnalyticsQuery = {
  range: 'ALL';
  granularity: 'YEAR' | 'MONTH';
  calendar: 'FISCAL';
  fiscalYearStartMonth: number;
  from?: Date;
  to?: Date;
  includeCapitalAdditions?: boolean;
};

export type AnalyticsCapitalAddition = {
  eventId: string | number | null;
  investmentId: string;
  investmentName: string;
  eventDate: string;
  type: 'CONTRIBUTION' | 'PREMIUM';
  amount: number;
};

export type AnalyticsPeriod = { key: string; label: string; startDate: Date; endDate: Date };
export type AnalyticsActivity = { openingCapital: number; openingIncomeCredit: number; newContribution: number; newWithdrawal: number; newBenefitReceipt: number; newPremium: number; newIncomeCredit: number; netCashFlow: number };
export type AnalyticsState = { cumulativeInvested: number; cumulativeWithdrawn: number; cumulativeReceived: number; portfolioValue: number | null; returnAmount: number | null };
export type AnalyticsPoint = { period: AnalyticsPeriod; activity: AnalyticsActivity; state: AnalyticsState; breakdown: { invested: Record<string, number>; returns: Record<string, number | null> }; valueSources: { snapshot: number; derived: number; invested: number }; dataQuality: { cashFlow: 'partial' | 'unknown'; portfolioValue: 'observed' | 'derived' | 'carried_forward' | 'unknown' }; capitalAdditions?: AnalyticsCapitalAddition[] };
export type AnalyticsFacts = { investments: SummaryInvestment[]; events: EventLike[]; snapshots: SnapshotLike[] };

export type WealthGrowthBreakdown = {
  key: string;
  label: string;
  from: string;
  to: string;
  currency: string;
  openingWealth: number | null;
  newlyOnboardedWealth: number | null;
  contributions: number | null;
  receipts: number | null;
  currentWealth: number | null;
  netAdditionalFunding: number | null;
  periodProfitLoss: number | null;
  wealthGrowth: number | null;
  wealthGrowthPercentage: number | null;
  fundingPercentage: number | null;
  gainPercentage: number | null;
  valueSources: { snapshotBackedValue: number; estimatedValue: number; estimatedCount: number };
  estimated: boolean;
  historyQuality: 'partial';
  unavailableReasons: string[];
};

export function reconcileWealthGrowth(values: Pick<WealthGrowthBreakdown,
  'openingWealth' | 'newlyOnboardedWealth' | 'contributions' | 'receipts' | 'currentWealth'>) {
  const { openingWealth, newlyOnboardedWealth, contributions, receipts, currentWealth } = values;
  const netAdditionalFunding = contributions == null || receipts == null ? null : contributions - receipts;
  const wealthGrowth = currentWealth == null || openingWealth == null || newlyOnboardedWealth == null
    ? null : currentWealth - openingWealth - newlyOnboardedWealth;
  const periodProfitLoss = wealthGrowth == null || netAdditionalFunding == null ? null : wealthGrowth - netAdditionalFunding;
  const distribute = netAdditionalFunding != null && periodProfitLoss != null &&
    netAdditionalFunding >= 0 && periodProfitLoss >= 0 && netAdditionalFunding + periodProfitLoss > 0;
  return {
    netAdditionalFunding,
    periodProfitLoss,
    wealthGrowth,
    wealthGrowthPercentage: wealthGrowth != null && openingWealth != null && openingWealth > 0
      ? wealthGrowth / openingWealth * 100 : null,
    fundingPercentage: distribute ? netAdditionalFunding / (netAdditionalFunding + periodProfitLoss) * 100 : null,
    gainPercentage: distribute ? periodProfitLoss / (netAdditionalFunding + periodProfitLoss) * 100 : null,
  };
}

export const ACTIVITY_EVENT_TYPES = new Set<InvestmentEventType>([
  'CONTRIBUTION' as InvestmentEventType,
  'OPENING_BALANCE' as InvestmentEventType,
  'WITHDRAWAL_PRINCIPAL' as InvestmentEventType,
  'BENEFIT_RECEIPT' as InvestmentEventType,
  'PREMIUM' as InvestmentEventType,
  'INCOME_CREDIT' as InvestmentEventType,
  'OPENING_INCOME_CREDIT' as InvestmentEventType,
]);