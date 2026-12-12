import type { InvestmentEventType } from '@prisma/client';
import type { EventLike, SnapshotLike, SummaryInvestment } from '../investment.types';

export type AnalyticsQuery = {
  range: 'ALL';
  granularity: 'YEAR' | 'MONTH';
  calendar: 'FISCAL';
  fiscalYearStartMonth: number;
  from?: Date;
  to?: Date;
};

export type AnalyticsPeriod = { key: string; label: string; startDate: Date; endDate: Date };
export type AnalyticsActivity = { openingCapital: number; openingIncomeCredit: number; newContribution: number; newWithdrawal: number; newBenefitReceipt: number; newPremium: number; newIncomeCredit: number; netCashFlow: number };
export type AnalyticsState = { cumulativeInvested: number; cumulativeWithdrawn: number; cumulativeReceived: number; portfolioValue: number; returnAmount: number };
export type AnalyticsPoint = { period: AnalyticsPeriod; activity: AnalyticsActivity; state: AnalyticsState; breakdown: { invested: Record<string, number>; returns: Record<string, number> }; valueSources: { snapshot: number; derived: number; invested: number }; dataQuality: { cashFlow: 'partial' | 'unknown'; portfolioValue: 'observed' | 'derived' | 'carried_forward' | 'unknown' } };
export type AnalyticsFacts = { investments: SummaryInvestment[]; events: EventLike[]; snapshots: SnapshotLike[] };

export const ACTIVITY_EVENT_TYPES = new Set<InvestmentEventType>([
  'CONTRIBUTION' as InvestmentEventType,
  'OPENING_BALANCE' as InvestmentEventType,
  'WITHDRAWAL_PRINCIPAL' as InvestmentEventType,
  'BENEFIT_RECEIPT' as InvestmentEventType,
  'PREMIUM' as InvestmentEventType,
  'INCOME_CREDIT' as InvestmentEventType,
  'OPENING_INCOME_CREDIT' as InvestmentEventType,
]);