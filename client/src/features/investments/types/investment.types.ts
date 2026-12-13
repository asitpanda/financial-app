import type { InvestmentEventType } from '../../../types/investmentEventTypes';
import type { ListParams, Page, PaginationMeta } from '../../../api/listing.types';

export type InvestmentStatus = "active" | "matured" | "closed";
export type InvestmentContributionMode = "ONE_TIME" | "RECURRING";
export type AccountingTreatment = "INVESTMENT" | "INSURANCE_SAVINGS" | "PROTECTION_EXPENSE";

export type InvestmentFrequency =
	| "weekly"
	| "monthly"
	| "quarterly"
	| "halfyearly"
	| "yearly";

export interface FrequencyCadenceOption {
	frequency: InvestmentFrequency;
	label: string;
	cadenceUnit: string;
	cadenceInterval: number;
}

export interface InvestmentAssetCategoryConfig {
	code: string;
	label: string;
	accountingTreatment?: AccountingTreatment | null;
}

export interface InvestmentAssetTypeConfig {
	code: string;
	label: string;
	accountingTreatment?: AccountingTreatment | null;
	categories: InvestmentAssetCategoryConfig[];
}

export interface InvestmentMetadataResponse {
	asset_configs: InvestmentAssetTypeConfig[];
}

export interface InvestmentContributionPlan {
	id: string | number;
	status?: string;
	cadenceUnit: string;
	cadenceInterval: number;
	amount: number;
	historicalImportMode?: string;
	openingPrincipalAmount?: number;
	openingIncomeAmount?: number;
	anchorDate?: string | null;
	endDate?: string | null;
	nextDueDate?: string | null;
	isActive?: boolean;
}

export interface InvestmentValuationSnapshot {
	id: string | number;
	userId?: string | number;
	investmentId: string | number;
	snapshotDate: string;
	marketValue: number;
	units?: number | null;
	price?: number | null;
	source?: string | null;
	createdAt?: string;
}

export interface InvestmentPerformanceHistoryPoint {
	date: string;
	currentValue: number;
	investedValue: number;
	gainLossValue: number;
	gainLossPercentage: number;
	source?: string | null;
	eventType?: InvestmentEventType | null;
}

export interface InvestmentEvent {
	id: string | number;
	investmentId: string | number;
	recurringPlanId?: string | number | null;
	linkedTransactionId?: string | number | null;
	eventType: InvestmentEventType;
	dueDate?: string | null;
	status?: string;
	eventSource?: string;
	sequenceNumber?: number | null;
	eventDate: string;
	amount?: number | null;
	units?: number | null;
	pricePerUnit?: number | null;
	netAmount?: number | null;
	notes?: string | null;
	meta?: Record<string, unknown> | null;
	createdAt?: string;
	updatedAt?: string;
}

export type InvestmentBenefitType =
  | 'MATURITY'
  | 'SURRENDER'
  | 'COUPON'
  | 'INTEREST'
  | 'PRINCIPAL_REDEMPTION'
  | 'ANNUITY'
  | 'MONEY_BACK'
  | 'SURVIVAL'
  | 'BONUS'
  | 'RETURN_OF_PREMIUM'
  | 'DEATH_BENEFIT'
  | 'OTHER';

export type InvestmentBenefitStatus = 'EXPECTED' | 'RECEIVED' | 'CANCELLED';

export interface InvestmentBenefit {
  id: string | number;
  investmentId: string | number;
  benefitType: InvestmentBenefitType;
  amount: number;
  benefitDate: string;
  status: InvestmentBenefitStatus;
	destinationAccountId?: number | null;
  notes?: string | null;
  realizedEvents?: InvestmentEvent[];
}

export type InvestmentTreatmentFilter = 'all' | AccountingTreatment;

export interface InvestmentBase {
	id: string | number;
	accountId?: number | null;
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
	gainLossAmount?: number | null;
	gainLossPercentage?: number | null;
	startDate?: string | null;
	status: InvestmentStatus;
	closedAt?: string | null;
	closingBenefitId?: number | null;
	accountingTreatment?: AccountingTreatment | null;
	accountingTreatmentOverride?: AccountingTreatment | null;
	maturityDate?: string | null;
	currency?: string;
	contributionMode?: InvestmentContributionMode;
	currentValueSource?: string | null;
	lastValuationAt?: string | null;
	insuranceCover?: number;
	premiumsPaid?: number;
	referenceNumber?: string | null;
	notes?: string | null;
	benefits?: InvestmentBenefit[];
	createdAt?: string;
	updatedAt?: string;
}

export type InvestmentSummaryPagination = PaginationMeta;

export type InvestmentSummaryPage = Page<Investment>;

export interface InvestmentListParams extends ListParams {
	page: number;
	limit: number;
	assetType?: string;
	accountingTreatment?: AccountingTreatment;
}

export interface InvestmentSummary extends InvestmentBase {
	activeContributionPlan?: InvestmentContributionPlan | null;
	valuationSnapshots?: InvestmentValuationSnapshot[];
}

export interface InvestmentLatestSnapshot {
	id: string | number;
	snapshotDate: string;
	marketValue: number;
	units?: number | null;
	price?: number | null;
	source?: string | null;
}

export interface InvestmentDetailShell extends InvestmentSummary {
	eventCount?: number;
	snapshotCount?: number;
	latestSnapshot?: InvestmentLatestSnapshot | null;
	realizedAmount?: number;
	realizedProfitLoss?: number | null;
	realizedProfitLossPercentage?: number | null;
}

export interface InvestmentPerformancePayload {
	investmentId: string | number;
	performanceHistorySource: string | null;
	performanceHistory: InvestmentPerformanceHistoryPoint[];
}

export interface InvestmentDashboardSummaryPayload {
	totalInvestments: number;
	totalInvested: number;
	totalCurrentValue: number;
	totalReturn: number;
	returnPercentage: number;
	upcomingMaturity: number;
	insuranceCover: number;
	insuranceSavingsContribution: number;
	protectionExpenseTotal: number;
	valueSourceSummary: {
		snapshotBackedValue: number;
		estimatedValue: number;
		investedOnlyValue: number;
		snapshotBackedCount: number;
		estimatedCount: number;
		investedOnlyCount: number;
		staleValuationCount: number;
		staleValuationValue: number;
		snapshotBackedIds: Array<string | number>;
		estimatedIds: Array<string | number>;
		investedOnlyIds: Array<string | number>;
		staleValuationIds: Array<string | number>;
	};
}


export interface InvestmentDashboardSeriesPoint {
	label: string;
	invested: number;
	return: number;
	investedBreakdown: Record<string, number>;
	returnBreakdown: Record<string, number>;
}

export interface InvestmentDashboardPortfolioGrowthPoint {
	label: string;
	investedToDate: number;
	currentValueToDate: number | null;
	returnToDate: number | null;
	snapshotBackedValue: number;
	estimatedValue: number;
	investedOnlyValue: number;
}

export interface InvestmentDashboardCategoryPerformanceRow {
	key: string;
	assetType?: string;
	label: string;
	holdings: number;
	invested: number;
	currentValue: number;
	returnAmount: number;
	returnPercentage: number;
	sparkline: number[];
	investmentIds: Array<string | number>;
}

export interface InvestmentDashboardUpcomingPayload {
	upcomingContributions: InvestmentSummary[];
	recentInvestments: InvestmentSummary[];
	topCurrentValueItems: InvestmentSummary[];
	upcomingMaturities: InvestmentSummary[];
}

export interface InvestmentDashboardAnalyticsPayload {
	portfolioGrowthData: InvestmentDashboardPortfolioGrowthPoint[];
	timeSeries: {
		yearly: InvestmentDashboardSeriesPoint[];
		monthlyByYear: Record<string, InvestmentDashboardSeriesPoint[]>;
	};
	categoryPerformance: InvestmentDashboardCategoryPerformanceRow[];
	categorySubPerformance: InvestmentDashboardCategoryPerformanceRow[];
}

export interface InvestmentDashboardAnalyticsResponse {
	summary: InvestmentDashboardSummaryPayload;
	upcoming: InvestmentDashboardUpcomingPayload;
	analytics: InvestmentDashboardAnalyticsPayload;
}

export interface InvestmentContributionScheduleProgress {
	month: string;
	scheduled: number;
	paid: number | null;
	balance: number | null;
	overpaid: number | null;
	quality: "complete" | "incomplete";
	arrears: number | null;
	overdue: number | null;
	upcoming: number | null;
	cashNeeded: number | null;
	nextMonth: string;
	nextMonthCashNeeded: number | null;
	pendingPayments?: Array<{
		investmentId: string | number;
		planId: string | number;
		dueDate: string;
		amount: number;
	}>;
	nextMonthPayments?: InvestmentContributionScheduleProgress["pendingPayments"];
	nextMonthScheduledPayments?: InvestmentContributionScheduleProgress["pendingPayments"] | null;
	currentPayments?: Array<{
		investmentId: string | number;
		planId: string | number;
		dueDate: string;
		amount: number;
		paidAmount: number | null;
		remainingAmount: number | null;
	}>;
}

export interface InvestmentDashboardPeriod {
	key: string;
	label: string;
	startDate: string;
	endDate: string;
}

export interface InvestmentCapitalAddition {
	eventId: string | number | null;
	investmentId: string;
	investmentName: string;
	eventDate: string;
	type: "CONTRIBUTION" | "PREMIUM";
	amount: number;
}

export interface InvestmentDashboardPoint {
	period: InvestmentDashboardPeriod;
	capitalAdditions?: InvestmentCapitalAddition[];
	activity: {
		openingCapital?: number;
		openingIncomeCredit?: number;
		newContribution: number;
		newWithdrawal: number;
		newBenefitReceipt?: number;
		newPremium: number;
		newIncomeCredit: number;
		netCashFlow: number;
	};
	state: {
		cumulativeInvested: number;
		cumulativeWithdrawn: number;
		cumulativeReceived?: number;
		portfolioValue: number | null;
		returnAmount: number | null;
	};
	breakdown?: { invested: Record<string, number>; returns: Record<string, number | null> };
	valueSources?: { snapshot: number; derived: number; invested: number };
	dataQuality: {
		cashFlow: string;
		portfolioValue: string;
	};
}

export interface InvestmentWealthGrowthBreakdown {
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
	historyQuality: "partial";
	unavailableReasons: string[];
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

export interface InvestmentDashboardWidgetResponse {
	lifetimePerformance?: Array<{
		currency: string;
		scope: "recorded_history";
		historyQuality: "partial";
		investmentCount: number;
		closedInvestmentCount: number;
		totalContributed: number;
		totalReceived: number;
		currentValue: number | null;
		profitLoss: number | null;
		returnPercentage: number | null;
		unresolvedInvestmentIds: number[];
	}>;
	responseContext: {
		generatedAt: string;
		calculationVersion: string;
		currency: string;
		timezone: string;
		calendar: string;
		fiscalYearStartMonth: number;
		availableFrom: string | null;
		availableTo: string;
	};
	widgets: {
		kpis: {
			totalContributions: { value: number; investments: number; insuranceSavings: number };
			currentPortfolioValue: { value: number; investments: number; insuranceSavings: number; returnAmount: number | null; returnPercentage: number | null };
			upcomingMaturity: { value: number; investments: number; insuranceSavings: number; recordedCount?: number; unrecordedCount?: number };
			insuranceCover: { value: number; protection: number; savingsLinked: number };
			insurancePremiumsPaid: { value: number; savingsLinked: number; protection: number };
		};
		portfolioGrowth: { order: string[]; byKey: Record<string, InvestmentDashboardPoint> };
		wealthGrowthBreakdown?: InvestmentWealthGrowthBreakdown[];
		financialWealthProgression?: FinancialWealthProgression;
		capitalDeployment: { order: string[]; byKey: Record<string, InvestmentDashboardPoint>; monthlyByYear?: Record<string, InvestmentDashboardPoint[]> };
		sourceOfValue: InvestmentDashboardSummaryPayload['valueSourceSummary'];
		assetTypePerformance: { rows: InvestmentDashboardCategoryPerformanceRow[] };
		assets: InvestmentSummary[];
		insurancePosition: { cover: number; premiumsPaid: number };
		contributionSchedule: InvestmentContributionScheduleProgress;
		allocationMix: { rows: InvestmentDashboardCategoryPerformanceRow[] };
		upcomingMaturities: InvestmentSummary[];
		upcomingContributions: InvestmentSummary[];
		topHoldings: InvestmentSummary[];
		recentlyAdded: InvestmentSummary[];
	};
}

export interface InvestmentDrawerData extends InvestmentDetailShell {
	investmentEvents: InvestmentEvent[];
	performanceHistory: InvestmentPerformanceHistoryPoint[];
	performanceHistorySource?: string | null;
	valuationSnapshots: InvestmentValuationSnapshot[];
}

export type Investment = InvestmentSummary;

export interface InvestmentRecurringPlanPayload {
	amount: number;
	cadenceUnit: string;
	cadenceInterval: number;
	anchorDate: string;
	endDate?: string;
	historicalImportMode: 'TRACK_FROM_TODAY' | 'OPENING_BALANCE';
	autoCreateEvent?: boolean;
	openingPrincipalAmount?: number;
	openingIncomeAmount?: number;
	reviewedHistoricalItems?: Array<{
		dueDate: string;
		eventDate?: string;
		amount: number;
		selected: boolean;
		status?: string;
		eventType?: InvestmentEventType;
		notes?: string;
	}>;
}

export interface CreateInvestmentDto {
	accountId?: number | null;
	assetTaxonomyId?: string | number | null;
	name: string;
	assetType?: string;
	assetCategory?: string;
	institutionName?: string | null;
	totalInvested: number;
	currentValue?: number;
	startDate?: string | null;
	status: InvestmentStatus;
	maturityDate?: string | null;
	currency?: string;
	contributionMode: InvestmentContributionMode;
	currentValueSource?: string | null;
	lastValuationAt?: string | null;
	insuranceCover?: number;
	referenceNumber?: string | null;
	notes?: string | null;
	expectedBenefits?: Array<Pick<InvestmentBenefit, 'benefitType' | 'amount' | 'benefitDate'> & { notes?: string; destinationAccountId?: number | null }>;
	recurringPlan?: InvestmentRecurringPlanPayload;
	recurringPlanId?: number;
	recurringPlanUpdate?: Partial<Omit<InvestmentRecurringPlanPayload, 'reviewedHistoricalItems'>> & { status?: string; nextDueDate?: string | null };
}

export interface UpdateInvestmentDto extends Partial<CreateInvestmentDto> {}
