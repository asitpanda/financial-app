// @ts-nocheck
import dayjs from 'dayjs';
import { formatCurrency } from './currency';
import { formatDate } from './date';
import type {
  FrequencyCadenceOption,
  InvestmentAssetTypeConfig,
  InvestmentBenefitType,
  InvestmentFrequency,
} from '../features/investments/types/investment.types';
import type { InvestmentAssetTaxonomyNode } from '../features/investments/types/investmentAssetTaxonomy.types';
import type { FinancialAccountRecord } from '../features/accounts/types/account.types';

export const STATUS_OPTIONS = [
  { value: 'all', label: 'All Status' },
  { value: 'active', label: 'Active' },
  { value: 'matured', label: 'Matured' },
  { value: 'closed', label: 'Closed' },
];

// Single source of truth for recurring-plan frequency <-> {cadenceUnit, cadenceInterval} mapping.
// Add/remove a frequency by editing this table only - every consumer derives from it.
export const FREQUENCY_CADENCE_OPTIONS: FrequencyCadenceOption[] = [
  { frequency: 'weekly', label: 'Weekly', cadenceUnit: 'week', cadenceInterval: 1 },
  { frequency: 'monthly', label: 'Monthly', cadenceUnit: 'month', cadenceInterval: 1 },
  { frequency: 'quarterly', label: 'Quarterly', cadenceUnit: 'quarter', cadenceInterval: 1 },
  { frequency: 'halfyearly', label: 'Half-yearly', cadenceUnit: 'month', cadenceInterval: 6 },
  { frequency: 'yearly', label: 'Yearly', cadenceUnit: 'year', cadenceInterval: 1 },
];

export const DEFAULT_FREQUENCY: InvestmentFrequency = 'monthly';

export const FREQUENCY_SELECT_OPTIONS = FREQUENCY_CADENCE_OPTIONS.map(
  ({ frequency, label }) => ({ value: frequency, label }),
);

// Keep client labels aligned with the server InvestmentBenefitType enum.
export const INVESTMENT_BENEFIT_OPTIONS: Array<{
  value: InvestmentBenefitType;
  label: string;
}> = [
  { label: 'Maturity', value: 'MATURITY' },
  { label: 'Surrender', value: 'SURRENDER' },
  { label: 'Coupon', value: 'COUPON' },
  { label: 'Interest', value: 'INTEREST' },
  { label: 'Principal Redemption', value: 'PRINCIPAL_REDEMPTION' },
  { label: 'Annuity', value: 'ANNUITY' },
  { label: 'Money Back', value: 'MONEY_BACK' },
  { label: 'Survival Benefit', value: 'SURVIVAL' },
  { label: 'Bonus', value: 'BONUS' },
  { label: 'Return of Premium', value: 'RETURN_OF_PREMIUM' },
  { label: 'Death Benefit', value: 'DEATH_BENEFIT' },
  { label: 'Other', value: 'OTHER' },
];

const getDefaultCadenceOption = () =>
  FREQUENCY_CADENCE_OPTIONS.find((option) => option.frequency === DEFAULT_FREQUENCY)!;

/** frequency -> { cadenceUnit, cadenceInterval } for building API payloads. */
export const frequencyToCadence = (frequency?: string | null) => {
  const match =
    FREQUENCY_CADENCE_OPTIONS.find((option) => option.frequency === frequency) ??
    getDefaultCadenceOption();
  return { cadenceUnit: match.cadenceUnit, cadenceInterval: match.cadenceInterval };
};

/** { cadenceUnit, cadenceInterval } -> frequency for seeding the edit form from a saved plan. */
export const cadenceToFrequency = (
  cadenceUnit?: string | null,
  cadenceInterval?: number | string | null,
): InvestmentFrequency => {
  const interval = Number(cadenceInterval) || 1;
  const match = FREQUENCY_CADENCE_OPTIONS.find(
    (option) => option.cadenceUnit === cadenceUnit && option.cadenceInterval === interval,
  );
  return match ? match.frequency : DEFAULT_FREQUENCY;
};

/** { cadenceUnit, cadenceInterval } -> display label, with a generic fallback for unmapped combinations. */
export const getCadenceLabel = (
  cadenceUnit?: string | null,
  cadenceInterval?: number | string | null,
): string => {
  if (!cadenceUnit) return '—';
  const interval = Math.max(Number(cadenceInterval) || 1, 1);
  const match = FREQUENCY_CADENCE_OPTIONS.find(
    (option) => option.cadenceUnit === cadenceUnit && option.cadenceInterval === interval,
  );
  if (match) return match.label;
  return `Every ${interval} ${cadenceUnit}${interval === 1 ? '' : 's'}`;
};

export const createEmptyInvestmentForm = () => ({
  accountId: '',
  name: '',
  type: '',
  category: '',
  assetTaxonomyId: null,
  institution: '',
  totalInvested: '',
  currentValue: '',
  startDate: dayjs(),
  status: 'active',
  maturityDate: null,
  referenceNumber: '',
  insuranceCover: '',
  notes: '',
});

export const formatInvestmentCurrency = (value, currency = 'INR', currencyDisplay = 'symbol') =>
  formatCurrency(value, currency, { minimumFractionDigits: undefined, maximumFractionDigits: undefined }, currencyDisplay);

export const formatInvestmentDate = (value, dateFormat = 'DD_MM_YYYY') =>
  formatDate(value, dateFormat, 'Not set');

export const getInvestmentStatusTone = (status) => {
  if (status === 'active') return 'success';
  if (status === 'matured') return 'warning';
  if (status === 'closed') return 'default';
  return 'default';
};

const normalizeDateValue = (value) => (value && dayjs(value).isValid() ? dayjs(value).format('YYYY-MM-DD') : null);

const normalizeKey = (value) => String(value || '').trim().toLowerCase();
const slugifyLabel = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const formatCodeLabel = (value) =>
  String(value || '')
    .trim()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');

const getActiveNodes = (taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => taxonomyNodes.filter((node) => node?.isActive !== false);

const buildTaxonomyLineage = (node, taxonomyById) => {
  if (!node) return [];

  const lineage = [];
  let current = node;
  while (current) {
    lineage.unshift(current);
    current = current.parentId ? taxonomyById[current.parentId] || null : null;
  }

  return lineage;
};

export const getTaxonomyById = (taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) =>
  getActiveNodes(taxonomyNodes).reduce((acc, node) => {
    acc[node.id] = node;
    return acc;
  }, {});

export const getInvestmentCategoryOptions = (taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const categories = getActiveNodes(taxonomyNodes)
    .filter((node) => Number(node.level) === 1)
    .sort((left, right) => Number(left.sortOrder || 0) - Number(right.sortOrder || 0) || left.label.localeCompare(right.label))
    .map((node) => ({ value: slugifyLabel(node.label), label: node.label }));

  return [{ value: 'all', label: 'All Categories' }, ...categories];
};

export const getInvestmentTypeGroups = (taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const categories = getActiveNodes(taxonomyNodes)
    .filter((node) => Number(node.level) === 1)
    .sort((left, right) => Number(left.sortOrder || 0) - Number(right.sortOrder || 0) || left.label.localeCompare(right.label));

  return categories.map((category) => ({
    key: slugifyLabel(category.label),
    label: category.label,
    types: getActiveNodes(taxonomyNodes)
      .filter((node) => node.parentId === category.id)
      .sort((left, right) => Number(left.sortOrder || 0) - Number(right.sortOrder || 0) || left.label.localeCompare(right.label))
      .map((node) => ({
        id: node.id,
        type: node.label,
        category: slugifyLabel(category.label),
        categoryLabel: category.label,
      })),
  }));
};

export const getInvestmentTypeOptions = (taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const activeNodes = getActiveNodes(taxonomyNodes);
  const taxonomyById = getTaxonomyById(taxonomyNodes);

  return activeNodes
    .filter((node) => Number(node.level) > 1)
    .sort((left, right) => {
      if (left.level !== right.level) return left.level - right.level;
      if (Number(left.sortOrder || 0) !== Number(right.sortOrder || 0)) {
        return Number(left.sortOrder || 0) - Number(right.sortOrder || 0);
      }
      return left.label.localeCompare(right.label);
    })
    .map((node) => {
      const lineage = buildTaxonomyLineage(node, taxonomyById);
      return {
        value: String(node.id),
        label: lineage.map((item) => item.label).join(' / '),
      };
    });
};

export const getInvestmentTypeTreeItems = (taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const activeNodes = getActiveNodes(taxonomyNodes)
    .slice()
    .sort((left, right) => {
      if (Number(left.sortOrder || 0) !== Number(right.sortOrder || 0)) {
        return Number(left.sortOrder || 0) - Number(right.sortOrder || 0);
      }
      return left.label.localeCompare(right.label);
    });

  const buildChildren = (parentId = null) =>
    activeNodes
      .filter((node) => (node.parentId ?? null) === parentId)
      .map((node) => ({
        id: String(node.id),
        label: node.label,
        level: Number(node.level || 1),
        children: buildChildren(node.id),
      }));

  return buildChildren(null);
};

export const getInvestmentTypeDisplayLabel = (typeOrId, taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const taxonomyById = getTaxonomyById(taxonomyNodes);
  const directMatch = taxonomyById[typeOrId];

  if (directMatch) {
    return buildTaxonomyLineage(directMatch, taxonomyById)
      .map((node) => node.label)
      .join(' / ');
  }

  const fallbackNode = getActiveNodes(taxonomyNodes).find((node) => normalizeKey(node.label) === normalizeKey(typeOrId));
  if (!fallbackNode) return '';

  return buildTaxonomyLineage(fallbackNode, taxonomyById)
    .map((node) => node.label)
    .join(' / ');
};

export const getInvestmentTypeMeta = (typeOrId, taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const taxonomyById = getTaxonomyById(taxonomyNodes);
  const directMatch = taxonomyById[typeOrId];

  if (directMatch) {
    const lineage = buildTaxonomyLineage(directMatch, taxonomyById);
    const categoryNode = lineage[0] || null;
    return {
      id: directMatch.id,
      type: directMatch.label,
      category: categoryNode ? slugifyLabel(categoryNode.label) : 'other',
      categoryLabel: categoryNode?.label || 'Other',
    };
  }

  const fallbackNode = getActiveNodes(taxonomyNodes).find((node) => normalizeKey(node.label) === normalizeKey(typeOrId));
  if (fallbackNode) {
    const lineage = buildTaxonomyLineage(fallbackNode, taxonomyById);
    const categoryNode = lineage[0] || null;
    return {
      id: fallbackNode.id,
      type: fallbackNode.label,
      category: categoryNode ? slugifyLabel(categoryNode.label) : 'other',
      categoryLabel: categoryNode?.label || 'Other',
    };
  }

  return { id: null, type: typeOrId || 'Other Investment', category: 'other', categoryLabel: 'Other' };
};

export const getInvestmentCategoryLabel = (categoryKey, taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  return getInvestmentCategoryOptions(taxonomyNodes).find((option) => option.value === categoryKey)?.label || formatCodeLabel(categoryKey) || 'Other';
};

export const getInvestmentTypeLabel = (assetType) =>
  normalizeKey(assetType) === 'equity' ? 'Market' : formatCodeLabel(assetType) || 'Other';

export const buildAssetTypeLabelMap = (assetTypeConfigs: InvestmentAssetTypeConfig[] = []) =>
  assetTypeConfigs.reduce<Record<string, string>>((acc, item) => {
    acc[String(item.code)] = item.label;
    return acc;
  }, {});

export const buildAssetCategoryLabelMap = (assetTypeConfigs: InvestmentAssetTypeConfig[] = []) =>
  assetTypeConfigs.reduce<Record<string, string>>((acc, item) => {
    item.categories.forEach((cat) => {
      acc[String(cat.code)] = cat.label;
    });
    return acc;
  }, {});

export const normalizeInvestmentForUi = (investment, taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const taxonomyById = getTaxonomyById(taxonomyNodes);
  const taxonomyNode = investment.assetTaxonomyId ? taxonomyById[investment.assetTaxonomyId] : null;
  const lineage = buildTaxonomyLineage(taxonomyNode, taxonomyById);
  const categoryNode = lineage[0] || null;
  const type = investment.assetType || investment.type || taxonomyNode?.label || '';
  const typeMeta = getInvestmentTypeMeta(investment.assetTaxonomyId || taxonomyNode?.label || '', taxonomyNodes);

  return {
    ...investment,
    accountId: investment.accountId ?? null,
    type,
    assetTaxonomyId: investment.assetTaxonomyId || taxonomyNode?.id || null,
    category: investment.assetCategory || investment.category || (categoryNode ? slugifyLabel(categoryNode.label) : null) || typeMeta.category,
    institution: investment.institutionName || investment.institution || '',
  };
};

export const buildFormFromInvestment = (investment, taxonomyNodes: InvestmentAssetTaxonomyNode[] = []) => {
  const typeMeta = getInvestmentTypeMeta(investment.assetTaxonomyId || investment.type, taxonomyNodes);

  return {
    accountId: investment.accountId != null ? String(investment.accountId) : '',
    currency: investment.currency || 'INR',
    name: investment.name || '',
    type: investment.assetType || investment.type || typeMeta.type || '',
    category: investment.assetCategory || investment.category || '',
    assetTaxonomyId: investment.assetTaxonomyId || null,
    institution: investment.institutionName || investment.institution || '',
    totalInvested: investment.totalInvested ? String(investment.totalInvested) : '',
    currentValue: investment.currentValue != null ? String(investment.currentValue) : '',
    startDate: investment.startDate ? dayjs(investment.startDate) : dayjs(),
    status: investment.status || 'active',
    maturityDate: investment.maturityDate ? dayjs(investment.maturityDate) : null,
    referenceNumber: investment.referenceNumber || '',
    insuranceCover: investment.insuranceCover ? String(investment.insuranceCover) : '',
    notes: investment.notes || '',
  };
};

export const buildInvestmentFromForm = (
  form,
  existingId,
  taxonomyNodes: InvestmentAssetTaxonomyNode[] = [],
  accounts: Array<Pick<FinancialAccountRecord, 'id' | 'currency'>> = [],
) => {
  const parsedAccountId = form.accountId !== '' && form.accountId != null ? Number(form.accountId) : null;
  const account = accounts.find((item) => Number(item.id) === parsedAccountId);

  return {
    accountId: Number.isFinite(parsedAccountId) ? parsedAccountId : null,
    assetTaxonomyId: form.assetTaxonomyId || null,
    name: form.name.trim(),
    assetType: String(form.type || '').trim(),
    assetCategory: String(form.category || '').trim(),
    institutionName: form.institution.trim() || null,
    ...(existingId == null ? {
      totalInvested: Number(form.totalInvested || 0),
      currentValue: form.currentValue !== '' && form.currentValue != null
        ? Number(form.currentValue) : undefined,
      currency: account?.currency || form.currency || 'INR',
      currentValueSource: 'manual',
      lastValuationAt: dayjs().format('YYYY-MM-DD'),
    } : {}),
    startDate: normalizeDateValue(form.startDate),
    status: form.status,
    maturityDate: normalizeDateValue(form.maturityDate),
    insuranceCover: form.insuranceCover ? Number(form.insuranceCover) : 0,
    contributionMode: form.contributionType === 'recurring' ? 'RECURRING' : 'ONE_TIME',
    referenceNumber: form.referenceNumber.trim() || null,
    notes: form.notes.trim() || null,
    expectedBenefits: existingId == null && Array.isArray(form.expectedBenefits) && form.expectedBenefits.length > 0
      ? form.expectedBenefits.map((benefit) => ({
          benefitType: benefit.benefitType,
          amount: Number(benefit.amount || 0),
          benefitDate: normalizeDateValue(benefit.benefitDate),
          notes: benefit.notes || undefined,
        }))
      : undefined,
  };
};

export const mapFrequencyToCadence = frequencyToCadence;

export const toDateOnly = (value) => {
  if (!value) return null;
  const parsed = dayjs(value);
  if (!parsed.isValid()) return null;
  return parsed.format("YYYY-MM-DD");
};

export const buildRecurringPayloadFromFormValues = (baseValues) => {
  const plan = baseValues?.recurringPlan || {};
  const cadence = mapFrequencyToCadence(plan.frequency);

  return {
    amount: Number(plan.amount || 0),
    cadenceUnit: cadence.cadenceUnit,
    cadenceInterval: cadence.cadenceInterval,
    anchorDate: toDateOnly(plan.anchorDate || baseValues.startDate),
    endDate: toDateOnly(plan.endDate) || undefined,
    historicalImportMode: plan.historicalImportMode || "TRACK_FROM_TODAY",
    autoCreateEvent: false,
    openingPrincipalAmount:
      plan.openingPrincipalAmount !== "" && plan.openingPrincipalAmount !== undefined
        ? Number(plan.openingPrincipalAmount) : undefined,
    openingIncomeAmount:
      plan.openingIncomeAmount !== "" && plan.openingIncomeAmount !== undefined
        ? Number(plan.openingIncomeAmount) : undefined,
  };
};

export const buildRecurringPlanUpdatePayloadFromFormValues = (formValues, existingPlan) => {
  const recurringPayload = buildRecurringPayloadFromFormValues(formValues);
  return {
    amount: recurringPayload.amount,
    cadenceUnit: recurringPayload.cadenceUnit,
    cadenceInterval: recurringPayload.cadenceInterval,
    anchorDate: recurringPayload.anchorDate,
    nextDueDate: toDateOnly(formValues?.recurringPlan?.nextContributionDate),
    endDate: recurringPayload.endDate,
    historicalImportMode: recurringPayload.historicalImportMode,
    status: existingPlan?.status || undefined,
  };
};

export const buildRecurringReviewState = ({
  formValues,
  nextInvestment,
  drawerMode,
  selectedInvestmentId,
  selectedInvestment,
  currencyDisplay = 'symbol',
  dateFormat = 'DD_MM_YYYY',
}) => {
  const recurringPayload = buildRecurringPayloadFromFormValues(formValues);
  const existingPlan = selectedInvestment?.activeContributionPlan;
  const alreadyHasActivePlan = drawerMode === "edit" && Boolean(existingPlan);
  const reviewedHistoricalItems = [];

  if (recurringPayload.historicalImportMode === "OPENING_BALANCE" && !alreadyHasActivePlan) {
    const openingDate = toDateOnly(formValues?.startDate) || toDateOnly(dayjs());
    const openingItems = [
      ["openingPrincipalAmount", "OPENING_BALANCE", "Opening principal import"],
      ["openingIncomeAmount", "OPENING_INCOME_CREDIT", "Opening historical income import"],
    ];

    openingItems.forEach(([amountKey, eventType, notes]) => {
      const amount = Number(formValues?.recurringPlan?.[amountKey] || 0);
      if (amount > 0) {
        reviewedHistoricalItems.push({
          dueDate: openingDate,
          eventDate: openingDate,
          amount,
          selected: true,
          status: "CONFIRMED",
          eventType,
          notes,
        });
      }
    });
  }

  return {
    formValues,
    investmentPayload: nextInvestment,
    recurringPayload,
    reviewedHistoricalItems,
    historicalImportMode: recurringPayload.historicalImportMode,
    drawerMode,
    selectedInvestmentId,
    alreadyHasActivePlan,
    activePlanId: existingPlan?.id || null,
    investmentName: nextInvestment?.name || selectedInvestment?.name || "",
    reviewSummary: {
      investment: [
        { label: "Name", value: nextInvestment?.name || "-" },
        { label: "Status", value: nextInvestment?.status || "-" },
      ],
      valuation: [
        { label: "Current value", value: formatInvestmentCurrency(nextInvestment?.currentValue, nextInvestment?.currency, currencyDisplay) },
      ],
      recurring: [
        { label: "Contribution", value: formatInvestmentCurrency(recurringPayload.amount, nextInvestment?.currency, currencyDisplay) },
        { label: "Anchor date", value: formatDate(recurringPayload.anchorDate, dateFormat) },
        { label: "Import mode", value: recurringPayload.historicalImportMode },
      ],
    },
  };
};

export const buildRecurringConfirmPayload = (recurringPayload, reviewedHistoricalItems) => ({
  ...recurringPayload,
  reviewedHistoricalItems: Array.isArray(reviewedHistoricalItems) ? reviewedHistoricalItems : [],
});
