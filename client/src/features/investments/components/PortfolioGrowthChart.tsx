import { Box, Stack, Typography, useTheme } from "@mui/material";
import dayjs from "dayjs";
import { useState } from "react";
import AppButton from "../../../components/common/AppButton";
import type { InvestmentPortfolioGrowthPoint } from "../investments.selectors";
import {
  CHART_TOOLTIP_COLORS,
  INVESTMENT_CHART_SERIES_COLORS,
  getProfitLossTooltipHexColor,
  PROFIT_LOSS_COLORS
} from "../../../colors";

interface PortfolioGrowthChartProps {
  data: InvestmentPortfolioGrowthPoint[];
  formatValue: (value: number) => string;
}

const getFiscalYearLabel = (label: string) => {
  const date = dayjs(label);
  const year = date.month() >= 3 ? date.year() : date.year() - 1;
  return `FY ${year}-${String(year + 1).slice(-2)}`;
};

const createLinePath = (points: Array<{ x: number; y: number | null }>) => {
  if (points.length === 0) return "";

  let connected = false;
  return points.reduce((path, point) => {
    if (point.y === null) {
      connected = false;
      return path;
    }
    const command = connected ? "L" : "M";
    connected = true;
    return `${path}${path ? " " : ""}${command} ${point.x} ${point.y}`;
  }, "");
};

const getXAxisStep = (pointCount: number) => {
  return Math.max(1, Math.ceil((pointCount - 1) / 5));
};

export default function PortfolioGrowthChart({
  data,
  formatValue,
}: PortfolioGrowthChartProps) {
  const theme = useTheme();
  const [selectedYear, setSelectedYear] = useState("all");
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const yearlyPoints = new Map<string, InvestmentPortfolioGrowthPoint>();
  data.forEach((item) => {
    const label = getFiscalYearLabel(item.label);
    yearlyPoints.set(label, { ...item, label });
  });
  const isYearlyView = !yearlyPoints.has(selectedYear);
  const visibleData = isYearlyView
    ? Array.from(yearlyPoints.values())
    : data.filter((item) => getFiscalYearLabel(item.label) === selectedYear);

  if (data.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ textAlign: "center", py: 3 }}>
        No portfolio growth data available
      </Typography>
    );
  }

  const padding = { top: 20, right: 20, bottom: 52, left: 80 };
  const chartWidth = 1000;
  const chartHeight = 320;
  const plotWidth = chartWidth - padding.left - padding.right;
  const plotHeight = chartHeight - padding.top - padding.bottom;
  const minValue = Math.min(0, ...visibleData.flatMap((item) => item.returnToDate == null ? [] : [item.returnToDate]));
  const maxValue = Math.max(
    1,
    ...visibleData.flatMap((item) => [
      item.investedToDate,
      ...(item.currentValueToDate == null ? [] : [item.currentValueToDate]),
      ...(item.returnToDate == null ? [] : [item.returnToDate]),
    ]),
  );
  const valueRange = maxValue - minValue || 1;
  const yForValue = (value: number) =>
    padding.top + ((maxValue - value) / valueRange) * plotHeight;
  const baselineY = yForValue(0);
  const xAxisStep = getXAxisStep(visibleData.length);

  const points = visibleData.map((item, index) => ({
    ...item,
    index,
    x: padding.left + (index / Math.max(visibleData.length - 1, 1)) * plotWidth,
    yInvested: yForValue(item.investedToDate),
    yCurrent: item.currentValueToDate == null ? null : yForValue(item.currentValueToDate),
  }));

  const activePoint =
    hoveredIndex === null ? null : points[Math.min(hoveredIndex, points.length - 1)];

  const currentPath = createLinePath(
    points.map((point) => ({ x: point.x, y: point.yCurrent })),
  );
  const investedPath = createLinePath(
    points.map((point) => ({ x: point.x, y: point.yInvested })),
  );

  const tooltipWidth = 240;
  const tooltipHeight = 98;
  const tooltipX = activePoint
    ? activePoint.x > chartWidth - padding.right - tooltipWidth - 12
      ? chartWidth - padding.right - tooltipWidth
      : Math.max(
          padding.left,
          Math.min(
            activePoint.x - tooltipWidth / 2,
            chartWidth - padding.right - tooltipWidth,
          ),
        )
    : 0;
  const tooltipY = activePoint
    ? activePoint.x > chartWidth - padding.right - tooltipWidth - 12
      ? padding.top + 8
      : Math.max(
          padding.top,
          Math.min(
            Math.min(activePoint.yCurrent ?? activePoint.yInvested, activePoint.yInvested) -
              tooltipHeight -
              14,
            chartHeight - padding.bottom - tooltipHeight - 10,
          ),
        )
    : 0;

  return (
    <Stack spacing={2}>
      {visibleData.some((item) => item.currentValueToDate == null || item.returnToDate == null) && (
        <Typography variant="body2" color="text.secondary">
          Portfolio value or P/L unavailable for some periods.
        </Typography>
      )}
      {!isYearlyView && (
        <Box>
          <AppButton variant="text" onClick={() => {
            setSelectedYear("all");
            setHoveredIndex(null);
          }}>
            Back to Yearly View
          </AppButton>
        </Box>
      )}

      <Box
        sx={{
          p: 2,
          bgcolor: "background.paper",
          borderRadius: 1,
          border: "1px solid",
          borderColor: "divider",
          overflow: "hidden",
        }}
      >
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ display: "block", width: "100%", height: "auto" }}
        >
          <rect
            x={padding.left}
            y={padding.top}
            width={plotWidth}
            height={plotHeight}
            fill="transparent"
            onMouseMove={(event) => {
              const svg = event.currentTarget.ownerSVGElement;
              if (!svg) return;

              const point = svg.createSVGPoint();
              point.x = event.clientX;
              point.y = event.clientY;

              const transformedPoint = point.matrixTransform(
                svg.getScreenCTM()?.inverse(),
              );

              const relativeX = Math.max(
                0,
                Math.min(transformedPoint.x - padding.left, plotWidth),
              );
              const nextIndex = Math.round(
                (relativeX / plotWidth) * Math.max(points.length - 1, 0),
              );

              setHoveredIndex(nextIndex);
            }}
            onMouseLeave={() => setHoveredIndex(null)}
          />

          {Array.from({ length: 5 }, (_, index) => {
            const ratio = index / 4;
            const value = maxValue - ratio * valueRange;
            const y = yForValue(value);

            return (
              <g key={`grid-${index}`}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={chartWidth - padding.right}
                  y2={y}
                  stroke={theme.palette.divider}
                  strokeDasharray="3,3"
                />
                <text
                  x={padding.left - 8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  style={{ fontSize: 11, fill: theme.palette.text.secondary }}
                >
                  {formatValue(value)}
                </text>
              </g>
            );
          })}

          <line
            x1={padding.left}
            y1={baselineY}
            x2={chartWidth - padding.right}
            y2={baselineY}
            stroke={theme.palette.action.disabled}
            strokeWidth="1"
          />

          {points.slice(0, -1).map((point, index) => {
            const nextPoint = points[index + 1];
            if (point.yCurrent === null || nextPoint.yCurrent === null || point.returnToDate == null || nextPoint.returnToDate == null) return null;
            return (
              <polygon
                key={`band-${point.label}`}
                points={`${point.x},${point.yCurrent} ${nextPoint.x},${nextPoint.yCurrent} ${nextPoint.x},${nextPoint.yInvested} ${point.x},${point.yInvested}`}
                fill={
                  point.returnToDate >= 0
                    ? PROFIT_LOSS_COLORS.gainFillSoft
                    : PROFIT_LOSS_COLORS.lossFillSoft
                }
              />
            );
          })}
          <path
            d={currentPath}
            fill="none"
            stroke={INVESTMENT_CHART_SERIES_COLORS.currentValueHex}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d={investedPath}
            fill="none"
            stroke={INVESTMENT_CHART_SERIES_COLORS.investedHex}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {points.filter((point) =>
            point.index === 0 ||
            point.index === points.length - 1 ||
            (point.index % xAxisStep === 0 && points.length - 1 - point.index >= xAxisStep),
          ).map((point) => (
            <text
              key={`x-${point.label}`}
              x={point.x}
              y={chartHeight - padding.bottom + 20}
              textAnchor={point.index === 0 ? "start" : point.index === points.length - 1 ? "end" : "middle"}
              style={{ fontSize: 11, fill: theme.palette.text.secondary }}
            >
              {isYearlyView ? point.label : dayjs(point.label).format("MMM")}
            </text>
          ))}

          {isYearlyView && points.map((point) => (
            <rect
              key={`select-${point.label}`}
              x={Math.max(padding.left, point.x - plotWidth / Math.max(points.length - 1, 1) / 2)}
              y={padding.top}
              width={points.length === 1 ? plotWidth : plotWidth / (points.length - 1) / (point.index === 0 || point.index === points.length - 1 ? 2 : 1)}
              height={plotHeight}
              fill="transparent"
              role="button"
              tabIndex={0}
              aria-label={`View monthly breakdown for ${point.label}`}
              onMouseEnter={() => setHoveredIndex(point.index)}
              onMouseLeave={() => setHoveredIndex(null)}
              onFocus={() => setHoveredIndex(point.index)}
              onBlur={() => setHoveredIndex(null)}
              onClick={() => {
                setSelectedYear(point.label);
                setHoveredIndex(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedYear(point.label);
                  setHoveredIndex(null);
                }
              }}
              style={{ cursor: "pointer" }}
            />
          ))}

          {activePoint ? (
            <>
              <line
                x1={activePoint.x}
                y1={padding.top}
                x2={activePoint.x}
                y2={chartHeight - padding.bottom}
                stroke={theme.palette.action.disabled}
                strokeDasharray="4,4"
              />

              {activePoint.yCurrent !== null && <circle cx={activePoint.x} cy={activePoint.yCurrent} r={5} fill={INVESTMENT_CHART_SERIES_COLORS.currentValueHex} />}
              <circle cx={activePoint.x} cy={activePoint.yInvested} r={5} fill={INVESTMENT_CHART_SERIES_COLORS.investedHex} />
            </>
          ) : null}

          {points[points.length - 1].yCurrent !== null && <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].yCurrent ?? undefined}
            r={4}
            fill={INVESTMENT_CHART_SERIES_COLORS.currentValueHex}
          />}
          <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].yInvested}
            r={4}
            fill={INVESTMENT_CHART_SERIES_COLORS.investedHex}
          />

          {activePoint ? (
            <g style={{ pointerEvents: "none" }}>
              <rect
                x={tooltipX}
                y={tooltipY}
                width={tooltipWidth}
                height={tooltipHeight}
                rx="8"
                fill={CHART_TOOLTIP_COLORS.backgroundHex}
                stroke={CHART_TOOLTIP_COLORS.borderHex}
                opacity="0.98"
              />
              <text
                x={tooltipX + 12}
                y={tooltipY + 18}
                style={{ fontSize: 14, fill: CHART_TOOLTIP_COLORS.titleHex, fontWeight: 700 }}
              >
                {activePoint.label}
              </text>
              <text
                x={tooltipX + 12}
                y={tooltipY + 38}
                style={{ fontSize: 12, fill: CHART_TOOLTIP_COLORS.investedHex, fontWeight: 600 }}
              >
                Invested: {formatValue(activePoint.investedToDate)}
              </text>
              <text
                x={tooltipX + 12}
                y={tooltipY + 54}
                style={{ fontSize: 12, fill: CHART_TOOLTIP_COLORS.currentValueHex, fontWeight: 600 }}
              >
                Current: {activePoint.currentValueToDate == null ? "Unavailable" : formatValue(activePoint.currentValueToDate)}
              </text>
              <text
                x={tooltipX + 12}
                y={tooltipY + 70}
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                    fill: activePoint.returnToDate == null ? CHART_TOOLTIP_COLORS.mutedHex : getProfitLossTooltipHexColor(activePoint.returnToDate, "gain"),
                }}
              >
                Return: {activePoint.returnToDate != null && activePoint.returnToDate >= 0 ? "+" : ""}
                {activePoint.returnToDate == null ? "Unavailable" : formatValue(activePoint.returnToDate)}
                {activePoint.returnToDate != null && activePoint.investedToDate > 0
                  ? ` (${((activePoint.returnToDate / activePoint.investedToDate) * 100).toFixed(1)}%)`
                  : ""}
              </text>
              <text
                x={tooltipX + 12}
                y={tooltipY + 86}
                style={{ fontSize: 12, fill: CHART_TOOLTIP_COLORS.mutedHex }}
              >
                Snapshot-backed: {formatValue(activePoint.snapshotBackedValue)}
              </text>
            </g>
          ) : null}

          {!activePoint && points[points.length - 1].yCurrent !== null && <text
            x={points[points.length - 1].x - 12}
            y={(points[points.length - 1].yCurrent ?? 0) - 8}
            textAnchor="end"
            style={{
              fontSize: 11,
              fill: INVESTMENT_CHART_SERIES_COLORS.currentValueHex,
              fontWeight: 700,
            }}
          >
            Current
          </text>}
          {!activePoint && <text
            x={points[points.length - 1].x - 12}
            y={points[points.length - 1].yInvested - 8}
            textAnchor="end"
            style={{
              fontSize: 11,
              fill: INVESTMENT_CHART_SERIES_COLORS.investedHex,
              fontWeight: 700,
            }}
          >
            Invested
          </text>}
        </svg>
      </Box>

      <Box sx={{ display: "flex", justifyContent: "center", gap: 3, flexWrap: "wrap" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box
            sx={{
              width: 24,
              height: 2,
              backgroundColor: INVESTMENT_CHART_SERIES_COLORS.currentValueHex,
            }}
          />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            Current Value
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box
            sx={{
              width: 24,
              height: 2,
              backgroundColor: INVESTMENT_CHART_SERIES_COLORS.investedHex,
            }}
          />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            Total Invested
          </Typography>
        </Box>
      </Box>

    </Stack>
  );
}