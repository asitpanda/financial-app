import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  ButtonBase,
  Chip,
  Divider,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import AppButton from "../../../components/common/AppButton";
import { KpiCard, SectionCard } from "../../../components/common";
import { AppDrawer } from "../../../components/drawers";
import { useDateFormatter } from "../../../utils/date";
import AllocationDonutChart from "./AllocationDonutChart";
import CapitalDeploymentChart from "./CapitalDeploymentChart";
import InvestmentsAssetsView from "./InvestmentsAssetsView";
import CategoryPerformanceTable from "./CategoryPerformanceTable";
import PortfolioGrowthChart from "./PortfolioGrowthChart";
import UpcomingMaturitiesBenefitsCard from "./UpcomingMaturitiesBenefitsCard";
import InsurancePositionWidget from "./InsurancePositionWidget";
import Icon from "@mdi/react";
import {
  mdiLayersTripleOutline,
  mdiWalletPlusOutline,
  mdiBankTransferIn,
  mdiChartLine,
  mdiChevronRight,
} from "@mdi/js";
import { getProfitLossHexColor } from "../../../colors";
import type { Investment } from "../types/investment.types";
import type { InvestmentAssetTaxonomyNode } from "../types/investmentAssetTaxonomy.types";
import type { InvestmentDashboardWidgetResponse } from "../types/investment.types";
import type { GridColDef, GridSortModel } from "@mui/x-data-grid";
import type {
  InvestmentAllocationSegment,
  InvestmentCategoryPerformanceRow,
  InvestmentContributionViewItem,
  InvestmentDashboardKpis,
  InvestmentPortfolioGrowthPoint,
  InvestmentCapitalDeploymentPoint,
} from "../investments.selectors";
import type { InvestmentSummaryPagination } from "../types/investment.types";

interface InvestmentDashboardViewProps {
  investments: Investment[];
  portfolioInvestments?: Investment[];
  analyticsLoading?: boolean;
  analyticsError?: string;
  benefitsLoading?: boolean;
  benefitsError?: boolean;
  portfolioGrowthData: InvestmentPortfolioGrowthPoint[];
  timeSeriesData: InvestmentCapitalDeploymentPoint[];
  isDrillMode: boolean;
  onDrillYear: (label: string) => void;
  onResetDrill: () => void;
  dashboardKpis: InvestmentDashboardKpis;
  lifetimePerformance?: InvestmentDashboardWidgetResponse["lifetimePerformance"];
  contributionSchedule?: InvestmentDashboardWidgetResponse["widgets"]["contributionSchedule"];
  categoryBreakdown: InvestmentAllocationSegment[];
  categoryPerformanceRows: InvestmentCategoryPerformanceRow[];
  categorySubBreakdown: InvestmentAllocationSegment[];
  categoryPerformanceSubRows: InvestmentCategoryPerformanceRow[];
  holdingRows: InvestmentCategoryPerformanceRow[];
  currentValueBreakdown?: InvestmentAllocationSegment[];
  currentValueSubBreakdown?: InvestmentAllocationSegment[];
  holdingCurrentValueRows?: InvestmentAllocationSegment[];
  holdingContributionRows?: InvestmentAllocationSegment[];
  upcomingContributions: InvestmentContributionViewItem[];
  taxonomyNodes?: InvestmentAssetTaxonomyNode[];
  columns: readonly GridColDef<Investment>[];
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  treatmentFilter?: string;
  onTreatmentFilterChange?: (value: string) => void;
  categoryOptions: Array<{ value: string; label: string }>;
  onResetFilters: () => void;
  onCreateInvestment: () => void;
  onRecordContribution: (
    investment: Investment,
    contributionPlan: NonNullable<Investment["activeContributionPlan"]>,
  ) => void;
  formatCurrency: (value: number) => string;
  pagination: InvestmentSummaryPagination;
  onPageChange: (page: number, pageSize: number) => void;
  focusedAssetIds?: Array<string | number> | null;
  onFocusedAssetIdsChange?: (ids: Array<string | number> | null) => void;
  sortModel?: GridSortModel;
  onSortModelChange?: (model: GridSortModel) => void;
}

export default function InvestmentsDashboardView({
  investments,
  portfolioInvestments = investments,
  analyticsLoading = false,
  analyticsError = '',
  benefitsLoading = false,
  benefitsError = false,
  portfolioGrowthData,
  timeSeriesData,
  isDrillMode,
  onDrillYear,
  onResetDrill,
  lifetimePerformance,
  contributionSchedule,
  categoryBreakdown,
  categoryPerformanceRows,
  categorySubBreakdown,
  categoryPerformanceSubRows,
  holdingRows,
  currentValueBreakdown,
  currentValueSubBreakdown,
  holdingCurrentValueRows,
  holdingContributionRows,
  upcomingContributions,
  taxonomyNodes = [],
  columns,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  treatmentFilter = "all",
  onTreatmentFilterChange,
  categoryOptions,
  onResetFilters,
  onCreateInvestment,
  onRecordContribution,
  formatCurrency,
  pagination,
  onPageChange,
  focusedAssetIds = null,
  onFocusedAssetIdsChange = () => undefined,
  sortModel = [],
  onSortModelChange,
}: InvestmentDashboardViewProps) {
  const formatDate = useDateFormatter();
  const [paymentPeriod, setPaymentPeriod] = useState<"current" | "next" | null>(null);
  const [capitalPeriodLabel, setCapitalPeriodLabel] = useState<string | null>(null);
  const selectedCapitalPoint = isDrillMode
    ? timeSeriesData.find((point) => point.label === capitalPeriodLabel)
    : undefined;
  const focusedSectionRef = useRef<HTMLDivElement | null>(null);
  const [focusedAssetTitle, setFocusedAssetTitle] = useState("All Assets");
  const [focusedAssetDescription, setFocusedAssetDescription] = useState(
    "Click the dashboard widgets above to focus a matching slice of the portfolio.",
  );
  const widgetCardSx = {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
  } as const;
  const widgetContentSx = {
    pr: { lg: 0.5 },
  } as const;
  const lifetimeSummary =
    lifetimePerformance?.length === 1 ? lifetimePerformance[0] : null;
  const lifetimeUnavailableReason =
    lifetimePerformance && lifetimePerformance.length > 1
      ? "Lifetime totals are unavailable because multiple currencies cannot be combined."
      : "Lifetime totals are unavailable because recorded investment history is missing.";
  const lifetimeHistoryInfo =
    lifetimeSummary?.historyQuality === "partial"
      ? "Recorded history is partial; older contributions or receipts may be missing."
      : lifetimeSummary
        ? "Based on recorded investment history."
        : lifetimeUnavailableReason;

  const holdingAllocationBreakdown = useMemo(
    () =>
      holdingRows.map((row) => ({
        key: row.key,
        label: row.label,
        value: row.invested,
        investmentIds: row.investmentIds,
        assetType: row.assetType,
        assetCategory: row.assetCategory,
      })),
    [holdingRows],
  );

  const focusedInvestments = useMemo(() => {
    if (!focusedAssetIds) {
      return investments;
    }

    const focusSet = new Set(focusedAssetIds);
    return investments.filter((item) => focusSet.has(item.id));
  }, [focusedAssetIds, investments]);

  const focusedFilteredInvestments = focusedInvestments;
  const scheduleMonthLabel = useMemo(() => {
    const [yearText, monthText] = contributionSchedule?.month.split("-") ?? [];
    const year = Number(yearText);
    const month = Number(monthText);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      return "this month";
    }

    return new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, 1)));
  }, [contributionSchedule?.month]);
  const scheduledAmount = contributionSchedule?.scheduled ?? 0;
  const paidAmount = contributionSchedule?.paid ?? 0;
  const balanceAmount = contributionSchedule?.balance ?? 0;
  const arrearsAmount = contributionSchedule?.arrears ?? 0;
  const overdueAmount = (contributionSchedule?.overdue ?? 0) + arrearsAmount;
  const upcomingAmount = contributionSchedule?.upcoming ?? balanceAmount;
  const scheduleTotal = scheduledAmount + arrearsAmount;
  const paidShare =
    scheduleTotal > 0
      ? (Math.min(paidAmount, scheduleTotal) / scheduleTotal) * 100
      : 0;
  const balanceShare =
    scheduleTotal > 0
      ? (upcomingAmount / scheduleTotal) * 100
      : 0;
  const overdueShare = scheduleTotal > 0 ? (overdueAmount / scheduleTotal) * 100 : 0;
  const nextMonthLabel = contributionSchedule?.nextMonth
    ? new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" })
        .format(new Date(`${contributionSchedule.nextMonth}-01T00:00:00Z`))
    : "Next month";
  const selectedPayments = paymentPeriod === "next"
    ? contributionSchedule?.nextMonthPayments?.map((payment) => ({ ...payment, paidAmount: 0, remainingAmount: payment.amount }))
    : contributionSchedule?.currentPayments ?? contributionSchedule?.pendingPayments?.map((payment) => ({ ...payment, paidAmount: 0, remainingAmount: payment.amount }));
  const orderedPayments = selectedPayments ? [...selectedPayments].sort((left, right) =>
    Number(left.remainingAmount === 0) - Number(right.remainingAmount === 0) ||
    left.dueDate.localeCompare(right.dueDate),
  ) : [];
  const selectedPaymentTotal = paymentPeriod === "next"
    ? contributionSchedule?.nextMonthCashNeeded
    : contributionSchedule?.cashNeeded;
  const selectedMonthLabel = paymentPeriod === "next" ? nextMonthLabel : scheduleMonthLabel;
  const paymentHoldings = new Map(portfolioInvestments.map((investment) => [String(investment.id), investment]));

  useEffect(() => {
    if (!focusedAssetIds || !focusedSectionRef.current) {
      return;
    }

    focusedSectionRef.current.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [focusedAssetIds, focusedAssetTitle]);

  const isFirstInvestmentSetup =
    investments.length === 0 &&
    !search.trim() &&
    statusFilter === "all" &&
    categoryFilter === "all" &&
    treatmentFilter === "all" &&
    !focusedAssetIds;

  if (isFirstInvestmentSetup) {
    return (
      <Stack spacing={2}>
        <SectionCard
          title="Investment Dashboard"
          info="Track long-term assets, contributions, and maturity timelines from one place."
          empty
          emptyState={{
            title: "No investments added yet",
            description:
              "Add your first investment to unlock portfolio insights, asset-type performance, and scheduled contribution tracking.",
            actionLabel: "Add Investment",
            onAction: onCreateInvestment,
          }}
        >
          <Box />
        </SectionCard>
      </Stack>
    );
  }

  const focusAssets = (
    investmentIds: Array<string | number>,
    title: string,
    description: string,
  ) => {
    onFocusedAssetIdsChange(investmentIds);
    setFocusedAssetTitle(title);
    setFocusedAssetDescription(description);
  };

  const clearFocusedAssets = () => {
    onFocusedAssetIdsChange(null);
    setFocusedAssetTitle("All Assets");
    setFocusedAssetDescription(
      "Click the dashboard widgets above to focus a matching slice of the portfolio.",
    );
  };

  const getInstitutionLabel = (institution?: string | null) => {
    const value = institution?.trim();
    return value ? value : "Unknown institution";
  };

  const assetTypePerformanceCard = (
    <SectionCard
      title="Asset Type Performance"
      info="Compare allocation, invested capital, current value, and actual P/L by asset type."
      sx={widgetCardSx}
      contentSx={widgetContentSx}
      empty={categoryPerformanceRows.length === 0}
      emptyState={{
        title: "No asset type performance yet",
        description: "Add investments to compare asset-type movement.",
      }}
    >
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(220px, 0.8fr) minmax(0, 1.2fr)" },
          gap: 1.5,
          alignItems: "start",
        }}
      >
        <AllocationDonutChart
          data={categoryBreakdown}
          total={categoryBreakdown.reduce((sum, item) => sum + Number(item.value || 0), 0)}
          currentValueData={currentValueBreakdown}
          subData={categorySubBreakdown}
          subCurrentValueData={currentValueSubBreakdown}
          holdingData={holdingContributionRows || holdingAllocationBreakdown}
          holdingCurrentValueData={holdingCurrentValueRows}
          formatValue={formatCurrency}
          onSelectSegment={(segment, mode) =>
            focusAssets(
              segment.investmentIds,
              mode === "currentValue"
                ? `${segment.label} Current Value Allocation`
                : `${segment.label} Contribution Allocation`,
              mode === "currentValue"
                ? `Assets contributing to the ${segment.label} valuation share.`
                : `Assets contributing to the ${segment.label} long-term contribution base.`,
            )
          }
        />
        <CategoryPerformanceTable
          rows={categoryPerformanceRows}
          subRows={categoryPerformanceSubRows}
          holdingRows={holdingRows}
          formatValue={formatCurrency}
          onSelectRow={(row) =>
            focusAssets(
              row.investmentIds,
              `${row.label} Asset Type`,
              `Assets contributing to ${row.label} asset-type performance.`,
            )
          }
        />
      </Box>
    </SectionCard>
  );

  return (
    <Stack spacing={2}>
      {analyticsLoading ? <Typography color="text.secondary">Loading portfolio analytics...</Typography>
        : analyticsError ? <Alert severity="error">{analyticsError}</Alert> : <>
      {/* Portfolio summary */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            md: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(4, minmax(0, 1fr))",
          },
          gap: 1.5,
        }}
      >
        <KpiCard
          title="Portfolio Value"
          value={lifetimeSummary?.currentValue != null ? formatCurrency(lifetimeSummary.currentValue) : "Unavailable"}
          leadingIcon={<Icon path={mdiLayersTripleOutline} size={1.25} />}
          info="Remaining value of eligible holdings: recorded snapshots take precedence; otherwise contributions and premiums minus actual withdrawals and benefits, floored at zero, give a runtime estimate. Settled holdings have zero remaining value. Estimates are not market or guaranteed surrender values; protection cover is excluded."
        />
        <KpiCard
          title="Total Invested"
          value={
            lifetimeSummary
              ? formatCurrency(lifetimeSummary.totalContributed)
              : "Unavailable"
          }
          leadingIcon={<Icon path={mdiWalletPlusOutline} size={1.25} />}
          info={`Gross capital contributed to investment and savings-linked insurance holdings, including closed holdings. Withdrawals and benefit receipts do not reduce this total. Protection premiums are excluded. ${lifetimeHistoryInfo}`}
        />
        <KpiCard
          title="Total Received"
          value={
            lifetimeSummary
              ? formatCurrency(lifetimeSummary.totalReceived)
              : "Unavailable"
          }
          leadingIcon={<Icon path={mdiBankTransferIn} size={1.25} />}
          info={`Actual withdrawals and benefit receipts recorded for investment and savings-linked insurance holdings, including closed holdings. Expected future payouts and income retained within a holding are excluded. ${lifetimeHistoryInfo}`}
        />
        <KpiCard
          title="Overall P/L"
          value={
            lifetimeSummary?.profitLoss == null
              ? "Unavailable"
              : (
                <Typography
                  component="span"
                  variant="h6"
                  sx={{
                    fontWeight: 700,
                    color: getProfitLossHexColor(lifetimeSummary.profitLoss, "gain"),
                  }}
                >
                  {lifetimeSummary.profitLoss >= 0 ? "+" : ""}
                  {formatCurrency(lifetimeSummary.profitLoss)}
                </Typography>
              )
          }
          leadingIcon={<Icon path={mdiChartLine} size={1.25} />}
          info={[
            "Current remaining value plus actual receipts, minus gross contributions, across open and closed investment and savings-linked insurance holdings. Protection cover is excluded. This is recorded lifetime performance, not a selected-period change.",
            lifetimeHistoryInfo,
            lifetimeSummary?.profitLoss == null && lifetimeSummary?.unresolvedInvestmentIds.length
              ? `${lifetimeSummary.unresolvedInvestmentIds.length} holding${lifetimeSummary.unresolvedInvestmentIds.length === 1 ? " has" : "s have"} unknown lifetime performance because capital history or verified closure details are unavailable. No-snapshot values are funding-based estimates, not market or guaranteed surrender values.`
              : "",
            lifetimeSummary?.returnPercentage == null
              ? "Simple return is unavailable when contributed capital is zero or unknown, or performance cannot be reconciled."
              : `Simple return: ${lifetimeSummary.returnPercentage >= 0 ? "+" : ""}${lifetimeSummary.returnPercentage.toFixed(1)}%. Calculated as P/L divided by gross contributions; not annualized.`,
          ].filter(Boolean).join(" ")}
        />
      </Box>

      {/* Portfolio growth and upcoming payments */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(320px, 1fr)" },
          alignItems: "start",
          gap: 2,
        }}
      >
        <SectionCard
          title="Portfolio Growth"
          info="Gross contributions and savings-linked premiums remain included alongside actual receipts. Values use snapshots available by each reporting date; without one, remaining funding is estimated as contributions minus receipts, floored at zero. Protection is excluded. This is open-holdings history, not lifetime performance or guaranteed policy value."
          sx={widgetCardSx}
          empty={portfolioGrowthData.length === 0}
          emptyState={{
            title: "No portfolio growth data",
            description:
              "Investments with valid start dates will appear here as your portfolio timeline builds.",
          }}
        >
          <PortfolioGrowthChart
            data={portfolioGrowthData}
            formatValue={formatCurrency}
          />
        </SectionCard>
        <SectionCard
          title="Upcoming Contributions & Premiums"
          info="Cash needed includes earlier unpaid dues as well as upcoming contributions and premiums for the displayed schedule month."
          sx={widgetCardSx}
        >
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr", gap: 2 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) 200px" }, gap: 2, alignItems: "start" }}>
          <Stack spacing={1.25} sx={{ mb: 1.5 }}>
            <Typography variant="caption" color="text.secondary">
              Schedule for {scheduleMonthLabel}
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(4, minmax(0, 1fr))" },
                gap: 1,
              }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Scheduled
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {contributionSchedule ? formatCurrency(scheduledAmount) : "Unavailable"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Arrears
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {contributionSchedule?.arrears != null ? formatCurrency(arrearsAmount) : "Unavailable"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Paid
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, color: "success.main" }}>
                  {contributionSchedule?.quality === "complete" && contributionSchedule.paid != null
                    ? formatCurrency(contributionSchedule.paid)
                    : "Unavailable"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Cash needed
                </Typography>
                <AppButton
                  variant="text"
                  size="small"
                  aria-label={`View payments for ${scheduleMonthLabel}, including paid payments and arrears`}
                  disabled={!contributionSchedule?.currentPayments && !contributionSchedule?.pendingPayments}
                  onClick={() => setPaymentPeriod("current")}
                  endIcon={<Icon path={mdiChevronRight} size={0.7} />}
                  sx={{ p: 0, minWidth: 0, fontWeight: 700, color: "warning.main", justifyContent: "flex-start" }}
                >
                  {contributionSchedule?.quality === "complete" && contributionSchedule.balance != null
                    ? formatCurrency(contributionSchedule.cashNeeded ?? balanceAmount)
                    : "Unavailable"}
                </AppButton>
              </Box>
            </Box>
            {contributionSchedule?.quality === "complete" ? (
              <Box
                role="img"
                aria-label={`Payments for ${scheduleMonthLabel}: ${formatCurrency(scheduleTotal)} scheduled including arrears, ${formatCurrency(paidAmount)} paid, ${formatCurrency(overdueAmount)} overdue, ${formatCurrency(upcomingAmount)} upcoming`}
                sx={{
                  display: "flex",
                  width: "100%",
                  height: 14,
                  overflow: "hidden",
                  borderRadius: 999,
                  bgcolor: "action.hover",
                }}
              >
                <Box
                  sx={{
                    width: `${paidShare}%`,
                    bgcolor: "success.main",
                    transition: "width 160ms ease",
                  }}
                />
                <Box sx={{ width: `${overdueShare}%`, bgcolor: "error.main", transition: "width 160ms ease" }} />
                <Box
                  sx={{
                    width: `${balanceShare}%`,
                    bgcolor: "action.disabledBackground",
                    transition: "width 160ms ease",
                  }}
                />
              </Box>
            ) : contributionSchedule ? (
              <Alert severity="warning" variant="outlined">
                A confirmed scheduled payment has no recorded amount. Cash-needed totals are unavailable.
              </Alert>
            ) : (
              <Alert severity="info" variant="outlined">
                Monthly schedule totals are unavailable.
              </Alert>
            )}
            {contributionSchedule?.quality === "complete" &&
            (contributionSchedule.overpaid ?? 0) > 0 ? (
              <Typography variant="caption" color="text.secondary">
                Advance or excess payments: {formatCurrency(contributionSchedule.overpaid ?? 0)}. These do not offset other unpaid dates.
              </Typography>
            ) : null}
            {contributionSchedule?.quality === "complete" ? (
              <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap" }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: "success.main" }} />
                  <Typography variant="caption" color="text.secondary">{Math.round(paidShare)}% Paid</Typography>
                </Stack>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: "error.main" }} />
                  <Typography variant="caption" color="text.secondary">{Math.round(overdueShare)}% Overdue</Typography>
                </Stack>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: "action.disabledBackground" }} />
                  <Typography variant="caption" color="text.secondary">{Math.round(balanceShare)}% Upcoming</Typography>
                </Stack>
              </Stack>
            ) : null}
          </Stack>
          <ButtonBase
            aria-label={`View next month contributions and premiums for ${nextMonthLabel}`}
            disabled={!contributionSchedule?.nextMonthPayments || contributionSchedule.nextMonthCashNeeded == null}
            onClick={() => setPaymentPeriod("next")}
            sx={{ p: 1.5, border: 1, borderColor: "primary.main", borderRadius: 2, bgcolor: "action.hover", display: "flex", flexDirection: "column", alignItems: "stretch", textAlign: "left", gap: 0.5, "&:hover": { bgcolor: "action.selected" }, "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 } }}
          >
            <Stack component="span" direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
              <Typography component="span" variant="subtitle2">Next Month Cash Needed</Typography>
              <Icon path={mdiChevronRight} size={0.8} />
            </Stack>
            <Typography component="span" variant="caption" color="text.secondary">{nextMonthLabel} · excluding current arrears</Typography>
            <Typography component="span" variant="h6" sx={{ fontWeight: 700, color: "warning.main" }}>
              {contributionSchedule?.nextMonthCashNeeded != null
                ? formatCurrency(contributionSchedule.nextMonthCashNeeded)
                : "Unavailable"}
            </Typography>
            {contributionSchedule && contributionSchedule.nextMonthCashNeeded == null ? (
              <Typography component="span" variant="caption" color="text.secondary">
                A next-month payment has no recorded amount.
              </Typography>
            ) : null}
          </ButtonBase>
          </Box>
          <List disablePadding>
            {upcomingContributions.length === 0 ? (
              <ListItem disableGutters>
                <ListItemText
                  primary={
                    <Typography variant="body2" color="text.secondary">
                      {contributionSchedule?.quality === "incomplete"
                        ? "Pending payments are unavailable until recorded payment amounts are corrected."
                        : "No unpaid contributions or premiums for this month or earlier."}
                    </Typography>
                  }
                />
              </ListItem>
            ) : upcomingContributions.map((item, index) => {
              const pendingPaymentCount = contributionSchedule?.pendingPayments?.filter(
                (payment) => String(payment.investmentId) === String(item.id),
              ).length ?? 0;
              return (
              <Fragment key={`${item.id}-contribution-top`}>
                {index > 0 ? <Divider /> : null}
                <ListItem
                  disableGutters
                  onClick={() =>
                    focusAssets(
                      [item.id],
                      item.name,
                      "Focused from the upcoming contributions widget.",
                    )
                  }
                  sx={{ py: 1.25, cursor: "pointer" }}
                >
                  <ListItemText
                    disableTypography
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                        <Typography sx={{ fontWeight: 700 }}>
                          {item.name}
                        </Typography>
                        <Chip
                          size="small"
                          label={item.treatmentLabel}
                          color={item.treatmentBadgeTone}
                          variant="outlined"
                          sx={{ height: 18, fontSize: 10, fontWeight: 600 }}
                        />
                      </Box>
                    }
                    secondary={
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 0.75,
                          mt: 0.25,
                          flexWrap: "wrap",
                        }}
                      >
                        <Typography
                          component="span"
                          variant="caption"
                          color="text.secondary"
                        >
                          {getInstitutionLabel(item.institution)} •{" "}
                          {item.activeContributionPlan &&
                          item.activeContributionPlan.cadenceInterval > 1
                            ? `every ${item.activeContributionPlan.cadenceInterval} `
                            : ""}
                          {item.activeContributionPlan?.cadenceUnit || ""}
                        </Typography>
                        <Chip
                          size="small"
                          label={item.dueLabel}
                          color={item.dueTone}
                          sx={{ height: 18, fontSize: 11 }}
                        />
                        {pendingPaymentCount > 1 ? (
                          <Typography component="span" variant="caption" color="text.secondary">
                            {pendingPaymentCount} pending payments
                          </Typography>
                        ) : null}
                      </Box>
                    }
                  />
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      ml: 1,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {formatCurrency(contributionSchedule?.pendingPayments
                        ? contributionSchedule.pendingPayments
                            .filter((payment) => String(payment.investmentId) === String(item.id))
                            .reduce((total, payment) => total + payment.amount, 0)
                        : item.activeContributionPlan?.amount ?? 0)}
                    </Typography>
                    <AppButton
                      size="small"
                      variant="contained"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (!item.activeContributionPlan) return;
                        onRecordContribution(item, item.activeContributionPlan);
                      }}
                      sx={{ minWidth: 80, height: 28 }}
                    >
                      {(item.accountingTreatment ?? "INVESTMENT") === "INVESTMENT" ? "Contribute" : "Pay Premium"}
                    </AppButton>
                  </Box>
                </ListItem>
              </Fragment>
              );
            })}
          </List>
          </Box>
        </SectionCard>
      </Box>

      </>}

      {/* Primary working area stays above secondary analytics. */}
      <Box ref={focusedSectionRef} sx={{ scrollMarginTop: 88 }}>
        <InvestmentsAssetsView
          filteredInvestments={focusedFilteredInvestments}
          columns={columns}
          search={search}
          onSearchChange={onSearchChange}
          statusFilter={statusFilter}
          onStatusFilterChange={onStatusFilterChange}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={onCategoryFilterChange}
          treatmentFilter={treatmentFilter}
          onTreatmentFilterChange={onTreatmentFilterChange}
          categoryOptions={categoryOptions}
          onResetFilters={onResetFilters}
          onCreateInvestment={onCreateInvestment}
          isFirstInvestmentSetup={isFirstInvestmentSetup}
          showSummaryCards={false}
          title={focusedAssetIds ? focusedAssetTitle : "Investment Assets"}
          subtitle={
            focusedAssetIds
              ? `${focusedAssetDescription} Showing ${pagination.total} matching focused asset${pagination.total === 1 ? "" : "s"}.`
              : "Primary CRUD workspace for all holdings, contribution schedules, maturity dates, attached notes, and widget-driven drill-down."
          }
          action={
            focusedAssetIds ? (
              <AppButton size="small" variant="outlined" onClick={clearFocusedAssets}>
                Show All
              </AppButton>
            ) : null
          }
          pagination={pagination}
          onPageChange={onPageChange}
          sortModel={sortModel}
          onSortModelChange={onSortModelChange}
        />
      </Box>

      {!analyticsLoading && !analyticsError ? <>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(280px, 1fr)" },
          alignItems: "start",
          gap: 2,
        }}
      >
        {assetTypePerformanceCard}

        <InsurancePositionWidget
          investments={portfolioInvestments}
          taxonomyNodes={taxonomyNodes}
          formatCurrency={formatCurrency}
          onSelectPolicies={(investmentIds, title, description) =>
            focusAssets(investmentIds, title, description)
          }
          sx={widgetCardSx}
          contentSx={widgetContentSx}
        />
      </Box>

      {/* Secondary analytics */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            lg: "repeat(3, minmax(0, 1fr))",
          },
          gap: 2,
        }}
      >
        <SectionCard
          title="Capital Deployment"
          info={isDrillMode
            ? "Recorded contributions and savings-linked premiums by month for the selected fiscal year, with capital addition details. Only open holdings are included; protection premiums and opening balances are excluded. History may be partial."
            : "Gross capital added by fiscal year, with monthly drill-down. History may be partial; opening balances are excluded."}
          sx={widgetCardSx}
          contentSx={widgetContentSx}
          empty={timeSeriesData.length === 0}
          emptyState={{
            title: "No investment timeline data",
            description:
              "Investments with valid start dates will appear here over time.",
          }}
        >
          <CapitalDeploymentChart
            data={timeSeriesData}
            onDrill={isDrillMode ? setCapitalPeriodLabel : onDrillYear}
            onBack={onResetDrill}
            isDrillMode={isDrillMode}
            formatValue={formatCurrency}
          />
        </SectionCard>

        <SectionCard
          title="Wealth Growth Breakdown"
          info="Recorded lifetime capital, remaining value, actual receipts and P/L use the same holdings and currency as the four KPIs. Snapshot values take precedence over runtime funding estimates. This is a current reconciliation, not a historical opening-to-closing waterfall."
          sx={widgetCardSx}
          contentSx={widgetContentSx}
        >
          {lifetimeSummary ? <Stack spacing={2}>
            {[
              { label: "Capital Contributed", value: lifetimeSummary.totalContributed },
              { label: "Remaining Value", value: lifetimeSummary.currentValue },
              { label: "Actual Receipts", value: lifetimeSummary.totalReceived },
              { label: "P/L", value: lifetimeSummary.profitLoss },
            ].map(({ label, value }) => <Box key={label} sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
              <Typography variant="body2">{label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{value == null ? "Unavailable" : formatCurrency(value)}</Typography>
            </Box>)}
            <Typography variant="body2" color="text.secondary">History: Partial</Typography>
          </Stack> : <Alert severity="info" variant="outlined">Breakdown unavailable</Alert>}
        </SectionCard>

        {benefitsLoading ? (
          <SectionCard
            title="Maturity & Benefit Outlook"
            info="Recorded expected receipts and maturity reminders; amounts are not inferred."
            sx={widgetCardSx}
          >
            <Typography color="text.secondary">Loading upcoming benefits...</Typography>
          </SectionCard>
        ) : benefitsError ? (
          <SectionCard
            title="Maturity & Benefit Outlook"
            info="Recorded expected receipts and maturity reminders; amounts are not inferred."
            sx={widgetCardSx}
          >
            <Alert severity="error">Failed to load upcoming benefits.</Alert>
          </SectionCard>
        ) : (
          <UpcomingMaturitiesBenefitsCard
            investments={portfolioInvestments}
            formatCurrency={formatCurrency}
            onSelectInvestment={(investmentId, name) =>
              focusAssets([investmentId], name, "Focused from Maturity & Benefit Outlook.")
            }
            sx={widgetCardSx}
            contentSx={widgetContentSx}
          />
        )}
      </Box>
      </> : null}
      <AppDrawer
        open={capitalPeriodLabel !== null}
        onClose={() => setCapitalPeriodLabel(null)}
        title="Capital Added"
        subtitle={capitalPeriodLabel ?? undefined}
        footer={
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", gap: 2 }}>
            <Typography variant="body2">Total capital added</Typography>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {!analyticsLoading && !analyticsError && selectedCapitalPoint
                ? formatCurrency(selectedCapitalPoint.invested)
                : "Unavailable"}
            </Typography>
          </Stack>
        }
      >
        {analyticsLoading ? (
          <Typography color="text.secondary">Loading capital additions...</Typography>
        ) : analyticsError ? (
          <Alert severity="error">{analyticsError}</Alert>
        ) : !selectedCapitalPoint?.capitalAdditions ? (
          <Alert severity="info">Capital addition details are unavailable for this period.</Alert>
        ) : selectedCapitalPoint.capitalAdditions.length === 0 ? (
          <Typography color="text.secondary">No recorded capital additions for this month.</Typography>
        ) : (
          <List disablePadding aria-label={`Capital additions for ${capitalPeriodLabel}`}>
            {selectedCapitalPoint.capitalAdditions.map((addition, index) => (
              <ListItem
                key={addition.eventId ?? `${addition.investmentId}-${addition.eventDate}-${index}`}
                disableGutters
                divider
                sx={{ alignItems: "flex-start", gap: 2, py: 1.5, flexWrap: "wrap" }}
              >
                <ListItemText
                  primary={addition.investmentName}
                  secondary={`${addition.type === "PREMIUM" ? "Premium" : "Contribution"} · ${formatDate(addition.eventDate)}`}
                  sx={{ minWidth: 0, flexBasis: "55%" }}
                  slotProps={{ primary: { sx: { fontWeight: 600, overflowWrap: "anywhere" } } }}
                />
                <Typography variant="body2" sx={{ fontWeight: 700, ml: "auto", pt: 0.5 }}>
                  {formatCurrency(addition.amount)}
                </Typography>
              </ListItem>
            ))}
          </List>
        )}
      </AppDrawer>
      <AppDrawer
        open={paymentPeriod !== null}
        onClose={() => setPaymentPeriod(null)}
        title="Scheduled Payments"
        subtitle={`${selectedMonthLabel}${paymentPeriod === "current" ? " · including arrears" : " · excluding current arrears"}`}
        footer={
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", gap: 2 }}>
            <Typography variant="body2">Cash needed</Typography>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {!analyticsLoading && !analyticsError && selectedPaymentTotal != null ? formatCurrency(selectedPaymentTotal) : "Unavailable"}
            </Typography>
          </Stack>
        }
      >
        {analyticsLoading ? (
          <Typography color="text.secondary">Loading scheduled payments...</Typography>
        ) : analyticsError ? (
          <Alert severity="error">{analyticsError}</Alert>
        ) : !selectedPayments || (paymentPeriod === "next" && selectedPaymentTotal == null) ? (
          <Alert severity="info">Scheduled payment details are unavailable.</Alert>
        ) : selectedPayments.length === 0 ? (
          <Typography color="text.secondary">
            {paymentPeriod === "next" ? "No unpaid contributions or premiums" : "No scheduled contributions or premiums"} for {selectedMonthLabel}.
          </Typography>
        ) : (
          <Stack spacing={1.5}>
          {paymentPeriod === "current" && selectedPaymentTotal === 0 ? (
            <Alert severity="success">All scheduled payments are paid.</Alert>
          ) : null}
          {paymentPeriod === "current" && selectedPaymentTotal == null ? (
            <Alert severity="warning">Some recorded amounts are missing. Cash needed is unavailable.</Alert>
          ) : null}
          <List disablePadding aria-label={`Payments for ${selectedMonthLabel}`}>
            {orderedPayments.map((payment) => {
              const investment = paymentHoldings.get(String(payment.investmentId));
              const status = payment.paidAmount == null || payment.remainingAmount == null
                ? "Amount unavailable"
                : payment.remainingAmount === 0
                  ? "Paid"
                  : payment.paidAmount > 0 ? "Part-paid" : "Pending";
              return (
                <ListItem
                  key={`${payment.planId}-${payment.dueDate}`}
                  disableGutters
                  divider
                  sx={{ alignItems: "flex-start", gap: 2, py: 1.5 }}
                >
                  <ListItemText
                    primary={investment?.name ?? `Investment ${payment.investmentId}`}
                    secondary={
                      <>
                        <Typography component="span" variant="body2" sx={{ display: "block" }}>
                          {investment && investment.accountingTreatment !== "INVESTMENT" && investment.accountingTreatment ? "Premium" : "Contribution"} · {formatDate(payment.dueDate)}
                        </Typography>
                        {paymentPeriod === "current" ? (
                          <Typography component="span" variant="caption" sx={{ display: "block" }}>
                            Paid: {payment.paidAmount == null ? "Unavailable" : formatCurrency(payment.paidAmount)}
                            {" · "}Remaining: {payment.remainingAmount == null ? "Unavailable" : formatCurrency(payment.remainingAmount)}
                          </Typography>
                        ) : null}
                      </>
                    }
                    slotProps={{ primary: { sx: { fontWeight: 600, overflowWrap: "anywhere" } }, secondary: { component: "div" } }}
                  />
                  <Stack spacing={0.75} sx={{ alignItems: "flex-end", flexShrink: 0, pt: 0.5 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {payment.paidAmount == null && payment.amount === 0 ? "Unavailable" : formatCurrency(payment.amount)}
                    </Typography>
                    {paymentPeriod === "current" ? (
                      <Chip size="small" variant="outlined" label={status} color={status === "Paid" ? "success" : status === "Part-paid" ? "warning" : "default"} />
                    ) : null}
                  </Stack>
                </ListItem>
              );
            })}
          </List>
          </Stack>
        )}
      </AppDrawer>
    </Stack>
  );
}
