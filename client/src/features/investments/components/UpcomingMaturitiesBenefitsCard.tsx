import { useMemo, useState } from "react";
import Icon from "@mdi/react";
import { mdiCalendarClock, mdiCashCheck, mdiCashMarker } from "@mdi/js";
import { Box, ButtonBase, Divider, Stack, Tooltip, Typography, useTheme } from "@mui/material";
import AppButton from "../../../components/common/AppButton";
import AppDrawer from "../../../components/drawers/AppDrawer";
import { SectionCard } from "../../../components/common";
import {
  getAnnualMaturityOutlook,
  getExpectedReceiptSummary,
  getUpcomingMaturitiesAndBenefits,
  type InvestmentUpcomingBenefitItem,
  type MaturityOutlookHorizon,
} from "../investments.selectors";
import type { Investment } from "../types/investment.types";
import dayjs from "dayjs";
import { CHART_TOOLTIP_COLORS, getStableSeriesColorMap } from "../../../colors";

export type MaturityPlanningBucket = "30d" | "90d" | "180d";

interface UpcomingMaturitiesBenefitsCardProps {
  investments: Investment[];
  formatCurrency: (value: number) => string;
  onSelectInvestment?: (investmentId: string | number, name: string) => void;
  sx?: Record<string, unknown>;
  contentSx?: Record<string, unknown>;
}

const BUCKET_CONFIG = {
  "30d": { label: "30 Days", rangeLabel: "Overdue & 0-30 Days", emptyDescription: "No overdue expected benefits or maturities or benefits due in the next 30 days." },
  "90d": { label: "90 Days", rangeLabel: "31-90 Days", emptyDescription: "No maturities or benefits due in the 31–90 day horizon." },
  "180d": { label: "180 Days", rangeLabel: "91-180 Days", emptyDescription: "No maturities or benefits due in the 91–180 day horizon." },
};

const groupItemsByMonth = (items: InvestmentUpcomingBenefitItem[]) => {
  const groups: Record<string, InvestmentUpcomingBenefitItem[]> = {};
  items.forEach((item) => {
    const group = item.daysUntil < 0 ? "Overdue" : dayjs(item.dueDate).format("MMMM YYYY");
    (groups[group] ??= []).push(item);
  });
  return groups;
};

export default function UpcomingMaturitiesBenefitsCard({
  investments, formatCurrency, onSelectInvestment, sx, contentSx,
}: UpcomingMaturitiesBenefitsCardProps) {
  const theme = useTheme();
  const receiptColors = getStableSeriesColorMap(["MATURITY", "BENEFIT"], "investments-expected-receipts", theme.palette.mode);
  const [activeBucket, setActiveBucket] = useState<MaturityPlanningBucket>("30d");
  const [horizon, setHorizon] = useState<MaturityOutlookHorizon>("5y");
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const annualData = useMemo(() => getAnnualMaturityOutlook(investments, horizon), [investments, horizon]);
  const bucketItems = useMemo(() => getUpcomingMaturitiesAndBenefits(investments, activeBucket), [investments, activeBucket]);
  const stats = getExpectedReceiptSummary(bucketItems);
  const annualItems = annualData.flatMap((point) => point.items);
  const annualStats = getExpectedReceiptSummary(annualItems);
  const annualMax = Math.max(...annualData.map((point) => point.total), 0);
  const maxAmount = Math.max(annualMax, 1);
  const axisStep = Math.max(1, Math.ceil((annualData.length - 1) / 3));
  const selectedPoint = annualData.find((point) => point.year === selectedYear);
  const config = BUCKET_CONFIG[activeBucket];

  const formatSeriesAmount = (items: InvestmentUpcomingBenefitItem[], amount: number, isMaturity: boolean) => {
    const seriesItems = items.filter((item) => (item.benefitType === "MATURITY") === isMaturity);
    return seriesItems.length > 0 && seriesItems.every((item) => item.amount === null)
      ? "Amount not recorded" : formatCurrency(amount);
  };

  const renderReceipts = (items: InvestmentUpcomingBenefitItem[], closeDrawer = false) => (
    <Stack spacing={2}>
      {Object.entries(groupItemsByMonth(items)).map(([month, receipts]) => (
        <Box key={month}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 0.5, color: "text.secondary" }}>
            <Icon path={mdiCalendarClock} size={0.65} />
            <Typography variant="caption" sx={{ textTransform: "uppercase", fontWeight: 600 }}>{month}</Typography>
          </Stack>
          {receipts.map((item) => (
            <ButtonBase key={item.id} component={onSelectInvestment ? "button" : "div"}
              onClick={onSelectInvestment ? () => {
                if (closeDrawer) setSelectedYear(null);
                onSelectInvestment(item.investmentId, `${item.productName} (${item.benefitLabel})`);
              } : undefined}
              sx={{ width: "100%", py: 1.5, px: 0.5, textAlign: "left", justifyContent: "space-between", gap: 1,
                borderBottom: "1px solid", borderColor: "divider", flexWrap: "wrap",
                "&:hover": { bgcolor: "action.hover" }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" } }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0, flex: "1 1 140px" }}>
                <Box sx={{ display: "flex", flexShrink: 0, color: item.benefitType === "MATURITY" ? "primary.main" : "info.main" }}>
                  <Icon path={item.benefitType === "MATURITY" ? mdiCashCheck : mdiCashMarker} size={0.8} />
                </Box>
                <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.productName}</Typography>
                  <Typography variant="caption" color="text.secondary">{item.institutionName} · {item.benefitLabel}</Typography>
                  {closeDrawer && <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{dayjs(item.dueDate).format("D MMM YYYY")}</Typography>}
                </Box>
              </Stack>
              <Box sx={{ textAlign: "right", ml: "auto" }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.amount === null ? "Amount not recorded" : formatCurrency(item.amount)}</Typography>
                <Typography variant="caption" color={item.daysUntil < 0 ? "warning.main" : "text.secondary"}>
                  {item.daysUntil < 0 ? `${Math.abs(item.daysUntil)} ${item.daysUntil === -1 ? "day" : "days"} overdue`
                    : item.daysUntil === 0 ? "Today" : item.daysUntil === 1 ? "Tomorrow" : `in ${item.daysUntil} days`}
                </Typography>
              </Box>
            </ButtonBase>
          ))}
        </Box>
      ))}
    </Stack>
  );

  return (
    <>
      <SectionCard title="Maturity & Benefit Outlook" sx={sx} contentSx={contentSx}
        info="Annual recorded expected receipts: remaining current year plus the next 5 or 10 calendar years, or all known dates. Scheduled contractual insurance benefits are included regardless of accounting treatment; coverage and contingent death/surrender payouts are excluded. Received/cancelled records and overdue amounts are excluded from annual totals. Missing maturity amounts are never inferred from portfolio value. Select a year for exact records. Near-term windows are independent and retain overdue expected benefits.">
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary">Expected future receipts</Typography>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                {annualStats.unrecordedCount > 0 && annualStats.unrecordedCount === annualItems.length ? "Amount not recorded" : formatCurrency(annualStats.total)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {annualData[0].year}-{annualData[annualData.length - 1].year}
                {annualStats.unrecordedCount > 0 ? ` · ${annualStats.unrecordedCount} amounts not recorded` : ""}
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.25} sx={{ alignSelf: "start", flexWrap: "wrap" }} aria-label="Annual outlook horizon">
              {(["5y", "10y", "all"] as MaturityOutlookHorizon[]).map((value) => (
                <AppButton key={value} size="small" variant={horizon === value ? "contained" : "text"} aria-pressed={horizon === value}
                  onClick={() => { setHorizon(value); setSelectedYear(null); }} sx={{ minWidth: 36, px: 0.75 }}>
                  {value === "all" ? "All known" : value === "5y" ? "5Y" : "10Y"}
                </AppButton>
              ))}
            </Stack>
          </Stack>
          {annualItems.length === 0 ? <Typography color="text.secondary" variant="body2">No known future receipts in this outlook.</Typography> : (
            <Box role="group" aria-label="Annual expected maturity and contractual benefit receipts"
              sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: 1, minWidth: 0 }}>
              <Stack sx={{ justifyContent: "space-between", pb: "28px" }}>
                {[annualMax, annualMax / 2, 0].map((amount, index) => <Typography key={index} variant="caption" color="text.secondary" sx={{ visibility: annualMax === 0 && index !== 2 ? "hidden" : "visible" }}>{formatCurrency(amount)}</Typography>)}
              </Stack>
              <Box sx={{ position: "relative", minWidth: 0, aspectRatio: "1.6", minHeight: 160 }}>
                <Box aria-hidden="true" sx={{ position: "absolute", inset: "0 0 28px", display: "flex", flexDirection: "column", justifyContent: "space-between", pointerEvents: "none" }}>
                  {[0, 1, 2].map((line) => <Box key={line} sx={{ borderTop: "1px solid", borderColor: "divider" }} />)}
                </Box>
                <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${annualData.length}, minmax(0, 1fr))`, height: "100%" }}>
                  {annualData.map((point, index) => (
                    <Tooltip key={point.year} enterTouchDelay={0} describeChild
                      slotProps={{ tooltip: { sx: { bgcolor: CHART_TOOLTIP_COLORS.backgroundHex, color: CHART_TOOLTIP_COLORS.labelHex, border: `1px solid ${CHART_TOOLTIP_COLORS.borderHex}`, p: 1.5, maxWidth: "min(320px, calc(100vw - 32px))", overflowWrap: "anywhere" } } }}
                      title={<Box>
                        <Typography sx={{ fontSize: 14, fontWeight: 700, color: CHART_TOOLTIP_COLORS.titleHex }}>{point.year} · Expected receipts</Typography>
                        <Typography sx={{ fontSize: 12, color: CHART_TOOLTIP_COLORS.neutralHex }}>Maturities {formatCurrency(point.maturityAmount)}; Benefits {formatCurrency(point.benefitAmount)}; Total {formatCurrency(point.total)}</Typography>
                        {point.unrecordedCount > 0 && <Typography sx={{ fontSize: 12, color: CHART_TOOLTIP_COLORS.mutedHex }}>{point.unrecordedCount} amounts not recorded</Typography>}
                      </Box>}>
                      <ButtonBase onClick={() => setSelectedYear(point.year)}
                        aria-label={`${point.year}: ${formatCurrency(point.total)} recorded expected receipts; ${point.items.length} events; ${point.unrecordedCount} amounts not recorded; view records`}
                        sx={{ display: "grid", gridTemplateRows: "minmax(0, 1fr) 28px", alignItems: "stretch", height: "100%", minWidth: 0, borderRadius: 1, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" } }}>
                        <Box sx={{ display: "flex", alignItems: "end", justifyContent: "center", height: "100%", minHeight: 0 }}>
                          <Box sx={{ width: "75%", height: `${point.total / maxAmount * 100}%`, display: "flex", flexDirection: "column", borderRadius: "3px 3px 0 0", overflow: "hidden" }}>
                            <Box sx={{ flex: point.benefitAmount, bgcolor: receiptColors.get("BENEFIT") }} />
                            <Box sx={{ flex: point.maturityAmount, bgcolor: receiptColors.get("MATURITY") }} />
                          </Box>
                        </Box>
                        <Typography variant="caption" noWrap sx={{ width: "max-content", justifySelf: index === 0 ? "start" : index === annualData.length - 1 ? "end" : "center",
                          visibility: index === 0 || index === annualData.length - 1 || (index % axisStep === 0 && annualData.length - 1 - index >= axisStep) ? "visible" : "hidden" }}>{point.year}</Typography>
                      </ButtonBase>
                    </Tooltip>
                  ))}
                </Box>
              </Box>
            </Box>
          )}
          <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap" }}>
            {[["MATURITY", "Maturities"], ["BENEFIT", "Benefits"]].map(([key, label]) => (
              <Stack key={key} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: receiptColors.get(key) }} />
                <Typography variant="caption" color="text.secondary">{label}</Typography>
              </Stack>
            ))}
          </Stack>
          <Divider />
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Upcoming Receipts</Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }} aria-label="Near-term receipt window">
            {(["30d", "90d", "180d"] as MaturityPlanningBucket[]).map((bucket) => (
              <AppButton key={bucket} size="small" variant={activeBucket === bucket ? "contained" : "text"}
                aria-pressed={activeBucket === bucket} onClick={() => setActiveBucket(bucket)} sx={{ px: 1, fontSize: "10px" }}>
                {BUCKET_CONFIG[bucket].rangeLabel}
              </AppButton>
            ))}
          </Box>
          {bucketItems.length === 0 ? (
            <Box>
              <Typography variant="body2">{`No items in ${config.label} window`}</Typography>
              <Typography variant="caption" color="text.secondary">{config.emptyDescription}</Typography>
            </Box>
          ) : (
            <>
              <Box sx={{ px: 1.5, py: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="caption" color="text.secondary">{bucketItems.length} {bucketItems.length === 1 ? "Event" : "Events"} Due</Typography>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>{stats.unrecordedCount === bucketItems.length ? "Amount not recorded" : formatCurrency(stats.total)}</Typography>
                {stats.unrecordedCount > 0 && <Typography variant="caption" color="text.secondary">{stats.unrecordedCount} amounts not recorded</Typography>}
                <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1, flexWrap: "wrap", mt: 1 }}>
                  <Box><Typography variant="caption" color="text.secondary">Maturity</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{formatSeriesAmount(bucketItems, stats.maturityAmount, true)}</Typography></Box>
                  <Box><Typography variant="caption" color="text.secondary">Benefits</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{formatSeriesAmount(bucketItems, stats.benefitAmount, false)}</Typography></Box>
                </Stack>
              </Box>
              {renderReceipts(bucketItems)}
            </>
          )}
        </Stack>
      </SectionCard>
      <AppDrawer open={selectedYear !== null} onClose={() => setSelectedYear(null)} title={`${selectedYear ?? ""} Expected Receipts`}
        footer={selectedPoint ? (
          <Stack spacing={0.5}>
            <Typography variant="body2">Maturities: {formatSeriesAmount(selectedPoint.items, selectedPoint.maturityAmount, true)}</Typography>
            <Typography variant="body2">Benefits: {formatSeriesAmount(selectedPoint.items, selectedPoint.benefitAmount, false)}</Typography>
            <Typography sx={{ fontWeight: 700 }}>Recorded expected total: {formatCurrency(selectedPoint.total)}</Typography>
            {selectedPoint.unrecordedCount > 0 && <Typography variant="caption" color="text.secondary">{selectedPoint.unrecordedCount} amounts not recorded</Typography>}
          </Stack>
        ) : null}>
        {selectedPoint?.items.length ? renderReceipts(selectedPoint.items, true) : <Typography color="text.secondary">No expected receipts for this year.</Typography>}
      </AppDrawer>
    </>
  );
}