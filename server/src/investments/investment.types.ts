import { InvestmentEventType } from '@prisma/client';
import type { CreateInvestmentDto } from './dto/create-investment.dto';
import type { InvestmentActiveContributionPlanResponseDto } from './dto/investment-detail-response.dto';
import type { ListQuery } from '../common/listing/listing.types';
import type { InvestmentBenefitRecord } from '../investment-benefits/investment-benefit.types';

export type AccountingTreatment = 'INVESTMENT' | 'INSURANCE_SAVINGS' | 'PROTECTION_EXPENSE';
export type InvestmentListSortField =
  | 'name'
  | 'currentValue'
  | 'totalInvested'
  | 'maturityDate'
  | 'startDate'
  | 'createdAt'
  | 'lastValuationAt'
  | 'assetType'
  | 'assetCategory';

export interface InvestmentListQuery extends ListQuery {
  search?: string;
  status?: string;
  assetType?: string;
  accountingTreatment?: AccountingTreatment;
  ids?: number[];
  sortBy?: InvestmentListSortField;
  sortDirection?: 'asc' | 'desc';
}

export type InvestmentRecord = {
  id: number;
  userId: number;
  accountId: number | null;
  assetTaxonomyId: number | null;
  assetTypeMetaId: number;
  assetCategoryMetaId: number;
  name: string;
  assetType: string;
  assetCategory: string;
  // Resolved treatment (category default, or type default, falling back to INVESTMENT) - see resolveAccountingTreatment.
  accountingTreatment: AccountingTreatment;
  accountingTreatmentOverride: AccountingTreatment | null;
  institutionName: string | null;
  referenceNumber: string | null;
  status: string;
  currency: string;
  startDate: Date | null;
  maturityDate: Date | null;
  totalInvested: number;
  currentValue: number;
  currentValueSource: string | null;
  lastValuationAt: Date | null;
  closedAt?: Date | null;
  closingBenefitId?: number | null;
  insuranceCover: number | null;
  contributionMode: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Single source of truth for how a product participates financially: per-row override wins, else category default, else type default, else INVESTMENT. */
export const resolveAccountingTreatment = (input: {
  accountingTreatmentOverride?: AccountingTreatment | null;
  assetCategoryAccountingTreatment?: AccountingTreatment | null;
  assetTypeAccountingTreatment?: AccountingTreatment | null;
}): AccountingTreatment =>
  input.accountingTreatmentOverride ??
  input.assetCategoryAccountingTreatment ??
  input.assetTypeAccountingTreatment ??
  'INVESTMENT';

export type ActivePlanLike = {
  id: string | number;
  investmentId: string | number;
  amount: number;
  cadenceUnit: string;
  cadenceInterval: number;
  historicalImportMode?: string | null;
  anchorDate?: string | Date | null;
  nextDueDate?: string | Date | null;
  endDate?: string | Date | null;
  status?: string | null;
};

export type InvestmentLike = InvestmentRecord;

export type SnapshotLike = {
  id: string | number;
  investmentId?: string | number | null;
  snapshotDate?: string | Date | null;
  marketValue?: number | null;
  units?: number | null;
  price?: number | null;
  source?: string | null;
};

export type EventLike = {
  id?: string | number;
  eventSource?: string | null;
  meta?: Record<string, unknown> | null;
  linkedBenefitId?: number | null;
  investmentId?: string | number | null;
  recurringPlanId?: string | number | null;
  status?: string | null;
  eventType?: InvestmentEventType | null;
  eventDate?: string | Date | null;
  dueDate?: string | Date | null;
  amount?: number | null;
};

export type InvestmentContributionScheduleProgress = {
  month: string;
  scheduled: number;
  paid: number | null;
  balance: number | null;
  overpaid: number | null;
  quality: 'complete' | 'incomplete';
  arrears: number | null;
  overdue: number | null;
  upcoming: number | null;
  cashNeeded: number | null;
  nextMonth: string;
  nextMonthCashNeeded: number | null;
  pendingPayments: Array<{
    investmentId: string | number;
    planId: string | number;
    dueDate: string;
    amount: number;
  }>;
  nextMonthPayments: InvestmentContributionScheduleProgress['pendingPayments'];
  nextMonthScheduledPayments?: InvestmentContributionScheduleProgress['pendingPayments'] | null;
  currentPayments: Array<{
    investmentId: string | number;
    planId: string | number;
    dueDate: string;
    amount: number;
    paidAmount: number | null;
    remainingAmount: number | null;
  }>;
};

export type SummaryInvestment = InvestmentLike & {
  totalContributed?: number;
  totalReceived?: number;
  premiumsPaid?: number;
  benefits?: InvestmentBenefitRecord[];
  activeContributionPlan?: InvestmentActiveContributionPlanResponseDto | null;
  categoryKey?: string;
  gainLossAmount?: number | null;
  gainLossPercentage?: number | null;
};

export type ResolvedAnalyticsRecord = {
  id: string | number;
  investment: SummaryInvestment;
  category: string;
  accountingTreatment: AccountingTreatment;
  investedAmount: number;
  currentValue: number;
  returnAmount: number | null;
  timelineStartDate: Date;
  snapshots: SnapshotLike[];
  events?: EventLike[];
};

export type TimeSeriesPoint = {
  label: string;
  invested: number;
  return: number;
  investedBreakdown: Record<string, number>;
  returnBreakdown: Record<string, number>;
};

export type InvestmentCrudRuleInput = Partial<
  Omit<CreateInvestmentDto, 'startDate' | 'maturityDate' | 'lastValuationAt'>
> & {
  startDate?: string | Date | null;
  maturityDate?: string | Date | null;
  lastValuationAt?: string | Date | null;
};
