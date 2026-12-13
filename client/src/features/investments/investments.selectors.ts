import dayjs from 'dayjs';
import { INSURANCE_CATEGORY_COLORS } from '../../colors';
import {
  formatInvestmentDate,
  getInvestmentCategoryOptions,
  normalizeInvestmentForUi,
} from '../../utils/investmentHelpers';
import type { AccountingTreatment, Investment, InvestmentCapitalAddition } from './types/investment.types';
import type { InvestmentAssetTaxonomyNode } from './types/investmentAssetTaxonomy.types';

export type {
  InvestmentDashboardPortfolioGrowthPoint as InvestmentPortfolioGrowthPoint,
} from './types/investment.types';

type InvestmentId = Investment['id'];

export interface InvestmentDashboardKpis {
  totalInvestments: number;
  // Total long-term capital committed: INVESTMENT + INSURANCE_SAVINGS contributions
  totalContributions: number;
  // INVESTMENT-only: amount invested in INVESTMENT-treated products
  totalInvested: number;
  // INVESTMENT-only: current market value of INVESTMENT-treated products
  totalCurrentValue: number;
  totalReturn: number;
  returnPercentage: number;
  // INSURANCE_SAVINGS current value (when available)
  totalCurrentValueFromInsuranceSavings: number;
  // Upcoming maturity within 90 days: INVESTMENT only
  upcomingMaturity: number;
  // Upcoming maturity/benefits within 90 days: INSURANCE_SAVINGS only
  upcomingMaturityFromInsuranceSavings: number;
  upcomingMaturityRecordedCount?: number;
  upcomingMaturityUnrecordedCount?: number;
  // Total insurance cover: both INSURANCE_SAVINGS and PROTECTION_EXPENSE
  insuranceCover: number;
  // Insurance cover from PROTECTION_EXPENSE products
  insuranceCoverProtection: number;
  // Insurance cover from INSURANCE_SAVINGS products
  insuranceCoverSavings: number;
  // Cumulative premium/contribution paid toward INSURANCE_SAVINGS products
  insuranceSavingsContribution: number;
  // Cumulative premium paid toward PROTECTION_EXPENSE products
  protectionExpenseTotal: number;
}

export interface InvestmentAllocationSegment {
  key: string;
  label: string;
  value: number;
  investmentIds: InvestmentId[];
  // parent assetType code; present only on category-level rows
  assetType?: string;
  // parent assetCategory code; present only on holding-level rows
  assetCategory?: string;
}

export interface InvestmentSeriesPoint {
  label: string;
  invested: number;
  return: number;
  investedBreakdown: Record<string, number>;
  returnBreakdown: Record<string, number>;
}

export interface InvestmentCapitalDeploymentPoint {
  label: string;
  invested: number;
  capitalAdditions?: InvestmentCapitalAddition[];
}

export interface InvestmentValueSourceSummary {
  snapshotBackedValue: number;
  estimatedValue: number;
  investedOnlyValue: number;
  snapshotBackedCount: number;
  estimatedCount: number;
  investedOnlyCount: number;
  // INSURANCE_SAVINGS products with known current value (e.g., surrender value, policy value)
  insuranceSavingsWithValueCount: number;
  insuranceSavingsWithValueValue: number;
  // INSURANCE_SAVINGS products without known current value (e.g., immature policies)
  // These are NOT flagged as stale - they lack value by design, not due to missing updates
  insuranceSavingsWithoutValueCount: number;
  staleValuationCount: number;
  staleValuationValue: number;
  snapshotBackedIds: InvestmentId[];
  estimatedIds: InvestmentId[];
  investedOnlyIds: InvestmentId[];
  insuranceSavingsWithValueIds: InvestmentId[];
  insuranceSavingsWithoutValueIds: InvestmentId[];
  staleValuationIds: InvestmentId[];
}

export interface InvestmentCategoryPerformanceRow {
  key: string;
  label: string;
  holdings: number;
  invested: number;
  currentValue: number;
  returnAmount: number;
  returnPercentage: number;
  sparkline: number[];
  investmentIds: InvestmentId[];
  // parent assetType code; present only on category-level rows
  assetType?: string;
  // parent assetCategory code; present only on holding-level rows
  assetCategory?: string;
}

export interface InvestmentMaturityBucket {
  label: string;
  amount: number;
  count: number;
  investmentIds: InvestmentId[];
}

export interface InvestmentContributionViewItem extends Investment {
  dueDaysUntil: number;
  dueLabel: string;
  dueTone: 'error' | 'warning' | 'default';
  treatmentLabel: string;
  treatmentBadgeTone: 'primary' | 'secondary' | 'warning' | 'default';
}

export interface InvestmentUpcomingBenefitItem {
  id: string;
  investmentId: InvestmentId;
  productName: string;
  institutionName: string;
  assetType: string;
  assetCategory?: string;
  accountingTreatment: AccountingTreatment;
  benefitType: string;
  benefitLabel: string;
  amount: number | null;
  dueDate: string;
  daysUntil: number;
  status: string;
}

export interface InsuranceCategoryCoverageSegment {
  key: string;
  label: string;
  categoryKey: string;
  coverAmount: number;
  percentage: number;
  color: string;
  treatment: AccountingTreatment;
  policyCount: number;
}

export interface InsurancePositionSummary {
  totalCover: number;
  totalCoverProtection: number;
  totalCoverSavings: number;
  savingsPremiumPaid: number;
  protectionPremiumPaid: number;
  totalPremiumsPaid: number;
  annualProtectionPremium: number;
  annualSavingsPremium: number;
  annualTotalPremium: number;
  expectedBenefitsTotal: number;
  activePoliciesCount: number;
  upcomingPremiumsCount: number;
  urgentPremiumsCount: number;
  coverageSegments: InsuranceCategoryCoverageSegment[];
}

export interface InsurancePositionRow {
  key: string;
  label: string;
  categoryKey?: string;
  holdingsCount: number;
  treatment: AccountingTreatment;
  insuranceCover: number;
  totalInvestedOrPremium: number;
  annualPremium: number;
  currentValue?: number;
  expectedBenefits: number;
  nextBenefitLabel?: string;
  nextBenefitAmount?: number;
  nextBenefitDate?: string;
  nextDueDate?: string | null;
  nextDueAmount?: number;
  daysUntilDue?: number;
  dueUrgency?: 'urgent' | 'upcoming' | 'normal' | 'none';
  investmentIds: InvestmentId[];
  status?: string;
  institutionName?: string;
  policyNumber?: string | null;
}

export interface InvestmentFilterInput {
  search: string;
  statusFilter: string;
  categoryFilter: string;
  treatmentFilter?: string;
}

interface ResolvedInvestmentRecord {
  investment: Investment;
  id: InvestmentId;
  category: string;
  investedAmount: number;
  currentValue: number;
  returnAmount: number;
  timelineStartDate: dayjs.Dayjs;
  currentValueSource: 'snapshot' | 'estimated' | 'invested';
  isStaleValuation: boolean;
}

const FISCAL_YEAR_START_MONTH = 3;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const STALE_VALUATION_DAYS = 90;

const getInvestmentInvestedAmount = (investment: Investment) =>
  Number(investment.totalInvested || 0);

const getAccountingTreatment = (investment: Investment): AccountingTreatment =>
  investment.accountingTreatment || 'INVESTMENT';

const isPortfolioInvestment = (investment: Investment) =>
  getAccountingTreatment(investment) === 'INVESTMENT';

const isClosedInvestment = (investment: Investment) =>
  String(investment.status || '').trim().toLowerCase() === 'closed';

const getInvestmentCurrentValueAtDate = (
  investment: Investment,
  pointDate = dayjs(),
) => resolveInvestmentValueAtDate(investment, pointDate).value;

const getInvestmentTimelineStartDate = (investment: Investment) => {
  const today = dayjs().startOf('month');
  const snapshotDates = Array.isArray(investment.valuationSnapshots)
    ? investment.valuationSnapshots.map((snapshot) => snapshot.snapshotDate)
    : [];
  const rawCandidates = [
    investment.startDate,
    investment.createdAt,
    investment.lastValuationAt,
    investment.activeContributionPlan?.anchorDate,
    ...snapshotDates,
  ];
  const validCandidates = rawCandidates
    .map((value) => dayjs(value).startOf('month'))
    .filter((value) => value.isValid());

  if (validCandidates.length === 0) {
    return today;
  }

  const nonFutureCandidates = validCandidates.filter(
    (value) => !value.isAfter(today, 'month'),
  );

  if (nonFutureCandidates.length === 0) {
    return today;
  }

  return nonFutureCandidates.reduce((earliest, value) =>
    value.isBefore(earliest) ? value : earliest,
  );
};

const getCategoryLabelLookup = (
  taxonomyNodes: InvestmentAssetTaxonomyNode[],
  investments: Investment[],
) => {
  const lookup = getInvestmentCategoryOptions(taxonomyNodes as never[])
    .filter((option) => option.value !== 'all')
    .reduce<Record<string, string>>((acc, option) => {
      acc[option.value] = option.label;
      return acc;
    }, {});

  investments.forEach((investment) => {
    const categoryKey = investment.category || 'other';
    if (!lookup[categoryKey]) {
      lookup[categoryKey] =
        categoryKey === 'other'
          ? 'Other'
          : categoryKey
              .split(/[_\s]+/)
              .filter(Boolean)
              .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
              .join(' ');
    }
  });

  return lookup;
};

const getResolvedInvestmentRecord = (
  investment: Investment,
): ResolvedInvestmentRecord => {
  const investedAmount = getInvestmentInvestedAmount(investment);
  const currentValueResolution = resolveCurrentInvestmentValueSource(investment);
  const timelineStartDate = getInvestmentTimelineStartDate(investment);

  return {
    investment,
    id: investment.id,
    category: investment.category || 'other',
    investedAmount,
    currentValue: currentValueResolution.value,
    returnAmount: currentValueResolution.value - investedAmount,
    timelineStartDate,
    currentValueSource: currentValueResolution.source,
    isStaleValuation: currentValueResolution.isStale,
  };
};

const getResolvedInvestmentRecords = (investments: Investment[]) =>
  investments.filter((investment) => !isClosedInvestment(investment)).map(getResolvedInvestmentRecord);

export const getInvestmentDashboardKpis = (
  investments: Investment[],
): InvestmentDashboardKpis => {
  const records = getResolvedInvestmentRecords(investments);
  const investmentRecords = records.filter((item) => isPortfolioInvestment(item.investment));
  const insuranceSavingsRecords = records.filter(
    (item) => getAccountingTreatment(item.investment) === 'INSURANCE_SAVINGS',
  );
  const protectionExpenseRecords = records.filter(
    (item) => getAccountingTreatment(item.investment) === 'PROTECTION_EXPENSE',
  );

  const totalInvested = investmentRecords.reduce((sum, item) => sum + item.investedAmount, 0);
  const totalCurrentValue = investmentRecords.reduce((sum, item) => sum + item.currentValue, 0);
  const insuranceSavingsContribution = investments
    .filter(
      (investment) =>
        investment.status === 'active' &&
        getAccountingTreatment(investment) === 'INSURANCE_SAVINGS',
    )
    .reduce((sum, investment) => sum + getInvestmentInvestedAmount(investment), 0);
  const protectionExpenseTotal = investments
    .filter(
      (investment) =>
        investment.status === 'active' &&
        getAccountingTreatment(investment) === 'PROTECTION_EXPENSE',
    )
    .reduce((sum, investment) => sum + getInvestmentInvestedAmount(investment), 0);

  const totalReturn = totalCurrentValue - totalInvested;
  const returnPercentage =
    totalInvested > 0 ? (totalReturn / totalInvested) * 100 : 0;

  // KPI 1: Total Contributions (INVESTMENT + INSURANCE_SAVINGS)
  const totalContributions = totalInvested + insuranceSavingsContribution;

  // KPI 2: Current value from INSURANCE_SAVINGS products
  const totalCurrentValueFromInsuranceSavings = insuranceSavingsRecords.reduce(
    (sum, item) => sum + item.currentValue,
    0,
  );

  const maturityItems = [
    ...getUpcomingMaturitiesAndBenefits(investments, '30d'),
    ...getUpcomingMaturitiesAndBenefits(investments, '90d'),
  ].filter((item) => item.benefitType === 'MATURITY' && item.daysUntil >= 0);
  const upcomingMaturity = maturityItems
    .filter((item) => item.accountingTreatment === 'INVESTMENT')
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const upcomingMaturityFromInsuranceSavings = maturityItems
    .filter((item) => item.accountingTreatment === 'INSURANCE_SAVINGS')
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);

  // KPI 4: Insurance cover breakdown
  const insuranceCoverProtection = protectionExpenseRecords.reduce(
    (sum, item) => sum + Number(item.investment.insuranceCover || 0),
    0,
  );

  const insuranceCoverSavings = insuranceSavingsRecords.reduce(
    (sum, item) => sum + Number(item.investment.insuranceCover || 0),
    0,
  );

  const insuranceCover = insuranceCoverProtection + insuranceCoverSavings;

  return {
    totalInvestments: records.length,
    totalContributions,
    totalInvested,
    totalCurrentValue,
    totalReturn,
    returnPercentage,
    totalCurrentValueFromInsuranceSavings,
    upcomingMaturity,
    upcomingMaturityFromInsuranceSavings,
    upcomingMaturityRecordedCount: maturityItems.filter((item) => item.amount !== null).length,
    upcomingMaturityUnrecordedCount: maturityItems.filter((item) => item.amount === null).length,
    insuranceCover,
    insuranceCoverProtection,
    insuranceCoverSavings,
    insuranceSavingsContribution,
    protectionExpenseTotal,
  };
};

// Contribution allocation (INVESTMENT + INSURANCE_SAVINGS)
export const getInvestmentContributionAllocation = (
  investments: Investment[],
  taxonomyNodes: InvestmentAssetTaxonomyNode[],
): InvestmentAllocationSegment[] => {
  const records = getResolvedInvestmentRecords(investments).filter(
    (item) => getAccountingTreatment(item.investment) !== 'PROTECTION_EXPENSE',
  );
  const categoryLabelLookup = getCategoryLabelLookup(taxonomyNodes, investments);
  const totals = records.reduce<
    Record<string, { value: number; investmentIds: InvestmentId[] }>
  >((acc, item) => {
    const category = item.category;
    if (!acc[category]) {
      acc[category] = { value: 0, investmentIds: [] };
    }

    acc[category].value += item.investedAmount;
    acc[category].investmentIds.push(item.id);
    return acc;
  }, {});

  return Object.entries(totals)
    .map(([key, summary]) => ({
      key,
      label: categoryLabelLookup[key] || 'Other',
      value: summary.value,
      investmentIds: summary.investmentIds,
    }))
    .filter((item) => item.value > 0)
    .sort((left, right) => right.value - left.value);
};

// Current Value allocation (INVESTMENT + INSURANCE_SAVINGS with meaningful currentValue > 0)
export const getFilteredInvestments = (
  investments: Investment[],
  { search, statusFilter, categoryFilter, treatmentFilter }: InvestmentFilterInput,
) => {
  const query = search.trim().toLowerCase();

  return investments.filter((investment) => {
    const matchesSearch =
      !query ||
      [investment.name, investment.type, investment.institution, investment.referenceNumber]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));

    const matchesStatus = statusFilter === 'all' || investment.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || investment.category === categoryFilter;
    const investmentTreatment = getAccountingTreatment(investment);
    const matchesTreatment =
      !treatmentFilter || treatmentFilter === 'all' || investmentTreatment === treatmentFilter;

    return matchesSearch && matchesStatus && matchesCategory && matchesTreatment;
  });
};

export const getNormalizedInvestments = (
  investments: Investment[],
  taxonomyNodes: InvestmentAssetTaxonomyNode[],
) => investments.map((item) => normalizeInvestmentForUi(item, taxonomyNodes as never[]));

export const getInvestmentContributionViewItems = (
  investments: Investment[],
  formatDate: (value: string) => string = formatInvestmentDate,
): InvestmentContributionViewItem[] => {
  const todayStart = dayjs().startOf('day').valueOf();

  return [...investments]
    .filter(
      (item) =>
        item.status === 'active' &&
        item.activeContributionPlan?.nextDueDate &&
        String(item.activeContributionPlan?.status || '').toLowerCase() === 'active',
    )
    .map((item) => ({
      item,
      dueDate: item.activeContributionPlan!.nextDueDate!,
    }))
    .sort((left, right) => {
      return (
        dayjs(left.dueDate).valueOf() - dayjs(right.dueDate).valueOf()
      );
    })
    .map(({ item, dueDate }) => {
      const dueDaysUntil = dueDate
        ? Math.floor((new Date(dueDate).getTime() - todayStart) / 86400000)
        : 0;
      const dueTone: InvestmentContributionViewItem['dueTone'] =
        dueDaysUntil < 0 ? 'error' : dueDaysUntil <= 7 ? 'warning' : 'default';

      const treatment = getAccountingTreatment(item);
      const treatmentLabel =
        treatment === 'PROTECTION_EXPENSE'
          ? 'Protection Premium'
          : treatment === 'INSURANCE_SAVINGS'
            ? 'Savings Premium'
            : 'Contribution';
      const treatmentBadgeTone: InvestmentContributionViewItem['treatmentBadgeTone'] =
        treatment === 'PROTECTION_EXPENSE'
          ? 'warning'
          : treatment === 'INSURANCE_SAVINGS'
            ? 'primary'
            : 'default';

      return {
        ...item,
        dueDaysUntil,
        dueTone,
        treatmentLabel,
        treatmentBadgeTone,
        dueLabel:
          dueTone === 'error'
            ? 'Overdue'
            : dueTone === 'warning'
              ? `In ${dueDaysUntil}d`
              : dueDate
                ? formatDate(dueDate)
                : 'Not set',
      };
    });
};

export const getInvestmentSelectedById = (
  investments: Investment[],
  selectedInvestmentId: string | number | null,
) => investments.find((item) => item.id === selectedInvestmentId) || null;

export const getInvestmentTimeSeriesData = (
  investments: Investment[],
  selectedYearForDrill: string | null,
) => {
  return selectedYearForDrill
    ? getInvestmentMonthlyTimeSeriesData(investments, selectedYearForDrill)
    : getInvestmentYearlyTimeSeriesData(investments);
};

const resolveInvestmentValueAtDate = (
  investment: Investment,
  pointDate: dayjs.Dayjs,
) => {
  const investedValue = Number(investment.totalInvested || 0);
  const snapshots = Array.isArray(investment.valuationSnapshots)
    ? [...investment.valuationSnapshots]
    : [];

  const latestSnapshot = snapshots
    .filter((snapshot) => {
      const snapshotDate = dayjs(snapshot.snapshotDate);
      return snapshotDate.isValid() && !snapshotDate.isAfter(pointDate);
    })
    .sort(
      (left, right) =>
        dayjs(right.snapshotDate).valueOf() - dayjs(left.snapshotDate).valueOf(),
    )[0];

  if (latestSnapshot) {
    return {
      value: Number(latestSnapshot.marketValue || investedValue),
      source: 'snapshot' as const,
    };
  }

  const lastValuationAt = investment.lastValuationAt
    ? dayjs(investment.lastValuationAt)
    : null;
  const currentValue = Number(investment.currentValue ?? Number.NaN);

  if (
    lastValuationAt?.isValid() &&
    !lastValuationAt.isAfter(pointDate) &&
    Number.isFinite(currentValue)
  ) {
    return {
      value: currentValue,
      source: 'estimated' as const,
    };
  }

  return {
    value: investedValue,
    source: 'invested' as const,
  };
};

const resolveCurrentInvestmentValueSource = (investment: Investment) => {
  const today = dayjs();
  const resolved = resolveInvestmentValueAtDate(investment, today);
  const lastValuationAt = investment.lastValuationAt
    ? dayjs(investment.lastValuationAt)
    : null;
  const isStale =
    !lastValuationAt?.isValid() ||
    today.diff(lastValuationAt.startOf('day'), 'day') > STALE_VALUATION_DAYS;

  return {
    ...resolved,
    isStale,
  };
};

export const getInvestmentValueSourceSummary = (
  investments: Investment[],
): InvestmentValueSourceSummary => {
  return getResolvedInvestmentRecords(investments).reduce<InvestmentValueSourceSummary>(
    (summary, item) => {
      if (item.currentValueSource === 'snapshot') {
        summary.snapshotBackedValue += item.currentValue;
        summary.snapshotBackedCount += 1;
        summary.snapshotBackedIds.push(item.id);
      } else if (item.currentValueSource === 'estimated') {
        summary.estimatedValue += item.currentValue;
        summary.estimatedCount += 1;
        summary.estimatedIds.push(item.id);
      } else {
        summary.investedOnlyValue += item.currentValue;
        summary.investedOnlyCount += 1;
        summary.investedOnlyIds.push(item.id);
      }

      if (item.investment.status === 'active' && item.isStaleValuation) {
        summary.staleValuationCount += 1;
        summary.staleValuationValue += item.currentValue;
        summary.staleValuationIds.push(item.id);
      }

      if (getAccountingTreatment(item.investment) === 'INSURANCE_SAVINGS') {
        if (item.currentValue > 0) {
          summary.insuranceSavingsWithValueCount += 1;
          summary.insuranceSavingsWithValueValue += item.currentValue;
          summary.insuranceSavingsWithValueIds.push(item.id);
        } else {
          summary.insuranceSavingsWithoutValueCount += 1;
          summary.insuranceSavingsWithoutValueIds.push(item.id);
        }
      }

      return summary;
    },
    {
      snapshotBackedValue: 0,
      estimatedValue: 0,
      investedOnlyValue: 0,
      snapshotBackedCount: 0,
      estimatedCount: 0,
      investedOnlyCount: 0,
      staleValuationCount: 0,
      staleValuationValue: 0,
      insuranceSavingsWithValueCount: 0,
      insuranceSavingsWithValueValue: 0,
      insuranceSavingsWithoutValueCount: 0,
      snapshotBackedIds: [],
      estimatedIds: [],
      investedOnlyIds: [],
      insuranceSavingsWithValueIds: [],
      insuranceSavingsWithoutValueIds: [],
      staleValuationIds: [],
    },
  );
};

export const getInvestmentCategoryPerformanceRows = (
  investments: Investment[],
  categoryLabelMap: Record<string, string>,
  months = 6,
): InvestmentCategoryPerformanceRow[] => {
  const records = getResolvedInvestmentRecords(investments).filter((item) =>
    isPortfolioInvestment(item.investment),
  );
  const categoryGroups = records.reduce<Record<string, ResolvedInvestmentRecord[]>>(
    (groups, record) => {
      const key = record.category;
      if (!groups[key]) {
        groups[key] = [];
      }

      groups[key].push(record);
      return groups;
    },
    {},
  );

  const trendMonths = Math.max(months, 1);
  const monthPoints = Array.from({ length: trendMonths }, (_, index) =>
    dayjs()
      .startOf('month')
      .subtract(trendMonths - 1 - index, 'month')
      .endOf('month'),
  );

  return Object.entries(categoryGroups)
    .map(([key, items]) => {
      const invested = items.reduce((sum, item) => sum + item.investedAmount, 0);
      const currentValue = items.reduce((sum, item) => sum + item.currentValue, 0);
      const returnAmount = currentValue - invested;
      const returnPercentage = invested > 0 ? (returnAmount / invested) * 100 : 0;

      return {
        key,
        label: categoryLabelMap[key] || key,
        holdings: items.length,
        invested,
        currentValue,
        returnAmount,
        returnPercentage,
        investmentIds: items.map((item) => item.id),
        sparkline: monthPoints.map((pointDate) =>
          items.reduce((sum, item) => {
            if (item.timelineStartDate.isAfter(pointDate)) {
              return sum;
            }

            return sum + getInvestmentCurrentValueAtDate(item.investment, pointDate);
          }, 0),
        ),
      };
    })
    .sort((left, right) => right.currentValue - left.currentValue);
};

// Derives one performance row per individual investment for the 3rd drill level.
export const getInvestmentHoldingPerformanceRows = (
  investments: Investment[],
  months: number | null = 12,
): InvestmentCategoryPerformanceRow[] => {
  const records = getResolvedInvestmentRecords(investments).filter((item) =>
    getAccountingTreatment(item.investment) !== 'PROTECTION_EXPENSE',
  );
  const currentMonth = dayjs().startOf('month');

  return records.map((record) => {
    const startMonth = months === null
      ? record.timelineStartDate
      : currentMonth.subtract(Math.max(months, 1) - 1, 'month');
    const trendMonths = Math.max(currentMonth.diff(startMonth, 'month') + 1, 1);
    const monthPoints = Array.from({ length: trendMonths }, (_, index) =>
      startMonth.add(index, 'month').endOf('month'),
    );
    const invested = record.investment.totalContributed ?? record.investedAmount;
    const currentValue = record.investment.currentValue ?? record.currentValue;
    const returnAmount = record.investment.gainLossAmount ?? currentValue + (record.investment.totalReceived ?? 0) - invested;
    const returnPercentage = invested > 0 ? (returnAmount / invested) * 100 : 0;
    const assetTypeKey = String(
      record.investment.assetType || record.investment.type || record.investment.category || 'OTHER',
    ).trim().toUpperCase();
    const rawCat = String(record.investment.assetCategory || '').trim().toUpperCase();

    return {
      key: String(record.id),
      label: record.investment.name || String(record.id),
      holdings: 1,
      invested,
      currentValue,
      returnAmount,
      returnPercentage,
      investmentIds: [record.id],
      assetType: assetTypeKey,
      assetCategory: rawCat || undefined,
      sparkline: !(record.investment.valuationSnapshots?.length || ('investmentEvents' in record.investment && Array.isArray(record.investment.investmentEvents) && record.investment.investmentEvents.length))
        ? [] : monthPoints.map((pointDate) =>
        record.timelineStartDate.isAfter(pointDate)
          ? 0
          : getInvestmentCurrentValueAtDate(record.investment, pointDate),
      ),
    };
  });
};

export const getInvestmentMaturityLadderData = (
  investments: Investment[],
  months = 6,
): InvestmentMaturityBucket[] => {
  const records = getResolvedInvestmentRecords(investments).filter((item) =>
    isPortfolioInvestment(item.investment),
  );
  const startMonth = dayjs().startOf('month');
  const buckets = Array.from({ length: months }, (_, index) => {
    const bucketMonth = startMonth.add(index, 'month');
    return {
      label: bucketMonth.format('MMM YYYY'),
      amount: 0,
      count: 0,
      investmentIds: [] as InvestmentId[],
      start: bucketMonth,
      end: bucketMonth.endOf('month'),
    };
  });

  records.forEach((item) => {
    if (item.investment.status !== 'active' || !item.investment.maturityDate) return;

    const maturityDate = dayjs(item.investment.maturityDate);
    if (!maturityDate.isValid()) return;

    const bucket = buckets.find(
      (entry) =>
        !maturityDate.isBefore(entry.start, 'day') &&
        !maturityDate.isAfter(entry.end, 'day'),
    );

    if (!bucket) return;

    bucket.amount += item.currentValue;

    bucket.count += 1;
    bucket.investmentIds.push(item.id);
  });

  return buckets.map(({ label, amount, count, investmentIds }) => ({
    label,
    amount,
    count,
    investmentIds,
  }));
};

export const getInvestmentYearlyTimeSeriesData = (
  investments: Investment[],
): InvestmentSeriesPoint[] => {
  if (investments.length === 0) return [];
  const records = getResolvedInvestmentRecords(investments).filter(
    (item) => getAccountingTreatment(item.investment) !== 'PROTECTION_EXPENSE',
  );

  const yearGroups: Record<string, InvestmentSeriesPoint> = {};

  records.forEach((item) => {
    const startDate = item.timelineStartDate;
    if (!startDate.isValid()) return;

    const month = startDate.month();
    const year = startDate.year();
    const fiscalYear = month >= FISCAL_YEAR_START_MONTH ? year : year - 1;
    const fiscalYearLabel = `FY ${fiscalYear}-${String(fiscalYear + 1).slice(-2)}`;

    if (!yearGroups[fiscalYearLabel]) {
      yearGroups[fiscalYearLabel] = {
        label: fiscalYearLabel,
        invested: 0,
        return: 0,
        investedBreakdown: {},
        returnBreakdown: {},
      };
    }

    const investedAmount = item.investedAmount;
    const returnAmount = item.returnAmount;

    yearGroups[fiscalYearLabel].invested += investedAmount;
    yearGroups[fiscalYearLabel].return += returnAmount;

    const category = item.category;
    yearGroups[fiscalYearLabel].investedBreakdown[category] =
      (yearGroups[fiscalYearLabel].investedBreakdown[category] || 0) + investedAmount;
    yearGroups[fiscalYearLabel].returnBreakdown[category] =
      (yearGroups[fiscalYearLabel].returnBreakdown[category] || 0) + returnAmount;
  });

  return Object.values(yearGroups).sort((left, right) => {
    const leftYear = parseInt(left.label.split(' ')[1].split('-')[0]);
    const rightYear = parseInt(right.label.split(' ')[1].split('-')[0]);
    return leftYear - rightYear;
  });
};

export const getInvestmentMonthlyTimeSeriesData = (
  investments: Investment[],
  selectedYearForDrill: string | null,
): InvestmentSeriesPoint[] => {
  if (!selectedYearForDrill || investments.length === 0) return [];
  const records = getResolvedInvestmentRecords(investments).filter(
    (item) => getAccountingTreatment(item.investment) !== 'PROTECTION_EXPENSE',
  );

  const yearMatch = selectedYearForDrill.match(/FY (\d+)-(\d+)/);
  if (!yearMatch) return [];

  const startYear = parseInt(yearMatch[1]);
  const monthGroups: Record<string, InvestmentSeriesPoint> = {};

  for (let index = 0; index < 12; index++) {
    const actualMonth = (FISCAL_YEAR_START_MONTH + index) % 12;
    const actualYear = startYear + Math.floor((FISCAL_YEAR_START_MONTH + index) / 12);
    const monthKey = `${MONTH_NAMES[actualMonth]} ${actualYear}`;

    monthGroups[monthKey] = {
      label: monthKey,
      invested: 0,
      return: 0,
      investedBreakdown: {},
      returnBreakdown: {},
    };
  }

  records.forEach((item) => {
    const startDate = item.timelineStartDate;
    if (!startDate.isValid()) return;

    const month = startDate.month();
    const year = startDate.year();
    const fiscalYear = month >= FISCAL_YEAR_START_MONTH ? year : year - 1;

    if (fiscalYear !== startYear) return;

    const monthKey = `${MONTH_NAMES[month]} ${year}`;
    if (monthKey in monthGroups) {
      const investedAmount = item.investedAmount;
      const returnAmount = item.returnAmount;

      monthGroups[monthKey].invested += investedAmount;
      monthGroups[monthKey].return += returnAmount;

      const category = item.category;
      monthGroups[monthKey].investedBreakdown[category] =
        (monthGroups[monthKey].investedBreakdown[category] || 0) + investedAmount;
      monthGroups[monthKey].returnBreakdown[category] =
        (monthGroups[monthKey].returnBreakdown[category] || 0) + returnAmount;
    }
  });

  return Object.values(monthGroups).filter(
    (monthGroup) => monthGroup.invested > 0 || monthGroup.return !== 0,
  );
};

const formatBenefitType = (type: string) => {
  switch (String(type || '').toUpperCase()) {
    case 'MONEY_BACK':
      return 'Money Back';
    case 'MATURITY':
      return 'Maturity';
    case 'SURVIVAL':
      return 'Survival Benefit';
    case 'BONUS':
      return 'Bonus Distribution';
    case 'RETURN_OF_PREMIUM':
      return 'Return of Premium';
    case 'COUPON':
      return 'Coupon';
    case 'INTEREST':
      return 'Interest Payout';
    case 'ANNUITY':
      return 'Annuity';
    case 'DEATH_BENEFIT':
      return 'Death Benefit';
    default:
      return type ? type.replace(/_/g, ' ') : 'Benefit';
  }
};

export const getExpectedMaturitiesAndBenefits = (
  investments: Investment[],
): InvestmentUpcomingBenefitItem[] => {
  const today = dayjs().startOf('day');
  const items: InvestmentUpcomingBenefitItem[] = [];

  investments.forEach((investment) => {
    if (investment.status !== 'active' && investment.status !== 'matured') return;
    const treatment = getAccountingTreatment(investment);

    const seenBenefitDates = new Set<string>();
    const seenBenefitIds = new Set<string>();

    // 1. Explicit benefits array attached to product
    if (Array.isArray(investment.benefits)) {
      investment.benefits.forEach((benefit) => {
        if (!benefit.benefitDate) return;
        const benefitDate = dayjs(benefit.benefitDate).startOf('day');
        if (!benefitDate.isValid()) return;
        if (benefit.benefitType === 'MATURITY') seenBenefitDates.add(benefitDate.format('YYYY-MM-DD'));
        if ((benefit.status ?? 'EXPECTED') !== 'EXPECTED') return;
        if (benefit.realizedEvents?.some((event) => (event.status ?? 'CONFIRMED') === 'CONFIRMED')) return;
        const benefitKey = String(benefit.id);
        if (seenBenefitIds.has(benefitKey)) return;
        seenBenefitIds.add(benefitKey);

        const daysUntil = benefitDate.diff(today, 'day');
        const amount = benefit.amount == null ? null : Number(benefit.amount);
        items.push({
            id: `benefit-${benefit.id || benefit.benefitDate}-${investment.id}`,
            investmentId: investment.id,
            productName: investment.name,
            institutionName: investment.institution || investment.institutionName || 'Unknown',
            assetType: String(investment.assetType || investment.type || 'OTHER'),
            assetCategory: investment.assetCategory,
            accountingTreatment: treatment,
            benefitType: benefit.benefitType,
            benefitLabel: formatBenefitType(benefit.benefitType),
            amount: amount !== null && Number.isFinite(amount) && amount >= 0 ? amount : null,
            dueDate: benefit.benefitDate,
            daysUntil,
            status: benefit.status || 'EXPECTED',
        });
      });
    }

    // 2. Investment maturityDate (deduplicated against MATURITY benefit on same date)
    if (investment.maturityDate && treatment !== 'PROTECTION_EXPENSE') {
      const maturityDate = dayjs(investment.maturityDate).startOf('day');
      const maturityDateStr = maturityDate.format('YYYY-MM-DD');

      if (maturityDate.isValid() && !seenBenefitDates.has(maturityDateStr)) {
        const daysUntil = maturityDate.diff(today, 'day');
        if (daysUntil >= 0) {
          items.push({
            id: `maturity-${investment.id}`,
            investmentId: investment.id,
            productName: investment.name,
            institutionName: investment.institution || investment.institutionName || 'Unknown',
            assetType: String(investment.assetType || investment.type || 'OTHER'),
            assetCategory: investment.assetCategory,
            accountingTreatment: treatment,
            benefitType: 'MATURITY',
            benefitLabel: 'Maturity',
            amount: null,
            dueDate: investment.maturityDate,
            daysUntil,
            status: 'EXPECTED',
          });
        }
      }
    }
  });

  return items.sort((a, b) => a.daysUntil - b.daysUntil);
};

export const getUpcomingMaturitiesAndBenefits = (
  investments: Investment[],
  bucket: '30d' | '90d' | '180d' = '30d',
): InvestmentUpcomingBenefitItem[] => getExpectedMaturitiesAndBenefits(investments).filter((item) =>
  bucket === '30d'
    ? item.daysUntil <= 30
    : bucket === '90d'
      ? item.daysUntil >= 31 && item.daysUntil <= 90
      : item.daysUntil >= 91 && item.daysUntil <= 180,
);

export type MaturityOutlookHorizon = '5y' | '10y' | 'all';

export const getExpectedReceiptSummary = (items: InvestmentUpcomingBenefitItem[]) => items.reduce((stats, item) => {
  if (item.amount === null) stats.unrecordedCount += 1;
  else {
    stats.total += item.amount;
    if (item.benefitType === 'MATURITY') stats.maturityAmount += item.amount;
    else stats.benefitAmount += item.amount;
  }
  return stats;
}, { total: 0, maturityAmount: 0, benefitAmount: 0, unrecordedCount: 0 });

export const getAnnualMaturityOutlook = (
  investments: Investment[],
  horizon: MaturityOutlookHorizon = '5y',
) => {
  const currentYear = dayjs().year();
  const futureItems = getExpectedMaturitiesAndBenefits(investments).filter((item) =>
    item.daysUntil >= 0 && item.benefitType !== 'DEATH_BENEFIT' && item.benefitType !== 'SURRENDER',
  );
  const lastYear = horizon === 'all'
    ? Math.max(currentYear, ...futureItems.map((item) => dayjs(item.dueDate).year()))
    : currentYear + (horizon === '5y' ? 5 : 10);
  return Array.from({ length: lastYear - currentYear + 1 }, (_, index) => {
    const year = currentYear + index;
    const items = futureItems.filter((item) => dayjs(item.dueDate).year() === year);
    return { year, items, ...getExpectedReceiptSummary(items) };
  });
};

const getAnnualizedPremium = (investment: Investment): number => {
  const plan = investment.activeContributionPlan;
  if (!plan || String(plan.status || '').toLowerCase() !== 'active') {
    return 0;
  }
  const amount = Number(plan.amount || 0);
  const interval = Math.max(Number(plan.cadenceInterval || 1), 1);
  const unit = String(plan.cadenceUnit || '').toLowerCase();

  if (unit === 'year' || unit === 'annually' || unit === 'yearly') {
    return amount / interval;
  }
  if (unit === 'month' || unit === 'monthly') {
    return (amount / interval) * 12;
  }
  if (unit === 'quarter' || unit === 'quarterly') {
    return (amount / interval) * 4;
  }
  if (unit === 'week' || unit === 'weekly') {
    return (amount / interval) * 52;
  }
  return amount;
};

const getNextBenefitInfo = (investment: Investment) => {
  if (!Array.isArray(investment.benefits) || investment.benefits.length === 0) {
    if (investment.maturityDate) {
      const mat = dayjs(investment.maturityDate);
      if (mat.isValid() && mat.isAfter(dayjs().subtract(1, 'day'))) {
        return {
          nextBenefitLabel: 'Maturity',
          nextBenefitAmount: undefined,
          nextBenefitDate: investment.maturityDate,
        };
      }
    }
    return { nextBenefitLabel: undefined, nextBenefitAmount: undefined, nextBenefitDate: undefined };
  }

  const upcomingBenefits = investment.benefits
    .filter((b) => b.status === 'EXPECTED' && dayjs(b.benefitDate).isValid())
    .sort((a, b) => dayjs(a.benefitDate).valueOf() - dayjs(b.benefitDate).valueOf());

  const next = upcomingBenefits[0];
  if (!next) return { nextBenefitLabel: undefined, nextBenefitAmount: undefined, nextBenefitDate: undefined };

  return {
    nextBenefitLabel: formatBenefitType(next.benefitType),
    nextBenefitAmount: Number(next.amount || 0),
    nextBenefitDate: next.benefitDate,
  };
};

const getDueUrgencyInfo = (dueDate?: string | null) => {
  if (!dueDate) return { daysUntilDue: undefined, dueUrgency: 'none' as const };
  const d = dayjs(dueDate).startOf('day');
  if (!d.isValid()) return { daysUntilDue: undefined, dueUrgency: 'none' as const };

  const days = d.diff(dayjs().startOf('day'), 'day');
  if (days < 0) return { daysUntilDue: days, dueUrgency: 'urgent' as const };
  if (days <= 30) return { daysUntilDue: days, dueUrgency: 'urgent' as const };
  if (days <= 90) return { daysUntilDue: days, dueUrgency: 'upcoming' as const };
  return { daysUntilDue: days, dueUrgency: 'normal' as const };
};

export const getInsurancePositionData = (
  investments: Investment[],
  taxonomyNodes: InvestmentAssetTaxonomyNode[],
) => {
  const insuranceInvestments = investments.filter((investment) => {
    const treatment = getAccountingTreatment(investment);
    const assetType = String(investment.assetType || investment.type || '').toUpperCase();
    return (
      investment.status === 'active' &&
      (treatment === 'INSURANCE_SAVINGS' ||
        treatment === 'PROTECTION_EXPENSE' ||
        assetType === 'INSURANCE')
    );
  });

  const categoryLabelLookup = getCategoryLabelLookup(taxonomyNodes, investments);

  let totalCoverProtection = 0;
  let totalCoverSavings = 0;
  let savingsPremiumPaid = 0;
  let protectionPremiumPaid = 0;
  let annualProtectionPremium = 0;
  let annualSavingsPremium = 0;
  let expectedBenefitsTotal = 0;
  const activePoliciesCount = insuranceInvestments.length;
  let upcomingPremiumsCount = 0;
  let urgentPremiumsCount = 0;

  insuranceInvestments.forEach((item) => {
    const treatment = getAccountingTreatment(item);
    const cover = Number(item.insuranceCover || 0);
    const invested = Number(item.premiumsPaid ?? item.totalInvested ?? 0);
    const annPremium = getAnnualizedPremium(item);

    if (treatment === 'PROTECTION_EXPENSE') {
      totalCoverProtection += cover;
      protectionPremiumPaid += invested;
      annualProtectionPremium += annPremium;
    } else {
      totalCoverSavings += cover;
      savingsPremiumPaid += invested;
      annualSavingsPremium += annPremium;
    }

    if (Array.isArray(item.benefits)) {
      item.benefits.forEach((benefit) => {
        if (benefit.status === 'EXPECTED') {
          expectedBenefitsTotal += Number(benefit.amount || 0);
        }
      });
    }

    if (
      item.activeContributionPlan?.nextDueDate &&
      String(item.activeContributionPlan?.status || '').toLowerCase() === 'active'
    ) {
      upcomingPremiumsCount += 1;
      const { dueUrgency } = getDueUrgencyInfo(item.activeContributionPlan.nextDueDate);
      if (dueUrgency === 'urgent') {
        urgentPremiumsCount += 1;
      }
    }
  });

  const totalCover = totalCoverProtection + totalCoverSavings;

  // Group by category (Level 2)
  const categoryGroups: Record<string, Investment[]> = {};
  insuranceInvestments.forEach((item) => {
    const key = item.category || 'other';
    if (!categoryGroups[key]) {
      categoryGroups[key] = [];
    }
    categoryGroups[key].push(item);
  });

  const categoryRows: InsurancePositionRow[] = Object.entries(categoryGroups).map(
    ([catKey, items]) => {
      const cover = items.reduce((sum, item) => sum + Number(item.insuranceCover || 0), 0);
      const premium = items.reduce((sum, item) => sum + Number(item.premiumsPaid ?? item.totalInvested ?? 0), 0);
      const annPremium = items.reduce((sum, item) => sum + getAnnualizedPremium(item), 0);
      const hasPolicyValues = items.every((item) =>
        getAccountingTreatment(item) === 'INSURANCE_SAVINGS' &&
        ['snapshot', 'valuation_snapshot', 'estimated'].includes(String(item.currentValueSource).toLowerCase()),
      );
      const val = hasPolicyValues ? items.reduce((sum, item) => sum + Number(item.currentValue ?? 0), 0) : undefined;
      const benefits = items.reduce(
        (sum, item) =>
          sum +
          (Array.isArray(item.benefits)
            ? item.benefits
                .filter((b) => b.status === 'EXPECTED')
                .reduce((bSum, b) => bSum + Number(b.amount || 0), 0)
            : 0),
        0,
      );
      const dominantTreatment = items[0]?.accountingTreatment || 'INSURANCE_SAVINGS';

      // Find earliest upcoming due date among group
      const duePlans = items
        .filter((item) => item.activeContributionPlan?.nextDueDate && item.activeContributionPlan.status?.toLowerCase() === 'active')
        .map((item) => ({
          dueDate: item.activeContributionPlan!.nextDueDate,
          dueAmount: Number(item.activeContributionPlan!.amount || 0),
        }))
        .sort((a, b) => dayjs(a.dueDate).valueOf() - dayjs(b.dueDate).valueOf());

      const nextDue = duePlans[0];
      const { daysUntilDue, dueUrgency } = getDueUrgencyInfo(nextDue?.dueDate);

      return {
        key: catKey,
        label: categoryLabelLookup[catKey] || catKey,
        categoryKey: catKey,
        holdingsCount: items.length,
        treatment: dominantTreatment,
        insuranceCover: cover,
        totalInvestedOrPremium: premium,
        annualPremium: annPremium,
        currentValue: val,
        expectedBenefits: benefits,
        nextDueDate: nextDue?.dueDate,
        nextDueAmount: nextDue?.dueAmount,
        daysUntilDue,
        dueUrgency,
        investmentIds: items.map((item) => item.id),
      };
    },
  );

  // Group by individual policy (Level 3)
  const policyRows: InsurancePositionRow[] = insuranceInvestments.map((item) => {
    const benefits = Array.isArray(item.benefits)
      ? item.benefits
          .filter((b) => b.status === 'EXPECTED')
          .reduce((bSum, b) => bSum + Number(b.amount || 0), 0)
      : 0;

    const { nextBenefitLabel, nextBenefitAmount, nextBenefitDate } = getNextBenefitInfo(item);
    const activePlan = item.activeContributionPlan?.status?.toLowerCase() === 'active' ? item.activeContributionPlan : null;
    const { daysUntilDue, dueUrgency } = getDueUrgencyInfo(activePlan?.nextDueDate);

    return {
      key: String(item.id),
      label: item.name,
      categoryKey: item.category || 'other',
      holdingsCount: 1,
      treatment: getAccountingTreatment(item),
      insuranceCover: Number(item.insuranceCover || 0),
      totalInvestedOrPremium: Number(item.premiumsPaid ?? item.totalInvested ?? 0),
      annualPremium: getAnnualizedPremium(item),
      currentValue: getAccountingTreatment(item) === 'INSURANCE_SAVINGS' &&
        ['snapshot', 'valuation_snapshot', 'estimated'].includes(String(item.currentValueSource).toLowerCase())
        ? Number(item.currentValue ?? 0) : undefined,
      expectedBenefits: benefits,
      nextBenefitLabel,
      nextBenefitAmount,
      nextBenefitDate,
      nextDueDate: activePlan?.nextDueDate,
      nextDueAmount: activePlan?.amount,
      daysUntilDue,
      dueUrgency,
      investmentIds: [item.id],
      status: item.status,
      institutionName: item.institution || item.institutionName || undefined,
      policyNumber: item.referenceNumber,
    };
  });

  // Calculate coverage segments for visual composition progress bar
  const coverageSegments: InsuranceCategoryCoverageSegment[] = categoryRows
    .filter((row) => row.insuranceCover > 0)
    .map((row) => {
      const percentage = totalCover > 0 ? (row.insuranceCover / totalCover) * 100 : 0;
      const cleanKey = String(row.key || '').toUpperCase();
      const color =
        INSURANCE_CATEGORY_COLORS[cleanKey] ||
        (row.treatment === 'PROTECTION_EXPENSE'
          ? INSURANCE_CATEGORY_COLORS.TERM_LIFE
          : INSURANCE_CATEGORY_COLORS.SAVINGS);

      return {
        key: row.key,
        label: row.label,
        categoryKey: row.key,
        coverAmount: row.insuranceCover,
        percentage,
        color,
        treatment: row.treatment,
        policyCount: row.holdingsCount,
      };
    })
    .sort((a, b) => b.coverAmount - a.coverAmount);

  const summary: InsurancePositionSummary = {
    totalCover,
    totalCoverProtection,
    totalCoverSavings,
    savingsPremiumPaid,
    protectionPremiumPaid,
    totalPremiumsPaid: savingsPremiumPaid + protectionPremiumPaid,
    annualProtectionPremium,
    annualSavingsPremium,
    annualTotalPremium: annualProtectionPremium + annualSavingsPremium,
    expectedBenefitsTotal,
    activePoliciesCount,
    upcomingPremiumsCount,
    urgentPremiumsCount,
    coverageSegments,
  };

  return {
    summary,
    categoryRows,
    policyRows,
  };
};

