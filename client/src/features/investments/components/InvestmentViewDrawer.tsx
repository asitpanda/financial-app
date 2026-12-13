// @ts-nocheck
/** @typedef {import('../types/investment.types').InvestmentDrawerData} InvestmentDrawerData */
import React from "react";
import {
  Alert,
  Box,
  Chip,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Tab,
  Tabs,
  Typography,
  useTheme,
  alpha,
} from "@mui/material";
import {
  mdiCalendarBlankOutline,
  mdiCalendarClock,
  mdiCalendarEnd,
  mdiCalendarStart,
  mdiCash,
  mdiDeleteOutline,
  mdiPencilOutline,
  mdiPlus,
  mdiRepeat,
  mdiTrendingUp,
  mdiCheckCircle,
  mdiAlert,
  mdiArrowRight,
  mdiBank,
} from "@mdi/js";
import Icon from "@mdi/react";
import dayjs from "dayjs";
import AppDrawer from "../../../components/drawers/AppDrawer";
import AppButton from "../../../components/common/AppButton";
import ConfirmDialog from "../../../components/dialogs/ConfirmDialog";
import {
  EmptyState,
  SectionCard,
  StatusChip,
} from "../../../components/common";
import DataTable from "../../../components/common/DataTable";
import RecordValuationModal from "./RecordValuationModal";
import RecordInvestmentActivityModal from "./RecordInvestmentActivityModal";
import { useUpdateInvestment } from "../hooks/useInvestments";
import {
  useUpdateInvestmentContributionPlan,
  useDeleteInvestmentEvent,
} from "../hooks/useContributionPlans";
import { useDeleteInvestmentSnapshot } from "../hooks/useInvestmentSnapshots";
import {
  useInvestmentBenefitsByInvestment,
  useDeleteInvestmentBenefit,
} from "../hooks/useInvestmentBenefits";
import { INVESTMENT_EVENT_TYPES } from "../../../types/investmentEventTypes";
import { useNotificationStore } from "../../../store/notificationStore";
import { getRuntimeErrorMessage } from "../../../utils/errorMessage";
import {
  getInvestmentCategoryLabel,
  getInvestmentStatusTone,
} from "../../../utils/investmentHelpers";
import {
  CHART_TOOLTIP_COLORS,
  INVESTMENT_CHART_SERIES_COLORS,
  getProfitLossTooltipHexColor,
  getProfitLossMuiColor,
} from "../../../colors";
import { getCadenceLabel } from "../../../utils/investmentHelpers";

import { useCurrencyFormatter } from '../../../utils/currency';
import { useDateFormatter } from '../../../utils/date';

const DRAWER_TABS = [
  "overview",
  "contribution",
  "valuation",
  "benefits",
  "details",
];
const PERIOD_OPTIONS = ["3M", "6M", "1Y", "ALL"];
const CONTRIBUTION_FILTER_OPTIONS = [
  "all",
  "contributions",
  "withdrawals",
  "other",
];

function formatCodeLabel(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatValueOrDash(value, formatter) {
  if (value == null || value === "") {
    return "—";
  }

  return formatter ? formatter(value) : value;
}

function getContributionEventLabel(eventType) {
  switch (eventType) {
    case INVESTMENT_EVENT_TYPES.CONTRIBUTION:
      return "Contribution";
    case INVESTMENT_EVENT_TYPES.PREMIUM:
      return "Premium";
    case INVESTMENT_EVENT_TYPES.OPENING_BALANCE:
      return "Opening Balance";
    case INVESTMENT_EVENT_TYPES.OPENING_INCOME_CREDIT:
      return "Opening Income";
    case INVESTMENT_EVENT_TYPES.INCOME_CREDIT:
      return "Income Credit";
    case INVESTMENT_EVENT_TYPES.WITHDRAWAL_PRINCIPAL:
      return "Principal Withdrawal";
    default:
      return formatCodeLabel(eventType || "Activity");
  }
}

function getContributionAmount(event) {
  const amount = Number(event?.amount || event?.netAmount || 0);
  return event?.eventType === INVESTMENT_EVENT_TYPES.WITHDRAWAL_PRINCIPAL
    ? -Math.abs(amount)
    : amount;
}

function getContributionSourceLabel(event) {
  if (event?.recurringPlanId != null) {
    return "Recurring Plan";
  }

  if (event?.eventSource) {
    return formatCodeLabel(event.eventSource);
  }

  return "Manual";
}

function getContributionCadenceLabel(plan) {
  if (!plan) return "—";
  return getCadenceLabel(plan.cadenceUnit, plan.cadenceInterval);
}

function isContributionLike(eventType) {
  return [
    INVESTMENT_EVENT_TYPES.CONTRIBUTION,
    INVESTMENT_EVENT_TYPES.PREMIUM,
    INVESTMENT_EVENT_TYPES.OPENING_BALANCE,
    INVESTMENT_EVENT_TYPES.OPENING_INCOME_CREDIT,
    INVESTMENT_EVENT_TYPES.INCOME_CREDIT,
  ].includes(eventType);
}

function isWithdrawalLike(eventType) {
  return eventType === INVESTMENT_EVENT_TYPES.WITHDRAWAL_PRINCIPAL;
}

function getStatusChipColor(statusLabel) {
  const normalized = String(statusLabel || "").toLowerCase();

  if (["confirmed", "active"].includes(normalized)) return "success";
  if (["pending", "expected"].includes(normalized)) return "warning";
  if (["failed", "cancelled", "skipped", "closed"].includes(normalized)) {
    return "default";
  }

  return "default";
}

function getPeriodStartDate(period, points) {
  if (period === "ALL" || points.length === 0) return null;

  const latestPoint = dayjs(points[points.length - 1]?.date);
  if (!latestPoint.isValid()) return null;

  if (period === "3M") return latestPoint.subtract(3, "month");
  if (period === "6M") return latestPoint.subtract(6, "month");
  if (period === "1Y") return latestPoint.subtract(1, "year");
  return null;
}

function SectionBlock({ title, helperText, action, children, grow = false }) {
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        minHeight: grow ? 0 : "auto",
        flex: grow ? 1 : "initial",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 2,
          mb: 1.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 700, letterSpacing: 0.1 }}
          >
            {title}
          </Typography>
          {helperText ? (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.25 }}
            >
              {helperText}
            </Typography>
          ) : null}
        </Box>
        {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
      </Box>
      {children}
    </Box>
  );
}

const tableCellCenterSx = {
  display: "flex",
  alignItems: "center",
  height: "100%",
  width: "100%",
};

function InvestmentPerformanceChart({ points, formatValue }) {
  const formatDate = useDateFormatter("—");
  const theme = useTheme();
  const [hoveredIndex, setHoveredIndex] = React.useState(null);

  if (points.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ textAlign: "center", py: 3 }}>
        No historical performance data available yet
      </Typography>
    );
  }

  const chartData = points.map((point) => ({
    ...point,
    label: dayjs(point.date).format("MMM YY"),
  }));
  const maxValue = Math.max(
    ...chartData.map((item) => Math.max(item.currentValue, item.investedValue)),
  );
  const minValue = Math.min(
    ...chartData.map((item) => Math.min(item.currentValue, item.investedValue)),
    0,
  );
  const range = maxValue - minValue;
  const padding = { top: 18, right: 24, bottom: 34, left: 70 };
  const dataPointWidth = (() => {
    if (chartData.length > 200) return 8;
    if (chartData.length > 120) return 10;
    if (chartData.length > 60) return 12;
    if (chartData.length > 24) return 15;
    return 22;
  })();
  const chartWidth = Math.max(620, chartData.length * dataPointWidth);
  const chartHeight = 236;
  const plotWidth = chartWidth - padding.left - padding.right;
  const plotHeight = chartHeight - padding.top - padding.bottom;

  const plottedPoints = chartData.map((item, idx) => {
    const x =
      padding.left + (idx / Math.max(chartData.length - 1, 1)) * plotWidth;
    const yInvestedValue =
      padding.top +
      plotHeight -
      ((item.investedValue - minValue) / Math.max(range, 1)) * plotHeight;
    const yCurrentValue =
      padding.top +
      plotHeight -
      ((item.currentValue - minValue) / Math.max(range, 1)) * plotHeight;
    return { x, yInvestedValue, yCurrentValue, ...item };
  });

  const dotFrequency = Math.max(1, Math.ceil(chartData.length / 25));
  const showDots = plottedPoints.map(
    (_, idx) => idx % dotFrequency === 0 || idx === plottedPoints.length - 1,
  );
  const currentLine = plottedPoints
    .map(
      (point, idx) =>
        `${idx === 0 ? "M" : "L"} ${point.x} ${point.yCurrentValue}`,
    )
    .join(" ");
  const investedLine = plottedPoints
    .map(
      (point, idx) =>
        `${idx === 0 ? "M" : "L"} ${point.x} ${point.yInvestedValue}`,
    )
    .join(" ");

  return (
    <Box
      sx={{
        width: "100%",
        overflow: "hidden",
        px: 0,
        py: 0.5,
        borderRadius: 2,
        bgcolor: "action.hover",
      }}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        preserveAspectRatio="none"
        style={{ display: "block" }}
      >
        <line
          x1={padding.left}
          y1={padding.top}
          x2={padding.left}
          y2={chartHeight - padding.bottom}
          stroke={theme.palette.action.disabled}
          strokeWidth="1"
        />
        <line
          x1={padding.left}
          y1={chartHeight - padding.bottom}
          x2={chartWidth - padding.right}
          y2={chartHeight - padding.bottom}
          stroke={theme.palette.action.disabled}
          strokeWidth="1"
        />

        {Array.from({ length: 5 }).map((_, idx) => {
          const ratio = idx / 4;
          const y = padding.top + plotHeight - ratio * plotHeight;
          const value = minValue + ratio * range;
          return (
            <g key={`grid-${idx}`}>
              <line
                x1={padding.left}
                y1={y}
                x2={chartWidth - padding.right}
                y2={y}
                stroke={theme.palette.divider}
                strokeWidth="1"
                strokeDasharray="2,2"
              />
              <text
                x={padding.left - 8}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                style={{ fontSize: 12, fill: theme.palette.text.secondary }}
              >
                {formatValue(value)}
              </text>
            </g>
          );
        })}

        {plottedPoints.map((point, idx) => {
          const labelFrequency = Math.max(1, Math.ceil(chartData.length / 10));
          if (idx % labelFrequency !== 0 && idx !== plottedPoints.length - 1) {
            return null;
          }

          return (
            <text
              key={`label-${idx}`}
              x={point.x}
              y={chartHeight - padding.bottom + 15}
              textAnchor="middle"
              style={{
                fontSize: chartData.length > 100 ? 9 : 10,
                fill: theme.palette.text.secondary,
              }}
            >
              {point.label}
            </text>
          );
        })}

        <path
          d={investedLine}
          fill="none"
          stroke={INVESTMENT_CHART_SERIES_COLORS.investedHex}
          strokeWidth="2"
        />
        <path
          d={currentLine}
          fill="none"
          stroke={INVESTMENT_CHART_SERIES_COLORS.investedAltHex}
          strokeWidth="2.5"
        />

        {plottedPoints.map((point, pointIdx) => {
          const tooltipWidth = 200;
          const tooltipHeight = 96;
          let tooltipX = point.x - tooltipWidth / 2;
          let tooltipY = point.yCurrentValue - tooltipHeight - 10;

          if (tooltipX < padding.left) tooltipX = padding.left + 5;
          if (tooltipX + tooltipWidth > chartWidth - padding.right) {
            tooltipX = chartWidth - padding.right - tooltipWidth - 5;
          }
          if (tooltipY < padding.top) tooltipY = point.yCurrentValue + 10;

          return (
            <g key={`point-${pointIdx}`}>
              {showDots[pointIdx] ? (
                <>
                  <circle
                    cx={point.x}
                    cy={point.yCurrentValue}
                    r={hoveredIndex === pointIdx ? 5 : 3}
                    fill={INVESTMENT_CHART_SERIES_COLORS.investedAltHex}
                    opacity={hoveredIndex === pointIdx ? 1 : 0.7}
                    style={{ cursor: "pointer", transition: "all 0.15s" }}
                    onMouseEnter={() => setHoveredIndex(pointIdx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                  <circle
                    cx={point.x}
                    cy={point.yInvestedValue}
                    r={hoveredIndex === pointIdx ? 4.5 : 2.5}
                    fill={INVESTMENT_CHART_SERIES_COLORS.investedHex}
                    opacity={hoveredIndex === pointIdx ? 1 : 0.6}
                    style={{ cursor: "pointer", transition: "all 0.15s" }}
                    onMouseEnter={() => setHoveredIndex(pointIdx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                </>
              ) : null}

              {hoveredIndex === pointIdx ? (
                <g>
                  <rect
                    x={tooltipX}
                    y={tooltipY}
                    width={tooltipWidth}
                    height={tooltipHeight}
                    rx="6"
                    fill={CHART_TOOLTIP_COLORS.backgroundHex}
                    stroke={CHART_TOOLTIP_COLORS.borderHex}
                    opacity="0.98"
                  />
                  <text
                    x={tooltipX + tooltipWidth / 2}
                    y={tooltipY + 15}
                    textAnchor="middle"
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      fill: CHART_TOOLTIP_COLORS.titleHex,
                    }}
                  >
                    {formatDate(point.date)}
                  </text>
                  <text
                    x={tooltipX + 10}
                    y={tooltipY + 42}
                    style={{
                      fontSize: 12,
                      fill: CHART_TOOLTIP_COLORS.labelHex,
                      fontWeight: 600,
                    }}
                  >
                    Current Value
                  </text>
                  <text
                    x={tooltipX + tooltipWidth - 10}
                    y={tooltipY + 42}
                    textAnchor="end"
                    style={{
                      fontSize: 12,
                      fill: CHART_TOOLTIP_COLORS.currentValueHex,
                      fontWeight: 700,
                    }}
                  >
                    {formatValue(point.currentValue)}
                  </text>
                  <text
                    x={tooltipX + 10}
                    y={tooltipY + 58}
                    style={{
                      fontSize: 12,
                      fill: CHART_TOOLTIP_COLORS.labelHex,
                      fontWeight: 600,
                    }}
                  >
                    Total Invested
                  </text>
                  <text
                    x={tooltipX + tooltipWidth - 10}
                    y={tooltipY + 58}
                    textAnchor="end"
                    style={{
                      fontSize: 12,
                      fill: CHART_TOOLTIP_COLORS.investedHex,
                      fontWeight: 700,
                    }}
                  >
                    {formatValue(point.investedValue)}
                  </text>
                  <text
                    x={tooltipX + 10}
                    y={tooltipY + 74}
                    style={{
                      fontSize: 12,
                      fill: CHART_TOOLTIP_COLORS.labelHex,
                      fontWeight: 600,
                    }}
                  >
                    Return
                  </text>
                  <text
                    x={tooltipX + tooltipWidth - 10}
                    y={tooltipY + 74}
                    textAnchor="end"
                    style={{
                      fontSize: 12,
                      fill: getProfitLossTooltipHexColor(
                        point.gainLossValue,
                        "gain",
                      ),
                      fontWeight: 700,
                    }}
                  >
                    {point.gainLossValue >= 0 ? "+" : ""}
                    {formatValue(point.gainLossValue)} (
                    {point.gainLossPercentage >= 0 ? "+" : ""}
                    {point.gainLossPercentage.toFixed(2)}%)
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>
    </Box>
  );
}

export default InvestmentViewDrawer;

/**
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   investment: InvestmentDrawerData | null,
 *   accounts?: unknown[],
 *   taxonomyNodes?: unknown[],
 *   onEdit?: (investment: InvestmentDrawerData) => void,
 * }} props
 */
export function InvestmentViewDrawer({
  open,
  onClose,
  investment,
  accounts = [],
  taxonomyNodes = [],
  onEdit,
  onRecordActivity,
  onEditActivity,
  eventsLoading = false,
  eventsError = null,
  snapshotsLoading = false,
  snapshotsError = null,
  performanceLoading = false,
  performanceError = null,
  onRetryHistory,
  portfolioValuation = false,
}) {
  const formatCurrencyAmount = useCurrencyFormatter();
  const formatInvestmentDate = useDateFormatter("Not set");
  const formatDateOrDash = useDateFormatter("—");
  const formatInvestmentCurrency = (value) => formatCurrencyAmount(value, investment?.currency || 'INR', { minimumFractionDigits: undefined, maximumFractionDigits: undefined });
  const theme = useTheme();
  const [activeTab, setActiveTab] = React.useState("overview");
  const [contributionFilter, setContributionFilter] = React.useState("all");
  const [contributionStatusFilter, setContributionStatusFilter] =
    React.useState("all");
  const [contributionSourceFilter, setContributionSourceFilter] =
    React.useState("all");
  const [valuationPeriod, setValuationPeriod] = React.useState("ALL");
  const [recordValuationOpen, setRecordValuationOpen] = React.useState(false);
  const [selectedSnapshot, setSelectedSnapshot] = React.useState(null);
  const [deleteSnapshotTarget, setDeleteSnapshotTarget] = React.useState(null);
  const [deleteEventTarget, setDeleteEventTarget] = React.useState(null);
  const [snapshotActionLoading, setSnapshotActionLoading] =
    React.useState(false);
  const [eventActionLoading, setEventActionLoading] = React.useState(false);
  const [planActionLoading, setPlanActionLoading] = React.useState(false);
  const [investmentStatusLoading, setInvestmentStatusLoading] =
    React.useState(false);
  const [pendingInvestmentStatus, setPendingInvestmentStatus] =
    React.useState(null);
  const [pendingPlanStatus, setPendingPlanStatus] = React.useState(null);
  const [planActionError, setPlanActionError] = React.useState("");
  const [deleteBenefitTarget, setDeleteBenefitTarget] = React.useState(null);
  const [activityModalState, setActivityModalState] = React.useState(null);
  const [benefitActionLoading, setBenefitActionLoading] = React.useState(false);
  const isClosed = String(investment?.status || "").toLowerCase() === "closed";
  const pushNotification = useNotificationStore(
    (state) => state.pushNotification,
  );
  const updateInvestmentMutation = useUpdateInvestment();
  const updateContributionPlanMutation = useUpdateInvestmentContributionPlan();
  const deleteSnapshotMutation = useDeleteInvestmentSnapshot();
  const deleteEventMutation = useDeleteInvestmentEvent();
  const benefitsQuery = useInvestmentBenefitsByInvestment(
    investment?.id,
    Boolean(open && investment?.id),
  );
  const deleteBenefitMutation = useDeleteInvestmentBenefit();

  React.useEffect(() => {
    if (!open) return;
    setPlanActionError("");
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    setActiveTab("overview");
    setContributionFilter("all");
    setContributionStatusFilter("all");
    setContributionSourceFilter("all");
    setValuationPeriod("ALL");
  }, [open, investment?.id]);

  const handleOpenCreateSnapshot = () => {
    if (isClosed) return;
    setSelectedSnapshot(null);
    setRecordValuationOpen(true);
  };

  const handleOpenEditSnapshot = (snapshot) => {
    if (isClosed) return;
    setSelectedSnapshot(snapshot);
    setRecordValuationOpen(true);
  };

  const handleCloseSnapshotModal = () => {
    setRecordValuationOpen(false);
    setSelectedSnapshot(null);
  };

  const footer = (
    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1.5 }}>
      <AppButton variant="outlined" onClick={onClose} sx={{ minWidth: 120 }}>
        Close
      </AppButton>
      {investment ? (
        !isClosed ? (
          <AppButton
            variant="contained"
            onClick={() => onEdit?.(investment)}
            sx={{ minWidth: 160 }}
          >
            Edit Investment
          </AppButton>
        ) : null
      ) : null}
    </Box>
  );

  const handlePlanUpdate = async (payload, successMessage) => {
    if (isClosed) return;
    const planId = investment?.activeContributionPlan?.id;
    if (!investment?.id || !planId) return;

    setPlanActionLoading(true);
    setPlanActionError("");
    try {
      await updateContributionPlanMutation.mutateAsync({
        investmentId: investment.id,
        planId,
        payload,
      });
      pushNotification({
        type: "success",
        message: successMessage,
      });
    } catch (error) {
      const message = getRuntimeErrorMessage(
        error,
        "Failed to update recurring plan",
      );
      setPlanActionError(message);
      pushNotification({
        type: "error",
        message,
      });
    } finally {
      setPlanActionLoading(false);
    }
  };

  const handleInvestmentStatusChange = async (newStatus) => {
    if (!investment?.id || newStatus === investment.status) return;

    if (newStatus === "closed") {
      setPendingInvestmentStatus(null);
      setActivityModalState({ closeMode: true });
      return;
    }

    setInvestmentStatusLoading(true);
    try {
      await updateInvestmentMutation.mutateAsync({
        id: investment.id,
        data: { status: newStatus },
      });
      const successMsg =
        newStatus === "matured"
          ? "Investment status updated to Matured. Attached contribution plan paused."
          : newStatus === "closed"
            ? "Investment status updated to Closed. Attached contribution plan paused."
            : "Investment status updated to Active.";
      pushNotification({
        type: "success",
        message: successMsg,
      });
    } catch (error) {
      pushNotification({
        type: "error",
        message: getRuntimeErrorMessage(
          error,
          "Failed to update investment status",
        ),
      });
    } finally {
      setInvestmentStatusLoading(false);
    }
  };

  const handleConfirmInvestmentStatusChange = async () => {
    if (!pendingInvestmentStatus) return;
    const targetStatus = pendingInvestmentStatus;
    setPendingInvestmentStatus(null);
    await handleInvestmentStatusChange(targetStatus);
  };

  const handleConfirmPlanStatusChange = async () => {
    if (!pendingPlanStatus) return;
    const targetStatus = pendingPlanStatus;
    setPendingPlanStatus(null);
    await handlePlanUpdate(
      { status: targetStatus },
      `Recurring plan status updated to ${formatCodeLabel(targetStatus)}`,
    );
  };

  const handleDeleteSnapshot = async () => {
    if (!deleteSnapshotTarget?.id || !investment?.id) return;

    setSnapshotActionLoading(true);
    try {
      await deleteSnapshotMutation.mutateAsync({
        snapshotId: deleteSnapshotTarget.id,
        investmentId: investment.id,
      });
      pushNotification({
        type: "success",
        message: `Deleted valuation for ${formatInvestmentDate(deleteSnapshotTarget.snapshotDate)}`,
      });
      setDeleteSnapshotTarget(null);
    } catch (error) {
      pushNotification({
        type: "error",
        message: getRuntimeErrorMessage(error, "Failed to delete valuation"),
      });
    } finally {
      setSnapshotActionLoading(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteEventTarget?.id || !investment?.id) return;

    setEventActionLoading(true);
    try {
      await deleteEventMutation.mutateAsync({
        investmentId: investment.id,
        eventId: deleteEventTarget.id,
      });
      pushNotification({
        type: "success",
        message: `Deleted ${getContributionEventLabel(deleteEventTarget.eventType).toLowerCase()} from ${formatInvestmentDate(deleteEventTarget.eventDate)}`,
      });
      setDeleteEventTarget(null);
    } catch (error) {
      pushNotification({
        type: "error",
        message: getRuntimeErrorMessage(error, "Failed to delete activity"),
      });
    } finally {
      setEventActionLoading(false);
    }
  };

  const valuationSnapshots = React.useMemo(() => {
    if (!Array.isArray(investment?.valuationSnapshots)) {
      return [];
    }

    return [...investment.valuationSnapshots].sort(
      (left, right) =>
        new Date(right.snapshotDate).getTime() -
        new Date(left.snapshotDate).getTime(),
    );
  }, [investment?.valuationSnapshots]);

  const activityEvents = React.useMemo(() => {
    if (!Array.isArray(investment?.investmentEvents)) {
      return [];
    }

    return [...investment.investmentEvents].sort((left, right) => {
      const leftDate = new Date(left.eventDate || left.dueDate || 0).getTime();
      const rightDate = new Date(
        right.eventDate || right.dueDate || 0,
      ).getTime();
      return rightDate - leftDate;
    });
  }, [investment?.investmentEvents]);

  const performanceHistoryData = React.useMemo(() => {
    const base = Array.isArray(investment?.performanceHistory)
      ? investment.performanceHistory
      : [];
    const sorted = [...base].sort(
      (left, right) =>
        new Date(left.date).getTime() - new Date(right.date).getTime(),
    );
    const periodStart = getPeriodStartDate(valuationPeriod, sorted);

    if (!periodStart) {
      return sorted;
    }

    const filtered = sorted.filter(
      (point) =>
        dayjs(point.date).isAfter(periodStart) ||
        dayjs(point.date).isSame(periodStart, "day"),
    );
    return filtered.length > 1 ? filtered : sorted;
  }, [investment?.performanceHistory, valuationPeriod]);

  const latestSnapshot =
    valuationSnapshots[0] ?? investment?.latestSnapshot ?? null;
  const effectiveCurrentValue = Number(
    investment?.currentValue ?? investment?.totalInvested ?? 0,
  );
  const effectiveTotalInvested = Number(portfolioValuation ? investment?.totalContributed ?? investment?.totalInvested ?? 0 : investment?.totalInvested ?? 0);
  const isClosedInvestment =
    String(investment?.status || '').trim().toLowerCase() === 'closed';
  const totalReturnValue = portfolioValuation ? investment?.gainLossAmount ?? null : isClosedInvestment && investment?.realizedProfitLoss != null
    ? Number(investment.realizedProfitLoss)
    : effectiveCurrentValue - effectiveTotalInvested;
  const totalReturnPercentage =
    portfolioValuation ? investment?.gainLossPercentage ?? null : isClosedInvestment && investment?.realizedProfitLossPercentage != null
      ? Number(investment.realizedProfitLossPercentage)
      : effectiveTotalInvested > 0
      ? (totalReturnValue / effectiveTotalInvested) * 100
      : 0;
  const totalReturnColor = getProfitLossMuiColor(totalReturnValue, "gain");
  const categoryLabel = getInvestmentCategoryLabel(
    investment?.category || investment?.assetCategory,
    taxonomyNodes,
  );
  const institutionLabel =
    investment?.institution || investment?.institutionName || "—";
  const sourceAccount = React.useMemo(
    () =>
      accounts.find(
        (account) => String(account?.id) === String(investment?.accountId),
      ),
    [accounts, investment?.accountId],
  );
  const sourceAccountLabel = sourceAccount
    ? sourceAccount.displayName || sourceAccount.name
    : investment?.accountId
      ? `Account #${investment.accountId}`
      : "Not configured";
  const sourceAccountDetail = sourceAccount
    ? [sourceAccount.institutionName, sourceAccount.accountNumberMasked]
        .filter(Boolean)
        .join(" · ")
    : investment?.accountId
      ? "Linked account details unavailable"
      : "Choose an account for contribution tracking";
  const configuredBenefit = (benefitsQuery.data || []).find(
    (benefit) => benefit.destinationAccountId != null,
  );
  const benefitDestinationAccount = configuredBenefit
    ? accounts.find(
        (account) =>
          String(account?.id) ===
          String(configuredBenefit.destinationAccountId),
      )
    : sourceAccount;
  const benefitDestinationLabel = benefitDestinationAccount
    ? benefitDestinationAccount.displayName || benefitDestinationAccount.name
    : sourceAccountLabel;
  const benefitDestinationDetail = benefitDestinationAccount
    ? [
        benefitDestinationAccount.institutionName,
        benefitDestinationAccount.accountNumberMasked,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Defaults to the contribution account";
  const holdingMode = investment?.contributionMode
    ? formatCodeLabel(investment.contributionMode)
    : "—";
  const accountingTreatment = investment?.accountingTreatment || "INVESTMENT";
  const isInsuranceSavings = accountingTreatment === "INSURANCE_SAVINGS";
  const sourceLabel = investment?.currentValueSource
    ? formatCodeLabel(investment.currentValueSource)
    : "—";
  const statusOptions = React.useMemo(() => {
    const uniqueStatuses = Array.from(
      new Set(
        activityEvents
          .map((event) => String(event.status || "recorded").toLowerCase())
          .filter(Boolean),
      ),
    );
    return ["all", ...uniqueStatuses];
  }, [activityEvents]);

  const sourceOptions = React.useMemo(() => {
    const sources = Array.from(
      new Set(activityEvents.map((e) => getContributionSourceLabel(e))),
    );
    return ["all", ...sources];
  }, [activityEvents]);

  const contributionFilterCounts = React.useMemo(
    () => ({
      all: activityEvents.length,
      contributions: activityEvents.filter((e) =>
        isContributionLike(e.eventType),
      ).length,
      withdrawals: activityEvents.filter((e) => isWithdrawalLike(e.eventType))
        .length,
      other: activityEvents.filter(
        (e) =>
          !isContributionLike(e.eventType) && !isWithdrawalLike(e.eventType),
      ).length,
    }),
    [activityEvents],
  );

  const filteredContributionEvents = React.useMemo(() => {
    return activityEvents.filter((event) => {
      const eventStatus = String(event.status || "recorded").toLowerCase();
      const eventSource = getContributionSourceLabel(event);

      if (
        contributionFilter === "contributions" &&
        !isContributionLike(event.eventType)
      )
        return false;
      if (
        contributionFilter === "withdrawals" &&
        !isWithdrawalLike(event.eventType)
      )
        return false;
      if (
        contributionFilter === "other" &&
        (isContributionLike(event.eventType) ||
          isWithdrawalLike(event.eventType))
      )
        return false;
      if (
        contributionStatusFilter !== "all" &&
        eventStatus !== contributionStatusFilter
      )
        return false;
      if (
        contributionSourceFilter !== "all" &&
        eventSource !== contributionSourceFilter
      )
        return false;

      return true;
    });
  }, [
    activityEvents,
    contributionFilter,
    contributionStatusFilter,
    contributionSourceFilter,
  ]);

  const contributionRows = filteredContributionEvents.map((event) => {
    const signedAmount = getContributionAmount(event);
    const status = String(event.status || "recorded").toLowerCase();
    return {
      id: event.id,
      date: event.eventDate || event.dueDate,
      activity: getContributionEventLabel(event.eventType),
      amount: signedAmount,
      status,
      source: getContributionSourceLabel(event),
      notes: event.notes || "—",
      linkedTransactionId: event.linkedTransactionId,
      dueDate: event.dueDate,
      event,
    };
  });

  const contributionColumns = [
    {
      field: "date",
      headerName: "Date",
      flex: 1.05,
      minWidth: 132,
      renderCell: ({ row }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {formatDateOrDash(row.date)}
          </Typography>
        </Box>
      ),
    },
    {
      field: "activity",
      headerName: "Contribution",
      flex: 1.2,
      minWidth: 160,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2">{value}</Typography>
        </Box>
      ),
    },
    {
      field: "amount",
      headerName: "Amount",
      flex: 0.9,
      minWidth: 130,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography
            variant="body2"
            sx={{
              fontWeight: 700,
              color: getProfitLossMuiColor(value, "gain"),
            }}
          >
            {value >= 0 ? "+" : ""}
            {formatInvestmentCurrency(value)}
          </Typography>
        </Box>
      ),
    },
    {
      field: "status",
      headerName: "Status",
      flex: 0.9,
      minWidth: 120,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Chip
            size="small"
            label={formatCodeLabel(value)}
            color={getStatusChipColor(value)}
            sx={{ fontWeight: 600 }}
          />
        </Box>
      ),
    },
    {
      field: "source",
      headerName: "Source",
      flex: 1,
      minWidth: 140,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2">{value}</Typography>
        </Box>
      ),
    },
    {
      field: "linkedTransactionId",
      headerName: "Linked Transaction",
      flex: 1,
      minWidth: 160,
      renderCell: ({ value }) =>
        value ? (
          <Box sx={tableCellCenterSx}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, color: "primary.main" }}
            >
              TXN-{value}
            </Typography>
          </Box>
        ) : (
          <Box sx={tableCellCenterSx}>
            <Typography variant="body2" color="text.secondary">
              —
            </Typography>
          </Box>
        ),
    },
    {
      field: "dueDate",
      headerName: "Due Date",
      flex: 1,
      minWidth: 130,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {formatDateOrDash(value)}
          </Typography>
        </Box>
      ),
    },
    {
      field: "notes",
      headerName: "Notes",
      flex: 1.4,
      minWidth: 190,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2">{value}</Typography>
        </Box>
      ),
    },
    {
      field: "actions",
      headerName: "Actions",
      sortable: false,
      filterable: false,
      align: "right",
      headerAlign: "right",
      minWidth: 116,
      renderCell: ({ row }) => {
        const editableEventTypes = [
          INVESTMENT_EVENT_TYPES.CONTRIBUTION,
          INVESTMENT_EVENT_TYPES.PREMIUM,
          INVESTMENT_EVENT_TYPES.WITHDRAWAL_PRINCIPAL,
          INVESTMENT_EVENT_TYPES.OPENING_BALANCE,
          INVESTMENT_EVENT_TYPES.INCOME_CREDIT,
          INVESTMENT_EVENT_TYPES.OPENING_INCOME_CREDIT,
        ];
        const isEditable =
          !isClosed &&
          !row.event?.linkedBenefitId &&
          editableEventTypes.includes(row.event?.eventType);

        if (!isEditable) {
          return (
            <Box sx={tableCellCenterSx}>
              <Typography variant="caption" color="text.secondary">
                —
              </Typography>
            </Box>
          );
        }

        return (
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            <IconButton
              size="small"
              onClick={() => onEditActivity?.(investment, row.event)}
              aria-label={`Edit activity on ${formatInvestmentDate(row.date)}`}
            >
              <Icon path={mdiPencilOutline} size={0.8} />
            </IconButton>
            <IconButton
              size="small"
              color="error"
              onClick={() => setDeleteEventTarget(row.event)}
              aria-label={`Delete activity on ${formatInvestmentDate(row.date)}`}
            >
              <Icon path={mdiDeleteOutline} size={0.8} />
            </IconButton>
          </Box>
        );
      },
    },
  ];

  const valuationRows = valuationSnapshots.map((snapshot) => ({
    id: snapshot.id,
    snapshotDate: snapshot.snapshotDate,
    marketValue: snapshot.marketValue,
    units: snapshot.units,
    price: snapshot.price,
    source: snapshot.source,
    snapshot,
  }));

  const valuationColumns = [
    {
      field: "snapshotDate",
      headerName: "Valuation Date",
      flex: 1.05,
      minWidth: 150,
      renderCell: ({ row }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {formatDateOrDash(row.snapshotDate)}
          </Typography>
        </Box>
      ),
    },
    {
      field: "marketValue",
      headerName: "Market Value",
      flex: 1,
      minWidth: 150,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {formatInvestmentCurrency(value)}
          </Typography>
        </Box>
      ),
    },
    {
      field: "units",
      headerName: "Units",
      flex: 0.8,
      minWidth: 110,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2">{value ?? "—"}</Typography>
        </Box>
      ),
    },
    {
      field: "price",
      headerName: "Price",
      flex: 0.9,
      minWidth: 130,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Typography variant="body2">
            {value != null ? formatInvestmentCurrency(value) : "—"}
          </Typography>
        </Box>
      ),
    },
    {
      field: "source",
      headerName: "Source",
      flex: 0.9,
      minWidth: 130,
      renderCell: ({ value }) => (
        <Box sx={tableCellCenterSx}>
          <Chip
            size="small"
            variant="outlined"
            label={value ? formatCodeLabel(value) : "Manual"}
          />
        </Box>
      ),
    },
    {
      field: "actions",
      headerName: "Actions",
      sortable: false,
      filterable: false,
      align: "right",
      headerAlign: "right",
      minWidth: 116,
      renderCell: ({ row }) => (
        isClosed ? (
          <Box sx={tableCellCenterSx}>
            <Typography variant="caption" color="text.secondary">
              —
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            <IconButton
              size="small"
              onClick={() => handleOpenEditSnapshot(row.snapshot)}
              aria-label={`Edit valuation on ${formatInvestmentDate(row.snapshotDate)}`}
            >
              <Icon path={mdiPencilOutline} size={0.8} />
            </IconButton>
            <IconButton
              size="small"
              color="error"
              onClick={() => setDeleteSnapshotTarget(row.snapshot)}
              aria-label={`Delete valuation on ${formatInvestmentDate(row.snapshotDate)}`}
            >
              <Icon path={mdiDeleteOutline} size={0.8} />
            </IconButton>
          </Box>
        )
      ),
    },
  ];

  const renderOverviewTab = () => {
    const planStatus = formatCodeLabel(
      investment?.activeContributionPlan?.status || "active",
    );
    const planStatusNormalized = String(
      investment?.activeContributionPlan?.status || "active",
    ).toLowerCase();
    const latestValuationAmount = latestSnapshot
      ? formatInvestmentCurrency(
          latestSnapshot.marketValue ?? effectiveCurrentValue,
        )
      : "—";
    const contributionHeadlineAmount = investment?.activeContributionPlan
      ? formatInvestmentCurrency(investment.activeContributionPlan.amount)
      : "—";
    const contributionHeadlineCadence = investment?.activeContributionPlan
      ? (() => {
          const interval = Number(
            investment.activeContributionPlan.cadenceInterval || 1,
          );
          const unit = String(
            investment.activeContributionPlan.cadenceUnit || "",
          ).toLowerCase();
          if (!unit) return "period";
          return interval > 1 ? `${interval} ${unit}` : unit;
        })()
      : "period";

    const atGlanceItems = [
      { label: "Institution", value: institutionLabel },
      { label: "Start Date", value: formatDateOrDash(investment?.startDate) },
      { label: "Holding Mode", value: holdingMode },
      { label: "Asset Category", value: categoryLabel || "—" },
      {
        label: isInsuranceSavings ? "Policy Term End Date" : "Maturity Date",
        value: formatDateOrDash(investment?.maturityDate),
      },
      {
        label: "Reference Number",
        value: formatValueOrDash(investment?.referenceNumber),
      },
      {
        label: "Asset Type",
        value: investment?.type || investment?.assetType || "—",
      },
      {
        label: "Insurance Cover",
        value: formatValueOrDash(
          investment?.insuranceCover,
          formatInvestmentCurrency,
        ),
      },
      {
        label: "Accounting Treatment",
        value: formatCodeLabel(accountingTreatment),
      },
    ];
    const atGlanceColumns = [
      [atGlanceItems[0], atGlanceItems[3], atGlanceItems[6]],
      [atGlanceItems[1], atGlanceItems[4], atGlanceItems[7]],
      [atGlanceItems[2], atGlanceItems[5], atGlanceItems[8]],
    ];

    return (
      <Stack spacing={2} sx={{ pb: 0.5 }}>
        <SectionCard height="auto"
          title="At a glance"
          action={
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 600 }}
              >
                Status:
              </Typography>
              <Select
                size="small"
                value={
                  pendingInvestmentStatus || investment?.status || "active"
                }
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  if (nextStatus === "closed") {
                    handleInvestmentStatusChange(nextStatus);
                    return;
                  }
                  setPendingInvestmentStatus(nextStatus);
                }}
                disabled={investmentStatusLoading || isClosed}
                aria-label="Investment Status"
                sx={{
                  height: 32,
                  minWidth: 110,
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  borderRadius: "8px",
                  bgcolor:
                    (pendingInvestmentStatus || investment?.status) === "active"
                      ? alpha(theme.palette.success.main, 0.08)
                      : (pendingInvestmentStatus || investment?.status) ===
                          "matured"
                        ? alpha(theme.palette.warning.main, 0.08)
                        : theme.palette.action.hover,
                  color:
                    (pendingInvestmentStatus || investment?.status) === "active"
                      ? theme.palette.success.main
                      : (pendingInvestmentStatus || investment?.status) ===
                          "matured"
                        ? theme.palette.warning.main
                        : theme.palette.text.secondary,
                  "& .MuiOutlinedInput-notchedOutline": {
                    borderColor:
                      (pendingInvestmentStatus || investment?.status) ===
                      "active"
                        ? alpha(theme.palette.success.main, 0.3)
                        : (pendingInvestmentStatus || investment?.status) ===
                            "matured"
                          ? alpha(theme.palette.warning.main, 0.3)
                          : theme.palette.divider,
                  },
                  "& .MuiSelect-select": {
                    py: "4px",
                    pr: "28px !important",
                    pl: "10px",
                    display: "flex",
                    alignItems: "center",
                  },
                }}
              >
                {!isClosed ? <MenuItem value="active">Active</MenuItem> : null}
                {!isClosed ? <MenuItem value="matured">Matured</MenuItem> : null}
                <MenuItem value="closed">Closed</MenuItem>
              </Select>
            </Box>
          }
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                md: "repeat(3, minmax(0, 1fr))",
              },
              columnGap: 0,
            }}
          >
            {atGlanceColumns.map((columnItems, columnIndex) => (
              <Box
                key={`at-glance-column-${columnIndex}`}
                sx={(theme) => ({
                  minWidth: 0,
                  px: { xs: 0, md: 1.75 },
                  borderLeft:
                    columnIndex > 0
                      ? `1px solid ${theme.palette.divider}`
                      : "none",
                  [theme.breakpoints.down("md")]: {
                    borderLeft: "none",
                  },
                })}
              >
                <Stack spacing={1.2}>
                  {columnItems.map((item) => (
                    <Box
                      key={item.label}
                      sx={{
                        minWidth: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 1.25,
                      }}
                    >
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontWeight: 500,
                          lineHeight: 1.45,
                          letterSpacing: 0.1,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.label}
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 700,
                          lineHeight: 1.45,
                          color: "text.primary",
                          textAlign: "right",
                          minWidth: 0,
                          wordBreak: "break-word",
                        }}
                      >
                        {item.value}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              </Box>
            ))}
          </Box>
        </SectionCard>

        <SectionCard height="auto"
          title={
            <Box
              sx={{ display: "inline-flex", alignItems: "center", gap: 0.8 }}
            >
              <Icon path={mdiBank} size={0.8} color={theme.palette.success.main} />
              <Typography
                component="span"
                variant="subtitle1"
                sx={{ fontWeight: 700 }}
              >
                Money flow
              </Typography>
            </Box>
          }
          helperText="Keep the accounts involved in this investment visible at a glance."
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                sm: "minmax(0, 1fr) auto minmax(0, 1fr)",
              },
              alignItems: "center",
              gap: { xs: 1.25, sm: 1.5 },
            }}
          >
            <Box
              sx={{
                minWidth: 0,
                p: 1.5,
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 1,
                bgcolor: "action.hover",
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Contributions from
              </Typography>
              <Typography
                variant="body1"
                sx={{ mt: 0.5, fontWeight: 800, overflowWrap: "anywhere" }}
              >
                {sourceAccountLabel}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.25, overflowWrap: "anywhere" }}
              >
                {sourceAccountDetail}
              </Typography>
            </Box>

            <Icon path={mdiArrowRight} size={0.9} color={theme.palette.text.secondary} />

            <Box
              sx={{
                minWidth: 0,
                p: 1.5,
                border: "1px dashed",
                borderColor: "warning.main",
                borderRadius: 1,
                bgcolor: alpha(theme.palette.warning.main, 0.06),
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Benefits to
              </Typography>
              <Typography
                variant="body1"
                sx={{ mt: 0.5, fontWeight: 800, color: "warning.dark" }}
              >
                {benefitDestinationLabel}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.25 }}
              >
                {benefitDestinationDetail ||
                  "Uses the contribution account by default."}
              </Typography>
            </Box>
          </Box>
        </SectionCard>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
            gap: 2,
          }}
        >
          <SectionCard height="auto"
            title={
              <Box
                sx={{ display: "inline-flex", alignItems: "center", gap: 0.8 }}
              >
                <Icon
                  path={mdiCalendarBlankOutline}
                  size={0.8}
                  color={theme.palette.warning.main}
                />
                <Typography
                  component="span"
                  variant="subtitle1"
                  sx={{ fontWeight: 700 }}
                >
                  Contribution Plan
                </Typography>
              </Box>
            }
            action={
              investment?.activeContributionPlan ? (
                <Chip
                  size="small"
                  label={planStatus}
                  color={
                    planStatusNormalized === "active"
                      ? "success"
                      : planStatusNormalized === "paused"
                        ? "warning"
                        : "default"
                  }
                  variant="outlined"
                  sx={{ fontWeight: 700, height: 22 }}
                />
              ) : null
            }
          >
            {investment?.activeContributionPlan ? (
              <Stack spacing={1.2}>
                <Typography
                  variant="h5"
                  sx={{ fontWeight: 800, lineHeight: 1.2 }}
                >
                  {contributionHeadlineAmount}
                  <Typography
                    component="span"
                    sx={{
                      ml: 0.4,
                      fontWeight: 600,
                      fontSize: "0.68em",
                      color: "text.secondary",
                    }}
                  >
                    / {contributionHeadlineCadence}
                  </Typography>
                </Typography>

                <Box sx={{ display: "grid", rowGap: 0.8 }}>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Next due
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {formatDateOrDash(
                        investment.activeContributionPlan.nextDueDate,
                      )}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Start / Anchor date
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {formatDateOrDash(
                        investment.activeContributionPlan.anchorDate,
                      )}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      End date
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {formatDateOrDash(
                        investment.activeContributionPlan.endDate,
                      )}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Reminder
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      —
                    </Typography>
                  </Box>
                </Box>
              </Stack>
            ) : (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ fontWeight: 600 }}
              >
                Not configured
              </Typography>
            )}
          </SectionCard>

          <SectionCard height="auto"
            title={
              <Box
                sx={{ display: "inline-flex", alignItems: "center", gap: 0.8 }}
              >
                <Icon path={mdiTrendingUp} size={0.8} color={theme.palette.primary.main} />
                <Typography
                  component="span"
                  variant="subtitle1"
                  sx={{ fontWeight: 700 }}
                >
                  Latest Valuation
                </Typography>
              </Box>
            }
          >
            {latestSnapshot ? (
              <Stack spacing={1.2}>
                <Typography
                  variant="h5"
                  sx={{ fontWeight: 800, lineHeight: 1.2 }}
                >
                  {latestValuationAmount}
                </Typography>

                <Box sx={{ display: "grid", rowGap: 0.8 }}>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Valuation Date
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {formatDateOrDash(
                        latestSnapshot.snapshotDate ||
                          investment?.lastValuationAt,
                      )}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Source
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {latestSnapshot.source
                        ? formatCodeLabel(latestSnapshot.source)
                        : sourceLabel}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Units
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {formatValueOrDash(latestSnapshot.units)}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.25,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 500, letterSpacing: 0.1 }}
                    >
                      Price
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, textAlign: "right" }}
                    >
                      {latestSnapshot.price != null
                        ? formatInvestmentCurrency(latestSnapshot.price)
                        : "—"}
                    </Typography>
                  </Box>
                </Box>
              </Stack>
            ) : (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ fontWeight: 600 }}
              >
                No valuation history
              </Typography>
            )}
          </SectionCard>
        </Box>
      </Stack>
    );
  };

  const renderContributionTab = () => {
    const planStatusNormalized = String(
      investment?.activeContributionPlan?.status || "active",
    ).toLowerCase();
    const planStatusLabel = formatCodeLabel(
      investment?.activeContributionPlan?.status || "active",
    );
    const normalizedContributionMode = String(
      investment?.contributionMode || "",
    )
      .trim()
      .toUpperCase();
    const isRecurringContributionType =
      normalizedContributionMode === "RECURRING" ||
      Boolean(investment?.activeContributionPlan?.id);

    const filterOptions = [
      { key: "all", label: `All (${contributionFilterCounts.all})` },
      {
        key: "contributions",
        label: `Contributions (${contributionFilterCounts.contributions})`,
      },
      {
        key: "withdrawals",
        label: `Withdrawals (${contributionFilterCounts.withdrawals})`,
      },
      { key: "other", label: `Other (${contributionFilterCounts.other})` },
    ];

    return (
      <Stack spacing={0} sx={{ height: "100%", minHeight: 0 }}>
        {investment?.activeContributionPlan ? (
          <SectionCard height="auto"
            title={
              <Box
                sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}
              >
                Contribution Plan
                <Chip
                  size="small"
                  label={planStatusLabel}
                  color={
                    planStatusNormalized === "active"
                      ? "success"
                      : planStatusNormalized === "paused"
                        ? "warning"
                        : "default"
                  }
                  variant="outlined"
                  sx={{ fontWeight: 700, height: 22 }}
                />
              </Box>
            }
            action={
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                {isRecurringContributionType ? (
                  <Select
                    size="small"
                    value={pendingPlanStatus || planStatusNormalized}
                    onChange={(e) => setPendingPlanStatus(e.target.value)}
                    disabled={planActionLoading || isClosed}
                    aria-label="Recurring Plan Status"
                    sx={{
                      height: 32,
                      minWidth: 120,
                      fontSize: "0.8125rem",
                      fontWeight: 600,
                      borderRadius: "8px",
                      bgcolor:
                        (pendingPlanStatus || planStatusNormalized) === "active"
                          ? alpha(theme.palette.success.main, 0.08)
                          : (pendingPlanStatus || planStatusNormalized) ===
                              "paused"
                            ? alpha(theme.palette.warning.main, 0.08)
                            : theme.palette.action.hover,
                      color:
                        (pendingPlanStatus || planStatusNormalized) === "active"
                          ? theme.palette.success.main
                          : (pendingPlanStatus || planStatusNormalized) ===
                              "paused"
                            ? theme.palette.warning.main
                            : theme.palette.text.secondary,
                      "& .MuiOutlinedInput-notchedOutline": {
                        borderColor:
                          (pendingPlanStatus || planStatusNormalized) ===
                          "active"
                            ? alpha(theme.palette.success.main, 0.3)
                            : (pendingPlanStatus || planStatusNormalized) ===
                                "paused"
                              ? alpha(theme.palette.warning.main, 0.3)
                              : theme.palette.divider,
                      },
                      "& .MuiSelect-select": {
                        py: "4px",
                        pr: "28px !important",
                        pl: "10px",
                        display: "flex",
                        alignItems: "center",
                      },
                    }}
                  >
                    <MenuItem value="active">Active</MenuItem>
                    <MenuItem value="paused">Paused</MenuItem>
                    <MenuItem value="completed">Completed</MenuItem>
                    <MenuItem value="cancelled">Cancelled</MenuItem>
                  </Select>
                ) : null}
                {!isClosed && onRecordActivity ? (
                  <AppButton
                    size="small"
                    variant="outlined"
                    onClick={() =>
                      onRecordActivity(
                        investment,
                        investment?.activeContributionPlan ?? null,
                        "contribution",
                      )
                    }
                  >
                    <Box
                      component="span"
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.75,
                      }}
                    >
                      <Icon path={mdiPlus} size={0.8} />
                      Record Activity
                    </Box>
                  </AppButton>
                ) : null}
              </Box>
            }
          >
            <Stack spacing={1.5}>
              <Box sx={{ display: "flex", overflowX: "auto" }}>
                {[
                  {
                    icon: mdiCash,
                    label: "Contribution Amount",
                    value: formatInvestmentCurrency(
                      investment.activeContributionPlan.amount,
                    ),
                  },
                  {
                    icon: mdiRepeat,
                    label: "Cadence",
                    value: getContributionCadenceLabel(
                      investment.activeContributionPlan,
                    ),
                  },
                  {
                    icon: mdiCalendarClock,
                    label: "Next Due Date",
                    value: formatDateOrDash(
                      investment.activeContributionPlan.nextDueDate,
                    ),
                  },
                  {
                    icon: mdiCalendarStart,
                    label: "Anchor / Start Date",
                    value: formatDateOrDash(
                      investment.activeContributionPlan.anchorDate,
                    ),
                  },
                  {
                    icon: mdiCalendarEnd,
                    label: "End Date",
                    value: formatDateOrDash(
                      investment.activeContributionPlan.endDate,
                    ),
                  },
                ].map((field, idx) => (
                  <Box
                    key={field.label}
                    sx={(theme) => ({
                      flex: 1,
                      minWidth: 110,
                      px: 1.75,
                      borderLeft:
                        idx > 0 ? `1px solid ${theme.palette.divider}` : "none",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "space-between",
                    })}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 0.5,
                        mb: 0.5,
                      }}
                    >
                      <Icon path={field.icon} size={0.72} color={theme.palette.primary.main} />
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontWeight: 500,
                          lineHeight: 1.45,
                          letterSpacing: 0.1,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {field.label}
                      </Typography>
                    </Box>
                    {typeof field.value === "string" ? (
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 700,
                          color: "text.primary",
                          lineHeight: 1.45,
                        }}
                      >
                        {field.value}
                      </Typography>
                    ) : (
                      field.value
                    )}
                  </Box>
                ))}
              </Box>

              {planActionError ? (
                <Alert severity="error">{planActionError}</Alert>
              ) : null}
            </Stack>
          </SectionCard>
        ) : (
          <Box
            sx={{
              mb: 1.5,
              p: 1.75,
              borderRadius: 1.5,
              bgcolor: "action.hover",
              border: "1px solid",
              borderColor: "divider",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 2,
              flexWrap: "wrap",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              <strong>One-time investment</strong> — no recurring plan. Any
              manually recorded contributions appear in the activity table
              below.
            </Typography>
            {onRecordActivity ? (
              <AppButton
                size="small"
                variant="outlined"
                onClick={() =>
                  onRecordActivity(investment, null, "contribution")
                }
              >
                <Box
                  component="span"
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.75,
                  }}
                >
                  <Icon path={mdiPlus} size={0.8} />
                  Record Activity
                </Box>
              </AppButton>
            ) : null}
          </Box>
        )}

        <SectionBlock grow>
          <Stack spacing={1.5} sx={{ flex: 1, minHeight: 0 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 2,
                flexWrap: "wrap",
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  flexWrap: "wrap",
                }}
              >
                {CONTRIBUTION_FILTER_OPTIONS.map((key) => ({
                  key,
                  label:
                    filterOptions.find((option) => option.key === key)?.label ||
                    key,
                })).map(({ key, label }) => (
                  <Chip
                    key={key}
                    label={label}
                    variant={contributionFilter === key ? "filled" : "outlined"}
                    color={contributionFilter === key ? "primary" : "default"}
                    onClick={() => setContributionFilter(key)}
                  />
                ))}
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                {statusOptions.length > 1 ? (
                  <Select
                    size="small"
                    value={contributionStatusFilter}
                    onChange={(e) =>
                      setContributionStatusFilter(e.target.value)
                    }
                    sx={{ minWidth: 130 }}
                  >
                    {statusOptions.map((s) => (
                      <MenuItem key={s} value={s}>
                        {s === "all" ? "All Status" : formatCodeLabel(s)}
                      </MenuItem>
                    ))}
                  </Select>
                ) : null}
                {sourceOptions.length > 1 ? (
                  <Select
                    size="small"
                    value={contributionSourceFilter}
                    onChange={(e) =>
                      setContributionSourceFilter(e.target.value)
                    }
                    sx={{ minWidth: 130 }}
                  >
                    {sourceOptions.map((s) => (
                      <MenuItem key={s} value={s}>
                        {s === "all" ? "All Source" : s}
                      </MenuItem>
                    ))}
                  </Select>
                ) : null}
              </Box>
            </Box>

            {contributionRows.length > 0 ? (
              <DataTable
                rows={contributionRows}
                columns={contributionColumns}
                disableColumnMenu
                pageSizeOptions={[10, 25, 50]}
                initialState={{
                  pagination: { paginationModel: { pageSize: 10, page: 0 } },
                }}
                containerSx={{ height: "100%", minHeight: 320 }}
                sx={{
                  "& .MuiDataGrid-row": { minHeight: 58 },
                  "& .MuiDataGrid-cell": { py: 0.5, alignItems: "center" },
                }}
              />
            ) : (
              <Alert severity="info">
                No contributions match the current filters.
              </Alert>
            )}
          </Stack>
        </SectionBlock>
      </Stack>
    );
  };

  const renderValuationTab = () => {
    const valuationSummaryCards = [
      {
        label: "Last Valuation Date",
        value: formatDateOrDash(
          latestSnapshot?.snapshotDate || investment?.lastValuationAt,
        ),
        icon: mdiCalendarBlankOutline,
      },
      {
        label: "Market Value",
        value: formatInvestmentCurrency(
          latestSnapshot?.marketValue ?? effectiveCurrentValue,
        ),
        icon: mdiTrendingUp,
      },
      {
        label: "Source",
        value: latestSnapshot?.source
          ? formatCodeLabel(latestSnapshot.source)
          : sourceLabel,
        icon: mdiPencilOutline,
      },
      {
        label: "Units",
        value: formatValueOrDash(latestSnapshot?.units),
        icon: mdiRepeat,
      },
      {
        label: "Price",
        value:
          latestSnapshot?.price != null
            ? formatInvestmentCurrency(latestSnapshot.price)
            : "—",
        icon: mdiCash,
      },
    ];

    return (
      <Stack spacing={1.5} sx={{ height: "100%", minHeight: 0, pb: 0.5 }}>
        <SectionCard height="auto"
          title={
            <Typography
              component="span"
              variant="subtitle1"
              sx={{ fontWeight: 700 }}
            >
              Valuation Summary
            </Typography>
          }
          action={
            !isClosed ? (
              <AppButton
                size="small"
                variant="outlined"
                onClick={handleOpenCreateSnapshot}
                sx={{ minWidth: 138 }}
              >
                <Box
                  component="span"
                  sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}
                >
                  <Icon path={mdiPlus} size={0.85} />
                  Record Valuation
                </Box>
              </AppButton>
            ) : null
          }
          contentSx={{ pt: 0 }}
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "repeat(2, minmax(0, 1fr))",
                md: "repeat(5, minmax(0, 1fr))",
              },
            }}
          >
            {valuationSummaryCards.map((item, idx) => (
              <Box
                key={item.label}
                sx={(theme) => ({
                  flex: 1,
                  minWidth: 110,
                  px: 1.75,
                  borderLeft:
                    idx > 0 ? `1px solid ${theme.palette.divider}` : "none",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "space-between",
                  [theme.breakpoints.down("md")]: {
                    borderLeft: "none",
                  },
                })}
              >
                <Box
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.55,
                    mb: 0.25,
                  }}
                >
                  <Icon path={item.icon} size={0.68} color={theme.palette.primary.main} />
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontWeight: 500,
                      lineHeight: 1.45,
                      letterSpacing: 0.1,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.label}
                  </Typography>
                </Box>
                <Typography
                  variant="body2"
                  sx={{
                    fontWeight: 700,
                    lineHeight: 1.25,
                    color: "text.primary",
                    wordBreak: "break-word",
                  }}
                >
                  {item.value}
                </Typography>
              </Box>
            ))}
          </Box>
        </SectionCard>

        <SectionCard height="auto"
          title={
            <Box
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.85,
                flexWrap: "wrap",
              }}
            >
              <Typography
                component="span"
                variant="subtitle1"
                sx={{ fontWeight: 700 }}
              >
                Performance Chart
              </Typography>
              <Typography
                component="span"
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 600 }}
              >
                (
                {investment?.performanceHistorySource === "investment_event"
                  ? "Investment Events"
                  : "Valuation History"}
                )
              </Typography>
            </Box>
          }
          action={
            <Box
              sx={{
                display: "flex",
                gap: 0.75,
                flexWrap: "wrap",
                justifyContent: "flex-end",
              }}
            >
              {PERIOD_OPTIONS.map((period) => (
                <Chip
                  key={period}
                  size="small"
                  label={period}
                  variant={valuationPeriod === period ? "filled" : "outlined"}
                  color={valuationPeriod === period ? "primary" : "default"}
                  onClick={() => setValuationPeriod(period)}
                />
              ))}
            </Box>
          }
          contentSx={{ pt: 0 }}
        >
          {performanceHistoryData.length > 0 ? (
            <InvestmentPerformanceChart
              points={performanceHistoryData}
              formatValue={formatInvestmentCurrency}
            />
          ) : valuationSnapshots.length > 0 ? (
            <Alert severity="info">
              No chartable performance series is available yet for this period.
            </Alert>
          ) : (
            <EmptyState
              text="No valuation history yet"
              subText="Record the first valuation to start tracking value, profit, and growth over time."
            />
          )}
        </SectionCard>

        <SectionBlock grow>
          {valuationRows.length > 0 ? (
            <DataTable
              rows={valuationRows}
              columns={valuationColumns}
              disableColumnMenu
              pageSizeOptions={[10, 25, 50]}
              initialState={{
                pagination: { paginationModel: { pageSize: 10, page: 0 } },
              }}
              containerSx={{ height: "100%", minHeight: 320 }}
              sx={{
                "& .MuiDataGrid-row": { minHeight: 58 },
                "& .MuiDataGrid-cell": { py: 0.5, alignItems: "center" },
              }}
            />
          ) : (
            <EmptyState
              text="No valuation history yet"
              subText="Record the first valuation to track market value over time."
            />
          )}
        </SectionBlock>
      </Stack>
    );
  };

  const handleDeleteBenefit = async () => {
    if (!deleteBenefitTarget || !investment?.id) return;
    setBenefitActionLoading(true);
    try {
      await deleteBenefitMutation.mutateAsync({
        investmentId: investment.id,
        benefitId: deleteBenefitTarget.id,
      });
      pushNotification({
        type: "success",
        message: "Benefit deleted successfully",
      });
      setDeleteBenefitTarget(null);
    } catch (error) {
      const message = getRuntimeErrorMessage(error, "Failed to delete benefit");
      pushNotification({
        type: "error",
        message,
      });
    } finally {
      setBenefitActionLoading(false);
    }
  };

  const handleRealizeBenefit = (benefit) => {
    if (!benefit || !investment?.id) return;
    setActivityModalState({ realizationBenefit: benefit });
  };

  const renderBenefitsTab = () => {
    const benefits = benefitsQuery.data || [];
    const isLoading = benefitsQuery.isLoading;

    if (benefitsQuery.error) {
      return <Alert severity="error" action={<AppButton size="small" onClick={() => benefitsQuery.refetch()}>Retry</AppButton>}>Failed to load investment benefits.</Alert>;
    }
    if (isLoading) {
      return <EmptyState text="Loading benefits..." />;
    }

    if (benefits.length === 0) {
      return (
        <Box sx={{ p: 3, textAlign: "center" }}>
          <EmptyState
            text="No benefits recorded"
            subText="Expected benefits like maturity, surrender, or death benefits will appear here when added."
            actionLabel={onRecordActivity ? "Add Benefit" : undefined}
            onAction={
              onRecordActivity
                ? () => onRecordActivity(investment, null, "benefit")
                : undefined
            }
          />
        </Box>
      );
    }

    const benefitRows = benefits.map((benefit) => ({
      id: benefit.id,
      rawBenefit: benefit,
      type: formatCodeLabel(benefit.benefitType),
      benefitType: benefit.benefitType,
      amount: formatInvestmentCurrency(benefit.amount),
      benefitDate: formatInvestmentDate(benefit.benefitDate),
      status: benefit.status,
      statusLabel: formatCodeLabel(benefit.status),
      statusColor: getStatusChipColor(benefit.status),
      notes: benefit.notes,
      destinationAccount: accounts.find(
        (account) =>
          String(account?.id) ===
          String(benefit.destinationAccountId ?? investment?.accountId),
      ),
      realizedEvents: benefit.realizedEvents || [],
      isExpected: benefit.status === "EXPECTED",
      isReceived: benefit.status === "RECEIVED",
      isCancelled: benefit.status === "CANCELLED",
    }));

    return (
      <Stack spacing={1.5} sx={{ pb: 0.5 }}>
        <SectionBlock
          title="Investment Benefits"
          helperText="Expected contractual payouts, interest, and other benefits"
          action={
            !isClosed && onRecordActivity ? (
              <AppButton
                size="small"
                variant="outlined"
                onClick={() => onRecordActivity(investment, null, "benefit")}
              >
                <Box
                  component="span"
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.75,
                  }}
                >
                  <Icon path={mdiPlus} size={0.8} />
                  Add Benefit
                </Box>
              </AppButton>
            ) : null
          }
          grow
        >
          <Stack spacing={1.5} sx={{ flex: 1, minHeight: 0 }}>
            {benefitRows.length > 0 ? (
              <Box sx={{ overflow: "auto", flex: 1, minHeight: 320 }}>
                {benefitRows.map((benefit) => (
                  <Box
                    key={benefit.id}
                    sx={{
                      p: 1.75,
                      mb: 1,
                      borderRadius: 1.5,
                      border: "1px solid",
                      borderColor: "divider",
                      bgcolor: "background.paper",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 2,
                      flexWrap: "wrap",
                    }}
                  >
                    <Box sx={{ flex: 1, minWidth: 200 }}>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          mb: 0.5,
                        }}
                      >
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 700 }}
                        >
                          {benefit.type}
                        </Typography>
                        <Chip
                          size="small"
                          label={benefit.statusLabel}
                          color={benefit.statusColor}
                          variant="outlined"
                        />
                      </Box>
                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: {
                            xs: "1fr",
                            sm: "repeat(3, 1fr)",
                          },
                          gap: 1,
                          mt: 1,
                        }}
                      >
                        <Box>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontWeight: 600 }}
                          >
                            Amount
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {benefit.amount}
                          </Typography>
                        </Box>
                        <Box>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontWeight: 600 }}
                          >
                            Benefit Date
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {benefit.benefitDate}
                          </Typography>
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontWeight: 600 }}
                          >
                            Destination Account
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 700, overflowWrap: "anywhere" }}
                          >
                            {(() => {
                              const account = benefit.destinationAccount;
                              const accountName =
                                account?.displayName ||
                                account?.name ||
                                (benefit.rawBenefit.destinationAccountId ==
                                  null && investment?.accountId
                                  ? `Account #${investment.accountId}`
                                  : "Not configured");
                              const accountNumber =
                                account?.accountNumberMasked ||
                                account?.accountNumber;
                              const lastFour = accountNumber
                                ? String(accountNumber)
                                    .replace(/\D/g, "")
                                    .slice(-4)
                                : "";
                              return lastFour && account
                                ? `${accountName} · ••••${lastFour}`
                                : accountName;
                            })()}
                          </Typography>
                        </Box>
                      </Box>
                      {benefit.notes ? (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block", mt: 1, fontStyle: "italic" }}
                        >
                          {benefit.notes}
                        </Typography>
                      ) : null}
                      {benefit.realizedEvents.length > 0 && (
                        <Box
                          sx={{
                            mt: 1.5,
                            pt: 1.5,
                            borderTop: "1px solid",
                            borderColor: "divider",
                          }}
                        >
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontWeight: 600, display: "block", mb: 0.75 }}
                          >
                            Realized Events:
                          </Typography>
                          <Stack spacing={0.5}>
                            {benefit.realizedEvents.map((event) => (
                              <Box
                                key={event.id}
                                sx={{
                                  display: "flex",
                                  gap: 1,
                                  alignItems: "center",
                                }}
                              >
                                <Icon
                                  path={mdiCheckCircle}
                                  size={0.6}
                                  color={theme.palette.success.main}
                                />
                                <Typography variant="caption" sx={{ flex: 1 }}>
                                  <strong>
                                    {formatCodeLabel(event.eventType)}
                                  </strong>{" "}
                                  {formatInvestmentCurrency(event.amount)} on{" "}
                                  {formatInvestmentDate(event.eventDate)}
                                </Typography>
                              </Box>
                            ))}
                          </Stack>
                        </Box>
                      )}
                    </Box>

                    {benefit.isExpected ? (
                      <Box
                        sx={{
                          display: "flex",
                          gap: 1,
                          flexWrap: "wrap",
                          minWidth: 140,
                        }}
                      >
                        {!isClosed && onEditActivity ? (
                          <AppButton
                            size="small"
                            variant="outlined"
                            aria-label={`Edit ${benefit.type} benefit`}
                            onClick={() =>
                              onEditActivity(
                                investment,
                                benefit.rawBenefit,
                                "benefit",
                              )
                            }
                            sx={{ minWidth: 80 }}
                          >
                            <Icon path={mdiPencilOutline} size={0.8} />
                          </AppButton>
                        ) : null}
                        {!isClosed ? (
                          <>
                            <AppButton
                              size="small"
                              variant="outlined"
                              color="error"
                              aria-label={`Delete ${benefit.type} benefit`}
                              onClick={() => setDeleteBenefitTarget(benefit)}
                              disabled={benefitActionLoading}
                              sx={{ minWidth: 80 }}
                            >
                              <Icon path={mdiDeleteOutline} size={0.8} />
                            </AppButton>
                            <AppButton
                              size="small"
                              variant="contained"
                              onClick={() =>
                                handleRealizeBenefit(benefit.rawBenefit)
                              }
                              disabled={benefitActionLoading}
                              sx={{ minWidth: 100 }}
                            >
                              Realize
                            </AppButton>
                          </>
                        ) : null}
                      </Box>
                    ) : (
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          minWidth: 140,
                        }}
                      >
                        <Icon
                          path={benefit.isCancelled ? mdiAlert : mdiCheckCircle}
                          size={0.9}
                          color={benefit.isCancelled ? theme.palette.warning.main : theme.palette.success.main}
                        />
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          {benefit.isCancelled ? "Cancelled" : "Received"}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                ))}
              </Box>
            ) : (
              <Alert severity="info">
                No benefits recorded for this investment.
              </Alert>
            )}
          </Stack>
        </SectionBlock>
      </Stack>
    );
  };

  const renderDetailsTab = () => (
    <Stack spacing={1.5} sx={{ pb: 0.5 }}>
      <SectionCard height="auto"
        title={
          <Typography
            component="span"
            variant="subtitle1"
            sx={{ fontWeight: 700 }}
          >
            Additional Information
          </Typography>
        }
        subTitle="Lower-frequency metadata and configuration."
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              md: "repeat(3, minmax(0, 1fr))",
            },
            rowGap: 1,
            columnGap: 2,
          }}
        >
          {[
            { label: "Holding Mode", value: holdingMode },
            {
              label: "Reference Number",
              value: formatValueOrDash(investment?.referenceNumber),
            },
            {
              label: "Insurance Cover",
              value: formatValueOrDash(
                investment?.insuranceCover,
                formatInvestmentCurrency,
              ),
            },
            {
              label: "Currency",
              value: formatValueOrDash(investment?.currency),
            },
            { label: "Contribution Mode", value: holdingMode },
            ...(isInsuranceSavings
              ? [
                  {
                    label: "Premium Pay Term End Date",
                    value: formatDateOrDash(
                      investment?.activeContributionPlan?.endDate,
                    ),
                  },
                ]
              : []),
            {
              label: "External Reference",
              value: formatValueOrDash(investment?.externalReference),
            },
          ].map((item) => (
            <Box
              key={item.label}
              sx={{
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.25,
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 500, letterSpacing: 0.1 }}
              >
                {item.label}
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 700,
                  textAlign: "right",
                  color: "text.primary",
                }}
              >
                {item.value}
              </Typography>
            </Box>
          ))}
        </Box>
      </SectionCard>

      <SectionCard height="auto"
        title={
          <Typography
            component="span"
            variant="subtitle1"
            sx={{ fontWeight: 700 }}
          >
            Notes
          </Typography>
        }
      >
        <Typography
          variant="body2"
          sx={{
            fontWeight: 700,
            lineHeight: 1.6,
            color: investment?.notes ? "text.primary" : "text.secondary",
          }}
        >
          {investment?.notes || "No notes added."}
        </Typography>
      </SectionCard>
    </Stack>
  );

  const renderActiveTab = () => {
    if (!investment) return null;
    const needsEvents = activeTab === 'overview' || activeTab === 'contribution';
    const needsValuation = activeTab === 'overview' || activeTab === 'valuation';
    if ((needsEvents && eventsError) || (needsValuation && (snapshotsError || performanceError))) {
      return <Alert severity="error" action={<AppButton size="small" onClick={onRetryHistory}>Retry</AppButton>}>Failed to load investment history.</Alert>;
    }
    if ((needsEvents && eventsLoading) || (needsValuation && (snapshotsLoading || performanceLoading))) {
      return <Typography color="text.secondary">Loading investment history...</Typography>;
    }
    if (activeTab === "overview") return renderOverviewTab();
    if (activeTab === "contribution") return renderContributionTab();
    if (activeTab === "valuation") return renderValuationTab();
    if (activeTab === "benefits") return renderBenefitsTab();
    return renderDetailsTab();
  };

  return (
    <AppDrawer
      open={open}
      onClose={onClose}
      title={
        investment ? `Investment View — ${investment.name}` : "Investment View"
      }
      titleExtra={
        investment ? (
          <StatusChip
            label={investment.status}
            tone={getInvestmentStatusTone(investment.status)}
          />
        ) : null
      }
      width="min(899px, 96vw)"
      footer={footer}
    >
      {!investment ? (
        <EmptyState
          text="Investment not found"
          subText="This investment no longer exists or the list changed."
          actionLabel="Close"
          onAction={onClose}
        />
      ) : (
        <Box
          sx={{
            height: "100%",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Box
            sx={{
              px: { xs: 0, sm: 0.5 },
              pb: 1.25,
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: 1,
              }}
            >
              {[
                {
                  label: "Current Value",
                  value: formatInvestmentCurrency(effectiveCurrentValue),
                },
                {
                  label: "Total Invested",
                  value: formatInvestmentCurrency(effectiveTotalInvested),
                },
                {
                  label: "Profit / Loss",
                  value: totalReturnValue == null ? "Unavailable" : `${totalReturnValue >= 0 ? "+" : ""}${formatInvestmentCurrency(totalReturnValue)}`,
                  color: totalReturnColor,
                },
                {
                  label: "Return",
                  value:
                    effectiveTotalInvested > 0 && totalReturnPercentage != null
                      ? `${totalReturnPercentage >= 0 ? "+" : ""}${totalReturnPercentage.toFixed(1)}%`
                      : "—",
                  color: totalReturnColor,
                },
              ].map((metric) => (
                <Box
                  key={metric.label}
                  sx={{
                    minWidth: 0,
                    px: 1.5,
                    py: 1,
                    borderRadius: 0.5,
                    border: "1px solid",
                    borderColor: "divider",
                    bgcolor: "action.hover",
                  }}
                >
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontWeight: 600, display: "block", mb: 0.2 }}
                  >
                    {metric.label}
                  </Typography>
                  <Typography
                    variant="subtitle2"
                    sx={{
                      fontWeight: 700,
                      color: metric.color || "text.primary",
                      lineHeight: 1.3,
                    }}
                  >
                    {metric.value}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>

          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <Tabs
              value={activeTab}
              onChange={(_event, value) => setActiveTab(value)}
              variant="scrollable"
              allowScrollButtonsMobile
              sx={{
                minHeight: 44,
                borderBottom: "1px solid",
                borderColor: "divider",
                "& .MuiTab-root": {
                  minHeight: 44,
                  px: 1.5,
                  textTransform: "none",
                  fontWeight: 600,
                },
              }}
            >
              <Tab value={DRAWER_TABS[0]} label="Overview" />
              <Tab value={DRAWER_TABS[1]} label="Contribution" />
              <Tab value={DRAWER_TABS[2]} label="Valuation" />
              <Tab value={DRAWER_TABS[3]} label="Benefits" />
              <Tab value={DRAWER_TABS[4]} label="Details" />
            </Tabs>

            <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", pt: 2.5 }}>
              {renderActiveTab()}
            </Box>
          </Box>
        </Box>
      )}
      <RecordValuationModal
        currency={investment?.currency || 'INR'}
        open={recordValuationOpen}
        onClose={handleCloseSnapshotModal}
        investmentId={investment?.id}
        investmentName={investment?.name}
        snapshot={selectedSnapshot}
        totalInvested={investment?.totalInvested}
        currentValue={investment?.currentValue}
      />

      <ConfirmDialog
        open={Boolean(deleteSnapshotTarget)}
        title="Delete valuation"
        description={
          deleteSnapshotTarget
            ? `Remove the valuation from ${formatInvestmentDate(deleteSnapshotTarget.snapshotDate)}? The investment current value will be recalculated from the latest remaining valuation.`
            : ""
        }
        confirmLabel="Delete"
        confirmColor="error"
        loading={snapshotActionLoading}
        onCancel={() => setDeleteSnapshotTarget(null)}
        onConfirm={handleDeleteSnapshot}
      />

      <ConfirmDialog
        open={Boolean(deleteEventTarget)}
        title="Delete activity"
        description={
          deleteEventTarget
            ? `Remove the ${getContributionEventLabel(deleteEventTarget.eventType).toLowerCase()} from ${formatInvestmentDate(deleteEventTarget.eventDate)}? ${deleteEventTarget.linkedTransactionId ? 'The linked transaction will also be deleted. ' : ''}Invested principal and current value will be recalculated.`
            : ""
        }
        confirmLabel="Delete"
        confirmColor="error"
        loading={eventActionLoading}
        onCancel={() => setDeleteEventTarget(null)}
        onConfirm={handleDeleteEvent}
      />

      <ConfirmDialog
        open={Boolean(pendingInvestmentStatus)}
        title="Confirm Investment Status Change"
        description={
          pendingInvestmentStatus
            ? `Are you sure you want to change the investment status to "${formatCodeLabel(pendingInvestmentStatus)}"?${
                ["matured", "closed"].includes(pendingInvestmentStatus)
                  ? " Any active recurring contribution plan will be automatically paused."
                  : ""
              }`
            : ""
        }
        confirmLabel="Update Status"
        confirmColor="primary"
        loading={investmentStatusLoading}
        onCancel={() => setPendingInvestmentStatus(null)}
        onConfirm={handleConfirmInvestmentStatusChange}
      />

      <RecordInvestmentActivityModal
        open={Boolean(activityModalState)}
        onClose={() => setActivityModalState(null)}
        investment={investment}
        accounts={accounts}
        closeMode={Boolean(activityModalState?.closeMode)}
        realizationBenefit={activityModalState?.realizationBenefit || null}
      />

      <ConfirmDialog
        open={Boolean(pendingPlanStatus)}
        title="Confirm Plan Status Change"
        description={
          pendingPlanStatus
            ? `Are you sure you want to change the recurring contribution plan status to "${formatCodeLabel(pendingPlanStatus)}"?`
            : ""
        }
        confirmLabel="Update Status"
        confirmColor="primary"
        loading={planActionLoading}
        onCancel={() => setPendingPlanStatus(null)}
        onConfirm={handleConfirmPlanStatusChange}
      />

      <ConfirmDialog
        open={Boolean(deleteBenefitTarget)}
        title="Delete benefit"
        description={
          deleteBenefitTarget
            ? `Remove the ${formatCodeLabel(deleteBenefitTarget.benefitType)} benefit of ${deleteBenefitTarget.amount} expected on ${deleteBenefitTarget.benefitDate}?`
            : ""
        }
        confirmLabel="Delete"
        confirmColor="error"
        loading={benefitActionLoading}
        onCancel={() => setDeleteBenefitTarget(null)}
        onConfirm={handleDeleteBenefit}
      />
    </AppDrawer>
  );
}
