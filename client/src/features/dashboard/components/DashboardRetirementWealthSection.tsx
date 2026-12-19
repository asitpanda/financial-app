import { Alert, Box, Button, LinearProgress, Tooltip, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { CHART_TOOLTIP_COLORS, getInvestmentChartSeriesColors } from '../../../colors';
import { useState } from 'react';
import { SectionCard } from '../../../components/common';
import { useCurrencyFormatter } from '../../../utils/currency';
import type { InvestmentDashboardCategoryPerformanceRow } from '../../investments/types/investment.types';

interface DashboardRetirementWealthSectionProps {
  height?: number;
  bucket?: InvestmentDashboardCategoryPerformanceRow;
  currency?: string;
  monthlyPlannedFunding?: number | null;
  fundingMonth?: string;
  wealthShare?: number | null;
  loading: boolean;
  unavailable: boolean;
  onOpenInvestments: () => void;
}

export default function DashboardRetirementWealthSection({
  height, bucket, currency, monthlyPlannedFunding, fundingMonth, wealthShare, loading, unavailable, onOpenInvestments,
}: DashboardRetirementWealthSectionProps) {
  const theme = useTheme();
  const seriesColors = getInvestmentChartSeriesColors(theme.palette.mode);
  const [followCursor, setFollowCursor] = useState(true);
  const formatCurrency = useCurrencyFormatter();
  const amount = (value?: number | null) => value == null || !Number.isFinite(value)
    ? 'Unavailable' : formatCurrency(value, currency);
  const returnAmount = bucket?.returnAmount != null && Number.isFinite(bucket.returnAmount) ? bucket.returnAmount : null;
  const returnPercentage = returnAmount != null && bucket != null && Number.isFinite(bucket.invested) && bucket.invested > 0 && bucket.returnPercentage != null && Number.isFinite(bucket.returnPercentage) ? bucket.returnPercentage : null;
  const knownShare = wealthShare != null && Number.isFinite(wealthShare) && wealthShare >= 0;
  const trend = Array.isArray(bucket?.sparkline) ? bucket.sparkline : [];
  const knownValues = trend.filter((value): value is number => value != null && Number.isFinite(value));
  const hasTrend = knownValues.length >= 2;
  const minimum = Math.min(0, ...knownValues);
  const maximum = Math.max(1, ...knownValues);
  const yForValue = (value: number) => 8 + ((maximum - value) / (maximum - minimum)) * 204;
  type TrendPoint = { x: number; y: number; value: number; index: number };
  const segments: TrendPoint[][] = [];
  let segment: TrendPoint[] | null = null;
  trend.forEach((value, index) => {
    if (value == null || !Number.isFinite(value)) {
      segment = null;
      return;
    }
    if (!segment) {
      segment = [];
      segments.push(segment);
    }
    segment.push({ x: 4 + (index / Math.max(1, trend.length - 1)) * 992, y: yForValue(value), value, index });
  });

  return (
    <SectionCard
      height={height}
      title="Retirement Wealth"
      info={`Values match the Retirement bucket in Asset Type Performance, using its existing open-holding scope and resolved valuation basis, which may include estimates. The chart shows its ordered monthly bucket estimates, not verified dated history: dates and observation-quality metadata are unavailable. Missing trend values remain gaps; fewer than two valid values leave the trend unavailable. Monthly planned funding${fundingMonth ? ` (${fundingMonth})` : ''} is the full scheduled retirement contribution amount for the next calendar month, including bank and external funding, not unpaid cash needed. Share divides corpus by the same overall financial wealth as the Dashboard KPI, with a positive, compatible-currency denominator; the bar caps at 100% but the label retains higher values. Closed holdings are excluded; this is not lifetime retirement performance. Goal funding, future contributions and expected receipts do not add to corpus.`}
      action={<Button size="small" onClick={onOpenInvestments} sx={{ height: 32 }}>View Investments</Button>}
      empty={!loading && !unavailable && !bucket}
      emptyState={{ title: 'No retirement holdings', description: 'No eligible holdings are present in the Retirement asset-type bucket.' }}
    >
      {loading ? <Typography role="status" color="text.secondary">Loading retirement wealth...</Typography>
        : unavailable ? <Alert severity="error">Retirement analytics could not be loaded.</Alert>
        : bucket ? <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>Accumulated corpus</Typography>
          <Typography variant="h3" sx={{ fontWeight: 700, lineHeight: 1.2, textAlign: 'left', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', mb: 1.5 }}>{amount(bucket.currentValue)}</Typography>
          {hasTrend ? <>
            <Box sx={{ width: '100%', aspectRatio: '4 / 1', minHeight: 64, maxHeight: 100, '& svg': { display: 'block', width: '100%', height: '100%' }, '& rect:focus-visible': { stroke: 'primary.main', strokeWidth: 2 } }}>
              <svg viewBox="0 0 1000 220" preserveAspectRatio="none" role="img" aria-label="Retirement wealth trend, estimated monthly bucket values">
                {segments.map((points, index) => {
                  const line = points.map((point, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
                  return <g key={index} aria-hidden="true">
                    {points.length > 1 ? <path d={`${line} L ${points[points.length - 1].x} ${yForValue(0)} L ${points[0].x} ${yForValue(0)} Z`} fill={alpha(seriesColors.currentValueHex, 0.12)} /> : null}
                    <path d={line} fill="none" stroke={seriesColors.currentValueHex} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    {points.length === 1 ? <circle cx={points[0].x} cy={points[0].y} r={4} fill={seriesColors.currentValueHex} /> : null}
                  </g>;
                })}
                {segments.flat().map((point) => <Tooltip
                  key={point.index}
                  describeChild
                  followCursor={followCursor}
                  placement="top"
                  enterTouchDelay={0}
                  title={<Box>
                    <Typography variant="body2" sx={{ color: CHART_TOOLTIP_COLORS.titleHex, fontWeight: 700 }}>Monthly point {point.index + 1}</Typography>
                    <Typography variant="body2" sx={{ color: CHART_TOOLTIP_COLORS.currentValueHex, fontWeight: 600 }}>{amount(point.value)}</Typography>
                    <Typography variant="caption" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>Estimated bucket value; date unavailable.</Typography>
                  </Box>}
                  slotProps={{ tooltip: { sx: { bgcolor: CHART_TOOLTIP_COLORS.backgroundHex, color: CHART_TOOLTIP_COLORS.titleHex, border: '1px solid', borderColor: CHART_TOOLTIP_COLORS.borderHex, px: 1.5, py: 1, maxWidth: 'min(280px, calc(100vw - 32px))' } }, popper: { modifiers: [{ name: 'preventOverflow', options: { padding: 8 } }] } }}
                >
                  <rect x={Math.max(0, point.x - 496 / Math.max(1, trend.length - 1))} y={0} width={Math.min(1000, 992 / Math.max(1, trend.length - 1))} height={220} fill="transparent" tabIndex={0} onMouseEnter={() => setFollowCursor(true)} onMouseMove={() => setFollowCursor(true)} onFocus={() => setFollowCursor(false)} onTouchStart={() => setFollowCursor(false)} aria-label={`Monthly point ${point.index + 1}: ${amount(point.value)}, estimated; date unavailable`} />
                </Tooltip>)}
              </svg>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>Estimated monthly trend</Typography>
          </> : <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>Retirement trend unavailable</Typography>}
          <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', columnGap: 1, rowGap: 1.5, alignItems: 'baseline' }}>
            <Typography component="dt" variant="body2" color="text.secondary">Total invested</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{amount(bucket.invested)}</Typography>
            <Typography component="dt" variant="body2" color="text.secondary">Overall P/L</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', color: returnAmount != null ? returnAmount > 0 ? 'success.main' : returnAmount < 0 ? 'error.main' : 'text.primary' : 'text.secondary' }}>
              {returnAmount != null && returnAmount > 0 ? '+' : ''}{amount(returnAmount)}
              {returnPercentage != null ? ` (${returnPercentage.toFixed(1)}%)` : ' (Return unavailable)'}
            </Typography>
          </Box>
          <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', columnGap: 1, rowGap: 1.5, alignItems: 'baseline' }}>
              <Typography component="dt" variant="body2" color="text.secondary">Monthly planned funding</Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{amount(monthlyPlannedFunding)}</Typography>
              <Typography component="dt" variant="body2" color="text.secondary">Share of financial wealth</Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, textAlign: 'right', fontWeight: 600 }}>{knownShare ? `${wealthShare.toFixed(1)}%` : 'Unavailable'}</Typography>
            </Box>
            {knownShare ? <LinearProgress variant="determinate" value={Math.min(100, wealthShare)} aria-label="Retirement share of financial wealth" aria-valuetext={`${wealthShare.toFixed(1)}% of overall financial wealth`} sx={{ mt: 1, height: 8, borderRadius: 0.5, bgcolor: 'action.hover' }} /> : null}
          </Box>
        </> : null}
    </SectionCard>
  );
}