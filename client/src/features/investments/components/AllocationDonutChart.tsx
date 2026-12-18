import { useMemo, useState } from "react";
import { Box, Stack, Tooltip, Typography, useTheme } from "@mui/material";
import AppButton from "../../../components/common/AppButton";
import Icon from "@mdi/react";
import { mdiChevronLeft, mdiChevronRight } from "@mdi/js";
import type { InvestmentAllocationSegment } from "../investments.selectors";
import { CHART_TOOLTIP_COLORS, getStableSeriesColorMap } from "../../../colors";

type AllocationMode = "contribution" | "currentValue";

interface AllocationDonutChartProps {
  data: InvestmentAllocationSegment[];
  total: number;
  formatValue: (value: number) => string;
  currentValueData?: InvestmentAllocationSegment[];
  subData?: InvestmentAllocationSegment[];
  subCurrentValueData?: InvestmentAllocationSegment[];
  holdingData?: InvestmentAllocationSegment[];
  holdingCurrentValueData?: InvestmentAllocationSegment[];
  onSelectSegment?: (
    segment: InvestmentAllocationSegment,
    mode: AllocationMode,
  ) => void;
}

export default function AllocationDonutChart({
  data,
  total,
  formatValue,
  currentValueData,
  subData,
  subCurrentValueData,
  holdingData,
  holdingCurrentValueData,
  onSelectSegment,
}: AllocationDonutChartProps) {
  const theme = useTheme();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<AllocationMode>("contribution");
  const [drilledType, setDrilledType] = useState<string | null>(null);
  const [drilledCategory, setDrilledCategory] = useState<string | null>(null);

  const drilledTypeLabel = drilledType
    ? (data.find((s) => s.key === drilledType)?.label ?? drilledType)
    : null;
  const drilledCategoryLabel = drilledCategory
    ? ((subData ?? []).find((s) => s.key === drilledCategory && s.assetType === drilledType)?.label ?? drilledCategory)
    : null;

  // resolve the active dataset based on drill state and mode
  const resolvedContributionData = useMemo(() => {
    return drilledType && drilledCategory
      ? (holdingData ?? []).filter((s) => s.assetType === drilledType && s.assetCategory === drilledCategory)
      : drilledType
      ? (subData ?? []).filter((s) => s.assetType === drilledType)
      : data;
  }, [data, drilledCategory, drilledType, holdingData, subData]);

  const resolvedCurrentValueData = useMemo(() => {
    return drilledType && drilledCategory
      ? (holdingCurrentValueData ?? []).filter((s) => s.assetType === drilledType && s.assetCategory === drilledCategory)
      : drilledType
      ? (subCurrentValueData ?? []).filter((s) => s.assetType === drilledType)
      : (currentValueData ?? []);
  }, [currentValueData, drilledCategory, drilledType, holdingCurrentValueData, subCurrentValueData]);

  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 80;
  const innerR = 50;
  const gap = 0.018;

  const hasCurrentValueMode = resolvedCurrentValueData.length > 0;
  const dataset = useMemo(() => {
    if (mode === "currentValue" && hasCurrentValueMode) {
      return resolvedCurrentValueData;
    }
    return resolvedContributionData;
  }, [mode, hasCurrentValueMode, resolvedContributionData, resolvedCurrentValueData]);
  const totalFromData = dataset.reduce(
    (sum, item) => sum + Math.abs(Number(item.value || 0)),
    0,
  );
  const resolvedTotal = Math.max(totalFromData || Math.abs(total) || 1, 1);
  const seriesKeys = [
    ...new Set([
      ...resolvedContributionData.map((item) => item.key),
      ...(resolvedCurrentValueData ?? []).map((item) => item.key),
    ]),
  ];
  const colorByKey = getStableSeriesColorMap(
    seriesKeys,
    "investments-allocation-donut",
    theme.palette.mode,
  );

  const handleSegmentClick = (segment: InvestmentAllocationSegment) => {
    // L2 → L1: type has category children
    if (!drilledType && (subData ?? []).some((s) => s.assetType === segment.key)) {
      setActiveIndex(null);
      setDrilledType(segment.key);
      return;
    }
    // L1 → L0: category has multiple holdings
    if (drilledType && !drilledCategory && (holdingData ?? []).some(
      (s) => s.assetType === drilledType && s.assetCategory === segment.key,
    )) {
      setActiveIndex(null);
      setDrilledCategory(segment.key);
      return;
    }
    onSelectSegment?.(segment, mode);
  };
  let cumAngle = -Math.PI / 2;

  const segments = dataset.map((item) => {
    const numericValue = Number(item.value || 0);
    const magnitude = Math.abs(numericValue);
    const fraction = magnitude / resolvedTotal;
    const sweep = fraction * 2 * Math.PI - gap;
    const startAngle = cumAngle + gap / 2;
    const endAngle = startAngle + sweep;
    cumAngle += fraction * 2 * Math.PI;

    const x1 = cx + outerR * Math.cos(startAngle);
    const y1 = cy + outerR * Math.sin(startAngle);
    const x2 = cx + outerR * Math.cos(endAngle);
    const y2 = cy + outerR * Math.sin(endAngle);
    const x3 = cx + innerR * Math.cos(endAngle);
    const y3 = cy + innerR * Math.sin(endAngle);
    const x4 = cx + innerR * Math.cos(startAngle);
    const y4 = cy + innerR * Math.sin(startAngle);
    const largeArc = sweep > Math.PI ? 1 : 0;

    const d = [
      `M ${x1} ${y1}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${x3} ${y3}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4}`,
      "Z",
    ].join(" ");

    return {
      ...item,
      d,
      color: colorByKey.get(item.key) ?? theme.palette.text.disabled,
      fraction,
      numericValue,
    };
  });

  const active = activeIndex !== null ? segments[activeIndex] : null;

  return (
    <Stack spacing={2} sx={{ width: "100%", minWidth: 0, alignItems: "stretch" }}>
      <Stack spacing={1} sx={{ width: "100%", alignItems: "center" }}>
        {drilledType ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, alignSelf: "flex-start" }}>
            <AppButton
              size="small"
              variant="text"
              onClick={() => {
                setActiveIndex(null);
                if (drilledCategory) {
                  setDrilledCategory(null);
                } else {
                  setDrilledType(null);
                }
              }}
              sx={{ minWidth: 0, px: 0.5 }}
            >
              <Icon path={mdiChevronLeft} size={0.75} />
              Back
            </AppButton>
            <Icon path={mdiChevronRight} size={0.65} style={{ opacity: 0.4 }} />
            <Typography
              variant="caption"
              sx={{ fontWeight: 600, cursor: drilledCategory ? "pointer" : "default", opacity: drilledCategory ? 0.6 : 1 }}
              onClick={drilledCategory ? () => { setActiveIndex(null); setDrilledCategory(null); } : undefined}
            >
              {drilledTypeLabel}
            </Typography>
            {drilledCategory && (
              <>
                <Icon path={mdiChevronRight} size={0.65} style={{ opacity: 0.4 }} />
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  {drilledCategoryLabel}
                </Typography>
              </>
            )}
          </Box>
        ) : null}
        {hasCurrentValueMode ? (
          <Box
            sx={{
              display: "inline-flex",
              gap: 0.5,
              p: 0.5,
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <AppButton
              size="small"
              variant={mode === "contribution" ? "contained" : "text"}
              onClick={() => {
                setMode("contribution");
                setActiveIndex(null);
              }}
              sx={{ minWidth: 96 }}
            >
              Contribution
            </AppButton>
            <AppButton
              size="small"
              variant={mode === "currentValue" ? "contained" : "text"}
              onClick={() => {
                setMode("currentValue");
                setActiveIndex(null);
              }}
              sx={{ minWidth: 96 }}
            >
              Current Value
            </AppButton>
          </Box>
        ) : null}

        <Box sx={{ flexShrink: 0, position: "relative", alignSelf: "center" }}>
          <svg width={size} height={size} style={{ display: "block" }}>
            {segments.map((segment, index) => (
              <Tooltip key={segment.key} enterTouchDelay={0} describeChild title={<Box>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: CHART_TOOLTIP_COLORS.titleHex }}>{segment.label}</Typography>
                <Typography sx={{ fontSize: 12, color: CHART_TOOLTIP_COLORS.neutralHex }}>{formatValue(segment.numericValue)} · {(segment.fraction * 100).toFixed(1)}%</Typography>
              </Box>} slotProps={{ tooltip: { sx: { bgcolor: CHART_TOOLTIP_COLORS.backgroundHex, color: CHART_TOOLTIP_COLORS.labelHex, border: `1px solid ${CHART_TOOLTIP_COLORS.borderHex}`, p: 1.5, maxWidth: "min(320px, calc(100vw - 32px))", overflowWrap: "anywhere" } } }}>
              <path
                tabIndex={0}
                role="button"
                aria-label={`${segment.label}: ${formatValue(segment.numericValue)}; ${(segment.fraction * 100).toFixed(1)}%`}
                d={segment.d}
                fill={segment.color}
                opacity={activeIndex === null || activeIndex === index ? 1 : 0.35}
                style={{ cursor: onSelectSegment || !drilledType ? "pointer" : "default", transition: "opacity 0.15s" }}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
                onClick={() => handleSegmentClick(segment)}
                onFocus={() => setActiveIndex(index)}
                onBlur={() => setActiveIndex(null)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleSegmentClick(segment);
                  }
                }}
              />
              </Tooltip>
            ))}
            <text
              x={cx}
              y={cy - 8}
              textAnchor="middle"
              style={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 700 }}
            >
              {active
                ? active.label.slice(0, 12)
                : mode === "currentValue"
                  ? "Current Value"
                  : "Contribution"}
            </text>
            <text
              x={cx}
              y={cy + 10}
              textAnchor="middle"
              style={{ fontSize: 13, fill: theme.palette.text.primary, fontWeight: 800 }}
            >
              {active ? `${(active.fraction * 100).toFixed(1)}%` : "100%"}
            </text>
            <text
              x={cx}
              y={cy + 26}
              textAnchor="middle"
              style={{
                fontSize: 10,
                fill: theme.palette.text.primary,
                fontWeight: 600,
              }}
            >
              {active
                ? formatValue(active.numericValue)
                : formatValue(totalFromData || total)}
            </text>
          </svg>
        </Box>
      </Stack>

      <Stack
        spacing={0.75}
        sx={{
          width: "100%",
          minWidth: 0,
        }}
      >
        <Typography variant="caption" color="text.secondary">
          {drilledCategory
            ? `${drilledTypeLabel} › ${drilledCategoryLabel} holdings — click a segment to focus that investment.`
            : drilledType
            ? `${drilledTypeLabel} categories — click a segment to focus matching assets.`
            : mode === "currentValue"
              ? "Current Value mode shows real-time valuation distribution across asset types."
              : "Contribution mode shows how long-term capital is deployed across asset types."}
        </Typography>
        {segments.map((segment, index) => (
          <Box
            key={segment.key}
            onMouseEnter={() => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(null)}
            sx={{
              display: "grid",
              gridTemplateColumns: "12px minmax(0, 1fr) auto auto",
              alignItems: "center",
              gap: 1,
              px: 1,
              py: 0.5,
              borderRadius: 1,
              cursor: onSelectSegment || !drilledType ? "pointer" : "default",
              opacity: activeIndex === null || activeIndex === index ? 1 : 0.45,
              transition: "opacity 0.15s",
              backgroundColor:
                activeIndex === index ? "action.hover" : "transparent",
            }}
            onClick={() => handleSegmentClick(segment)}
          >
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: segment.color,
                flexShrink: 0,
              }}
            />
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {segment.label}
              </Typography>
              {!drilledType && (subData ?? []).some((s) => s.assetType === segment.key) && (
                <Icon path={mdiChevronRight} size={0.6} style={{ opacity: 0.45, flexShrink: 0 }} />
              )}
              {drilledType && !drilledCategory && (holdingData ?? []).some(
                (s) => s.assetType === drilledType && s.assetCategory === segment.key,
              ) && (
                <Icon path={mdiChevronRight} size={0.6} style={{ opacity: 0.45, flexShrink: 0 }} />
              )}
            </Box>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ fontWeight: 500, whiteSpace: "nowrap" }}
            >
              {(segment.fraction * 100).toFixed(1)}%
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 700,
                textAlign: "right",
                whiteSpace: "nowrap",
                color: "text.primary",
              }}
            >
              {formatValue(segment.value)}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Stack>
  );
}
