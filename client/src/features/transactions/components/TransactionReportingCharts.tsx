import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { Alert, Box, Tooltip, Typography, useTheme } from "@mui/material";
import { CHART_TOOLTIP_COLORS, getCashMovementChartSeriesColors } from "../../../colors";
import { useCurrencyFormatter } from "../../../utils/currency";
import { useDateFormatter } from "../../../utils/date";
import { getTransactionReportingDate } from "../transactions.selectors";
import type { TransactionReportingResponse } from "../transaction.types";

function ReportingTooltip({ title, children }: { title: ReactNode; children: ReactElement }) {
  return (
    <Tooltip
      title={title}
      describeChild
      placement="top"
      enterTouchDelay={0}
      leaveTouchDelay={3000}
      slotProps={{
        tooltip: {
          sx: {
            bgcolor: CHART_TOOLTIP_COLORS.backgroundHex,
            color: CHART_TOOLTIP_COLORS.labelHex,
            border: "1px solid",
            borderColor: CHART_TOOLTIP_COLORS.borderHex,
            borderRadius: 1,
            px: 1.5,
            py: 1,
            maxWidth: "min(340px, calc(100vw - 32px))",
            maxHeight: "calc(100dvh - 32px)",
            overflowY: "auto",
          },
        },
        popper: { modifiers: [{ name: "preventOverflow", options: { padding: 8 } }] },
      }}
    >
      {children}
    </Tooltip>
  );
}

type TrendSeries = { key: "cashBalance" | "moneyIn" | "moneyOut"; label: string };
type TrendPoint = {
  key: string;
  timestamp: number;
  label: string;
  title: string;
  values: Array<number | null>;
};

export function TransactionTrendChart({
  report,
  kind,
}: {
  report: TransactionReportingResponse;
  kind: "balance" | "flow";
}) {
  const theme = useTheme();
  const formatCurrency = useCurrencyFormatter();
  const formatDate = useDateFormatter();
  const [chartElement, setChartElement] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 600, height: 320 });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  useEffect(() => {
    if (!chartElement) return;
    const updateSize = ({ width, height }: { width: number; height: number }) => {
      if (width > 0 && height > 0) {
        setSize((previous) => previous.width === width && previous.height === height ? previous : { width, height });
      }
    };
    updateSize(chartElement.getBoundingClientRect());
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => updateSize(entry.contentRect));
    observer.observe(chartElement);
    return () => observer.disconnect();
  }, [chartElement]);

  const { context } = report;
  const currency = context.currency;
  const colors = getCashMovementChartSeriesColors(theme.palette.mode);
  const amountLabel = (value: number | null) => value == null || !Number.isFinite(value) || !currency
    ? "Unavailable"
    : formatCurrency(value, currency, { maximumFractionDigits: 20 });
  const dateLabel = (value: string) => formatDate(getTransactionReportingDate(value, context.timezone));
  const periodLabel = (period: TransactionReportingResponse["cashFlowTrend"][number]) =>
    context.granularity === "DAY" ? dateLabel(period.from) : period.label;
  const series: TrendSeries[] = kind === "balance"
    ? [{ key: "cashBalance", label: "Cash balance" }]
    : [{ key: "moneyIn", label: "Money In" }, { key: "moneyOut", label: "Money Out" }];
  const points: TrendPoint[] = kind === "balance"
    ? report.cashBalanceTrend.map((point, index) => ({
      key: `${point.position}-${point.date}`,
      timestamp: new Date(point.date).getTime(),
      label: point.position === "opening" ? "Opening"
        : report.cashFlowTrend[index - 1] ? periodLabel(report.cashFlowTrend[index - 1]) : dateLabel(point.date),
      title: `${point.position === "opening" ? "Opening (before start)" : "Closing"}: ${dateLabel(point.date)}`,
      values: [point.balance],
    }))
    : report.cashFlowTrend.map((point) => ({
      key: point.key,
      timestamp: new Date(point.from).getTime(),
      label: periodLabel(point),
      title: `${dateLabel(point.from)} - ${dateLabel(point.to)}`,
      values: [point.moneyIn, point.moneyOut],
    }));
  const amounts = points.flatMap((point) => point.values)
    .filter((value): value is number => value != null && Number.isFinite(value));

  if (!currency || context.multiCurrency) {
    return <Alert severity="info">Select a single-currency account scope to view this chart.</Alert>;
  }
  if (!points.length || !amounts.length) {
    return <Alert severity="info">{kind === "balance" ? "Verified cash balance history is unavailable for this period." : "Verified cash flow history is unavailable for this period."}</Alert>;
  }
  if (kind === "flow" && points.every((point) => point.values.every((value) => value === 0))) {
    return <Alert severity="info">No recorded {context.accountId == null ? "external " : ""}cash movements in this period.</Alert>;
  }

  const { width, height } = size;
  const padding = { left: 88, right: 16, top: 16, bottom: 40 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);
  const minimum = Math.min(0, ...amounts);
  const maximum = Math.max(1, ...amounts);
  const y = (value: number) => padding.top + (maximum - value) / (maximum - minimum) * plotHeight;
  const firstTime = points[0].timestamp;
  const lastTime = points[points.length - 1].timestamp;
  const slotWidth = plotWidth / points.length;
  const x = (index: number) => kind === "flow" ? padding.left + slotWidth * (index + 0.5)
    : padding.left + (lastTime === firstTime ? 0.5 : (points[index].timestamp - firstTime) / (lastTime - firstTime)) * plotWidth;
  const labelIndexes = [0];
  for (let index = 1; index < points.length - 1; index += 1) {
    if (x(index) - x(labelIndexes[labelIndexes.length - 1]) >= 100
      && x(points.length - 1) - x(index) >= 100) labelIndexes.push(index);
  }
  if (points.length > 1) labelIndexes.push(points.length - 1);
  let connected = false;
  const linePath = kind === "balance" ? points.map((point, index) => {
    const value = point.values[0];
    if (value == null || !Number.isFinite(value)) {
      connected = false;
      return "";
    }
    const segment = `${connected ? "L" : "M"} ${x(index)} ${y(value)}`;
    connected = true;
    return segment;
  }).join(" ") : "";

  return (
    <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, minWidth: 0 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 1, flexShrink: 0 }}>
        {series.map((item) => (
          <Typography key={item.key} variant="caption" sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box component="span" sx={{ width: 16, height: kind === "balance" ? 3 : 10, bgcolor: colors[item.key] }} />
            {item.label}
          </Typography>
        ))}
      </Box>
      <Box ref={setChartElement} sx={{
        position: "relative", flex: 1, minHeight: 0, minWidth: 0,
        "& [tabindex]:focus-visible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label={kind === "balance" ? "Historical cash balances by reporting date" : "Money In and Money Out by reporting period"}
          style={{ display: "block", position: "absolute", inset: 0, width: "100%", height: "100%" }}
        >
          {Array.from({ length: 5 }, (_, index) => {
            const value = minimum + (maximum - minimum) * index / 4;
            return (
              <g key={index} aria-hidden="true">
                <line x1={padding.left} x2={width - padding.right} y1={y(value)} y2={y(value)} stroke={theme.palette.divider} />
                <text x={padding.left - 8} y={y(value)} dominantBaseline="middle" textAnchor="end" fill={theme.palette.text.secondary} fontSize={11}>
                  {formatCurrency(value, currency, { notation: "compact", maximumFractionDigits: 1 })}
                </text>
              </g>
            );
          })}
          <line x1={padding.left} x2={width - padding.right} y1={y(0)} y2={y(0)} stroke={theme.palette.text.secondary} aria-hidden="true" />
          {kind === "balance" ? <path d={linePath} fill="none" stroke={colors.cashBalance} strokeWidth={2.5} aria-hidden="true" /> : null}
          {points.map((point, index) => {
            const left = kind === "flow" ? padding.left + index * slotWidth
              : index === 0 ? padding.left : (x(index - 1) + x(index)) / 2;
            const right = kind === "flow" ? left + slotWidth
              : index === points.length - 1 ? width - padding.right : (x(index) + x(index + 1)) / 2;
            const description = `${point.title}. ${series.map((item, seriesIndex) => `${item.label}: ${amountLabel(point.values[seriesIndex])}`).join(". ")}`;
            return (
              <ReportingTooltip key={point.key} title={
                <Box>
                  <Typography variant="body2" sx={{ color: CHART_TOOLTIP_COLORS.titleHex, fontWeight: 700, mb: 0.5 }}>{point.title}</Typography>
                  {series.map((item, seriesIndex) => (
                    <Typography key={item.key} variant="caption" component="div" sx={{
                      color: CHART_TOOLTIP_COLORS[`${item.key}Hex`], fontWeight: 600,
                    }}>
                      {item.label}: {amountLabel(point.values[seriesIndex])}
                    </Typography>
                  ))}
                  <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>
                    Partial recorded history | {context.timezone}
                  </Typography>
                  {point.values.some((value) => value == null) ? (
                    <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>Unavailable values are not plotted or assumed zero.</Typography>
                  ) : null}
                </Box>
              }>
                <g
                  tabIndex={0}
                  role="img"
                  aria-label={description}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() => setActiveIndex(null)}
                  onTouchStart={() => setActiveIndex(index)}
                >
                  <rect x={left} y={padding.top} width={Math.max(1, right - left)} height={plotHeight} fill="transparent" />
                  {activeIndex === index ? <line x1={x(index)} x2={x(index)} y1={padding.top} y2={height - padding.bottom} stroke={theme.palette.text.secondary} strokeDasharray="3 3" /> : null}
                  {point.values.map((value, seriesIndex) => {
                    if (value == null || !Number.isFinite(value)) return null;
                    if (kind === "balance") {
                      return <circle key={series[seriesIndex].key} cx={x(index)} cy={y(value)} r={activeIndex === index ? 5 : 3} fill={colors.cashBalance} />;
                    }
                    const barWidth = Math.min(28, slotWidth * 0.32);
                    return <rect key={series[seriesIndex].key}
                      x={x(index) + (seriesIndex === 0 ? -barWidth - 1 : 1)}
                      y={Math.min(y(value), y(0))}
                      width={barWidth}
                      height={Math.abs(y(value) - y(0))}
                      fill={colors[series[seriesIndex].key]}
                    />;
                  })}
                </g>
              </ReportingTooltip>
            );
          })}
          {labelIndexes.map((index) => (
            <text key={points[index].key} x={x(index)} y={height - 12} fill={theme.palette.text.secondary} fontSize={11}
              textAnchor={points.length === 1 ? "middle" : index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}>
              {points[index].label}
            </text>
          ))}
        </svg>
      </Box>
    </Box>
  );
}

export function TransactionMovementBreakdown({ report }: { report: TransactionReportingResponse }) {
  const theme = useTheme();
  const formatCurrency = useCurrencyFormatter();
  const colors = getCashMovementChartSeriesColors(theme.palette.mode);
  const amountLabel = (value: number | null) => value == null || !Number.isFinite(value) || !report.context.currency
    ? "Unavailable"
    : formatCurrency(value, report.context.currency, { maximumFractionDigits: 20 });
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 3 }}>
      {(["moneyIn", "moneyOut"] as const).map((direction) => (
        <Box key={direction} sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 2 }}>
            <Typography component="h3" variant="body2" sx={{ fontWeight: 700 }}>{direction === "moneyIn" ? "Money In" : "Money Out"}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{amountLabel(report.kpis[direction])}</Typography>
          </Box>
          {report.kpis[direction] === 0 ? (
            <Typography color="text.secondary" variant="body2">No recorded {direction === "moneyIn" ? "inflows" : "outflows"} in this period.</Typography>
          ) : report.financialMovementBreakdown[direction].map((item) => {
            const share = item.percentage == null ? "Share unavailable" : `${item.percentage.toFixed(1)}%`;
            return (
              <ReportingTooltip key={item.key} title={
                <Box>
                  <Typography variant="body2" sx={{ color: CHART_TOOLTIP_COLORS.titleHex, fontWeight: 700, mb: 0.5 }}>{item.label}</Typography>
                  <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS[`${direction}Hex`], fontWeight: 600 }}>{amountLabel(item.amount)}</Typography>
                  <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>{share}</Typography>
                  {item.amount == null ? <Typography variant="caption" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>Recorded movements could not be fully verified.</Typography> : null}
                </Box>
              }>
                <Box tabIndex={0} role="img" aria-label={`${item.label}: ${amountLabel(item.amount)}, ${share}`} sx={{
                  mb: 2, borderRadius: 0.5,
                  "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 3 },
                }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", columnGap: 1, mb: 0.5 }}>
                    <Typography variant="body2">{item.label}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{amountLabel(item.amount)}</Typography>
                  </Box>
                  <Box sx={{ height: 8, bgcolor: "action.hover", borderRadius: 0.5, overflow: "hidden" }} aria-hidden="true">
                    {item.amount != null && item.percentage != null ? (
                      <Box sx={{ height: "100%", width: `${Math.min(100, Math.max(0, item.percentage))}%`, bgcolor: colors[direction] }} />
                    ) : null}
                  </Box>
                  <Typography variant="caption" color="text.secondary">{share}</Typography>
                </Box>
              </ReportingTooltip>
            );
          })}
        </Box>
      ))}
    </Box>
  );
}
