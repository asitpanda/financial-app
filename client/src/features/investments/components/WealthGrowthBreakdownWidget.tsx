import { Alert, Box, Divider, Stack, Tooltip, Typography, useTheme } from "@mui/material";
import { SectionCard } from "../../../components/common";
import { CHART_TOOLTIP_COLORS, getInvestmentChartSeriesColors, getProfitLossHexColor, getProfitLossTooltipHexColor, getStableSeriesColorMap } from "../../../colors";
import { useDateFormatter } from "../../../utils/date";
import { useCurrencyFormatter } from "../../../utils/currency";
import type { InvestmentWealthGrowthBreakdown } from "../types/investment.types";

interface WealthGrowthBreakdownWidgetProps {
  periods?: InvestmentWealthGrowthBreakdown[];
  formatCurrency: (value: number) => string;
}

export default function WealthGrowthBreakdownWidget({ periods = [], formatCurrency }: WealthGrowthBreakdownWidgetProps) {
  const theme = useTheme();
  const formatDate = useDateFormatter();
  const formatCompactCurrency = useCurrencyFormatter();
  const period = periods.find((item) => item.key === "since-onboarding");
  const amount = (value: number | null, signed = false) => value == null
    ? "Unavailable" : `${signed && value > 0 ? "+" : ""}${formatCurrency(value)}`;
  const chartAmount = (value: number, signed = false) => `${signed && value > 0 ? "+" : ""}${formatCompactCurrency(value, period?.currency, { notation: "compact", maximumFractionDigits: 1 })}`;
  const performanceColor = (value: number | null) => value == null || value === 0
    ? theme.palette.text.secondary : getProfitLossHexColor(value, "neutral", theme.palette.mode);
  const seriesColors = getInvestmentChartSeriesColors(theme.palette.mode);
  const categoryColors = getStableSeriesColorMap(
    ["opening-wealth", "newly-onboarded-wealth", "withdrawals-receipts"],
    "wealth-growth-breakdown",
    theme.palette.mode,
  );
  const components = period ? [
    { label: "Opening", name: "Opening Wealth", value: period.openingWealth, total: true, color: categoryColors.get("opening-wealth") },
    ...(period.newlyOnboardedWealth !== 0 ? [{ label: "Onboarded", name: "Newly Onboarded Wealth", value: period.newlyOnboardedWealth, total: false, color: categoryColors.get("newly-onboarded-wealth") }] : []),
    { label: "Funding", name: "Additional Contributions", value: period.contributions, total: false, color: seriesColors.investedHex },
    { label: "Receipts", name: "Withdrawals & Receipts", value: period.receipts == null ? null : -period.receipts, total: false, color: categoryColors.get("withdrawals-receipts") },
    { label: "P/L", name: "Investment P/L", value: period.periodProfitLoss, total: false, color: performanceColor(period.periodProfitLoss) },
    { label: "Current", name: "Current Wealth", value: period.currentWealth, total: true, color: seriesColors.currentValueHex },
  ] : [];
  const complete = components.length > 0 && components.every((component) => component.value != null);
  let runningValue = 0;
  const bars = components.map((component) => {
    const start = component.total ? 0 : runningValue;
    const end = component.total ? component.value ?? 0 : runningValue + (component.value ?? 0);
    runningValue = end;
    return { ...component, start, end };
  });
  const minimum = Math.min(0, ...bars.flatMap((bar) => [bar.start, bar.end]));
  const maximum = Math.max(1, ...bars.flatMap((bar) => [bar.start, bar.end]));
  const yPosition = (value: number) => 28 + (maximum - value) / (maximum - minimum) * 164;
  const width = 480;
  const left = 58;
  const step = (width - left - 12) / Math.max(bars.length, 1);
  const barWidth = step * 0.62;

  return (
    <SectionCard
      title="Wealth Growth Breakdown"
      info={[
        "Opening-to-closing wealth bridge for recorded non-protection holdings, including settled history.",
        period ? `Period: Since Onboarding, ${formatDate(period.from.slice(0, 10))} to ${formatDate(period.to.slice(0, 10))}. History: Partial.` : "",
        period ? `Source of Value: ${amount(period.valueSources.snapshotBackedValue)} snapshot-backed; ${amount(period.valueSources.estimatedValue)} estimated across ${period.valueSources.estimatedCount} closing holdings.` : "",
        period?.estimated ? "Opening, onboarding or closing wealth includes estimates; dependent P/L is estimated, not observed performance." : "",
        "Since Onboarding begins at the end of the first recorded onboarding day (UTC); later historical onboarding is separate from funding. Wealth growth includes net funding and is not investment return. Unlinked internal transfers cannot be reliably eliminated. Estimates use the shared portfolio valuation engine.",
      ].filter(Boolean).join(" ")}
      action={period?.estimated ? <Typography variant="caption" color="text.secondary">Estimated</Typography> : undefined}
      sx={{ minWidth: 0, display: "flex", flexDirection: "column" }}
      contentSx={{ pr: 1.5 }}
    >
      {!period ? <Alert severity="info" variant="outlined">Breakdown unavailable: no eligible single-currency history.</Alert> : (
        <Stack spacing={1} sx={{ minWidth: 0 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1 }}>
            {[
              { label: "Opening wealth", value: period.openingWealth },
              { label: "Current wealth", value: period.currentWealth },
              { label: "Wealth growth", value: period.wealthGrowth },
            ].map((item) => <Box key={item.label} sx={{ minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary">{item.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere", color: "text.primary" }}>
                {amount(item.value, item.label === "Wealth growth")}
                {item.label === "Wealth growth" && <Typography component="span" variant="caption" sx={{ color: "inherit", fontWeight: 700, ml: 0.5, whiteSpace: "nowrap" }}>
                  {" "}
                  {period.wealthGrowthPercentage != null ? `${period.wealthGrowthPercentage > 0 ? "+" : ""}${period.wealthGrowthPercentage.toFixed(1)}%` : "Percentage unavailable"}
                </Typography>}
              </Typography>
            </Box>)}
          </Box>
          {complete ? <Box sx={{ width: "100%", aspectRatio: `${width} / 236`, flexShrink: 0, minWidth: 0 }}>
            <svg viewBox={`0 0 ${width} 236`} style={{ display: "block", width: "100%", height: "100%" }} role="img" aria-label="Opening-to-current wealth waterfall">
              <title>Wealth Growth Breakdown</title>
              <desc>{components.map((component) => `${component.name}: ${amount(component.value, !component.total)}`).join("; ")}</desc>
              {[0, 0.5, 1].map((fraction) => {
                const value = minimum + (maximum - minimum) * fraction;
                const vertical = yPosition(value);
                return <g key={fraction}>
                  <line x1={left} x2={width - 12} y1={vertical} y2={vertical} stroke={theme.palette.divider} />
                  <text x={left - 6} y={vertical} textAnchor="end" dominantBaseline="middle" fill={theme.palette.text.secondary} fontSize={18}>{chartAmount(value)}</text>
                </g>;
              })}
              {bars.map((bar, index) => {
                const horizontal = left + index * step + (step - barWidth) / 2;
                const top = Math.min(yPosition(bar.start), yPosition(bar.end));
                const context = `${period.estimated ? "Estimated endpoints and dependent P/L. " : ""}Partial recorded history.${period.unavailableReasons.length ? ` ${period.unavailableReasons.join(" ")}` : ""}`;
                return <Tooltip key={bar.name} title={<Box>
                  <Typography sx={{ fontSize: 14, fontWeight: 700, color: CHART_TOOLTIP_COLORS.titleHex }}>{bar.name}</Typography>
                  <Typography sx={{ fontSize: 12, fontWeight: 600, color: bar.name === "Investment P/L" && bar.value != null ? getProfitLossTooltipHexColor(bar.value) : CHART_TOOLTIP_COLORS.neutralHex }}>{amount(bar.value, !bar.total)}</Typography>
                  <Typography sx={{ fontSize: 12, color: CHART_TOOLTIP_COLORS.mutedHex }}>{context}</Typography>
                </Box>} enterTouchDelay={0} describeChild slotProps={{
                  tooltip: { sx: { bgcolor: CHART_TOOLTIP_COLORS.backgroundHex, color: CHART_TOOLTIP_COLORS.labelHex, border: `1px solid ${CHART_TOOLTIP_COLORS.borderHex}`, borderRadius: 1, p: 1.5, maxWidth: "min(320px, calc(100vw - 32px))", overflowWrap: "anywhere" } },
                  popper: { modifiers: [{ name: "preventOverflow", options: { padding: 16 } }] },
                }}>
                  <g tabIndex={0} role="group" aria-label={`${bar.name}: ${amount(bar.value, !bar.total)}`}>
                  <title>{bar.name}: {amount(bar.value, !bar.total)}</title>
                  <rect x={horizontal} y={top} width={barWidth} height={Math.max(1, Math.abs(yPosition(bar.start) - yPosition(bar.end)))} rx={2} fill={bar.color} />
                  {index < bars.length - 1 && <line x1={horizontal + barWidth} x2={horizontal + step} y1={yPosition(bar.end)} y2={yPosition(bar.end)} stroke={theme.palette.text.disabled} strokeDasharray="4 3" />}
                  <text x={horizontal + barWidth / 2} y={Math.max(18, top - 7)} textAnchor="middle" fill={bar.name === "Investment P/L" ? performanceColor(bar.value) : theme.palette.text.primary} fontSize={18}>{chartAmount(bar.value ?? 0, !bar.total)}</text>
                  <text x={horizontal + barWidth / 2} y={216} textAnchor="middle" fill={theme.palette.text.primary} fontSize={bars.length > 5 ? 16 : 18}>{bar.label}</text>
                  </g>
                </Tooltip>;
              })}
            </svg>
          </Box> : <Alert severity="info" variant="outlined">A complete waterfall is unavailable. Known amounts remain below.</Alert>}
          <Divider />
          {!complete && components.map((component) => <Box key={component.name} sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="caption">{component.name}</Typography>
            <Typography variant="caption" sx={{ color: component.name === "Investment P/L" ? performanceColor(component.value) : "text.primary" }}>{amount(component.value, !component.total)}</Typography>
          </Box>)}
          {[
            { label: "Net additional funding", value: period.netAdditionalFunding },
            { label: period.estimated ? "Estimated investment P/L" : "Investment P/L", value: period.periodProfitLoss },
          ].map((item) => <Box key={item.label} sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="body2">{item.label}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, color: item.label.includes("P/L") ? performanceColor(item.value) : "text.primary" }}>{amount(item.value, true)}</Typography>
          </Box>)}
          {period.fundingPercentage != null && period.gainPercentage != null && <Box>
            <Box role="img" aria-label={`${period.fundingPercentage.toFixed(1)}% net funding, ${period.gainPercentage.toFixed(1)}% investment gains`} sx={{ display: "flex", height: 10, overflow: "hidden", borderRadius: 0.5 }}>
              <Box sx={{ width: `${period.fundingPercentage}%`, bgcolor: seriesColors.investedHex }} />
              <Box sx={{ width: `${period.gainPercentage}%`, bgcolor: performanceColor(period.periodProfitLoss) }} />
            </Box>
            <Typography variant="caption" color="text.secondary">{period.fundingPercentage.toFixed(1)}% Funding / {period.gainPercentage.toFixed(1)}% Gains</Typography>
          </Box>}
          {period.unavailableReasons.map((reason) => <Typography key={reason} variant="caption" color="text.secondary">{reason}</Typography>)}
        </Stack>
      )}
    </SectionCard>
  );
}