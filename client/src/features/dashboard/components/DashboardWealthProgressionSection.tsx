import { Alert, Box, ToggleButton, ToggleButtonGroup, Tooltip, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { SectionCard } from '../../../components/common';
import { CHART_TOOLTIP_COLORS, getStableSeriesColorMap, CHART_SERIES_FALLBACK_COLOR, getInvestmentChartSeriesColors } from '../../../colors';
import { useCurrencyFormatter } from '../../../utils/currency';
import { useDateFormatter } from '../../../utils/date';
import type { FinancialWealthProgression } from '../dashboard.types';

type WealthPoint = FinancialWealthProgression['points'][number];
type Period = '1Y' | '3Y' | 'All';

const createLinePath = (points: WealthPoint[], key: 'overallWealth' | 'investmentWealth', x: (point: WealthPoint) => number, y: (value: number) => number) => {
  let connected = false;
  return points.map((point) => {
    const value = point[key];
    if (value == null || !Number.isFinite(value)) {
      connected = false;
      return '';
    }
    const segment = `${connected ? 'L' : 'M'} ${x(point)} ${y(value)}`;
    connected = true;
    return segment;
  }).join(' ');
};

const createAreaPath = (points: WealthPoint[], x: (point: WealthPoint) => number, y: (value: number) => number) => {
  const segments: WealthPoint[][] = [];
  let segment: WealthPoint[] = [];
  points.forEach((point) => {
    if (point.overallWealth == null || !Number.isFinite(point.overallWealth)) {
      segment = [];
      return;
    }
    if (segment.length === 0) segments.push(segment);
    segment.push(point);
  });
  return segments.map((knownPoints) => `${createLinePath(knownPoints, 'overallWealth', x, y)} L ${x(knownPoints[knownPoints.length - 1])} ${y(0)} L ${x(knownPoints[0])} ${y(0)} Z`).join(' ');
};

export default function DashboardWealthProgressionSection({ history, loading = false, unavailable = false }: { history?: FinancialWealthProgression; loading?: boolean; unavailable?: boolean }) {
  const theme = useTheme();
  const formatCurrency = useCurrencyFormatter();
  const formatDate = useDateFormatter();
  const [period, setPeriod] = useState<Period>('All');
  const [followCursor, setFollowCursor] = useState(true);
  const [chartElement, setChartElement] = useState<HTMLDivElement | null>(null);
  const [chartSize, setChartSize] = useState({ width: 1000, height: 310 });
  useEffect(() => {
    if (!chartElement) return;
    const updateSize = ({ width, height }: { width: number; height: number }) => {
      if (width <= 0 || height <= 0) return;
      setChartSize((previous) => previous.width === width && previous.height === height ? previous : { width, height });
    };
    updateSize(chartElement.getBoundingClientRect());
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => updateSize(entry.contentRect));
    observer.observe(chartElement);
    return () => observer.disconnect();
  }, [chartElement]);
  const allPoints = history?.points ?? [];
  const to = history ? new Date(history.to) : new Date();
  const cutoff = (years: number) => {
    const date = new Date(to);
    date.setUTCFullYear(date.getUTCFullYear() - years);
    return date.getTime();
  };
  const supportsPeriod = (candidate: Period) => candidate === 'All' ||
    (history?.from != null && new Date(history.from).getTime() <= cutoff(candidate === '1Y' ? 1 : 3));
  const selectedPeriod = supportsPeriod(period) ? period : 'All';
  const points = selectedPeriod === 'All' ? allPoints : allPoints.filter((point) => new Date(point.date).getTime() >= cutoff(selectedPeriod === '1Y' ? 1 : 3));
  const amounts = points.flatMap((point) => [point.overallWealth, point.investmentWealth]).filter((value): value is number => value != null && Number.isFinite(value));
  const { width, height } = chartSize;
  const padding = { left: 100, right: 24, top: 20, bottom: 44 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const firstDate = points.length > 0 ? new Date(points[0].date).getTime() : 0;
  const lastDate = points.length > 0 ? new Date(points[points.length - 1].date).getTime() : 0;
  const minimum = Math.min(0, ...amounts);
  const maximum = Math.max(1, ...amounts);
  const x = (point: WealthPoint) => padding.left + (lastDate === firstDate ? 0.5 : (new Date(point.date).getTime() - firstDate) / (lastDate - firstDate)) * plotWidth;
  const y = (value: number) => padding.top + (maximum - value) / (maximum - minimum) * plotHeight;
  const seriesColors = getStableSeriesColorMap(['overallWealth', 'investmentWealth'], 'dashboard-wealth', theme.palette.mode);
  const overallColor = getInvestmentChartSeriesColors(theme.palette.mode).investedAltHex;
  const investmentColor = seriesColors.get('investmentWealth') ?? CHART_SERIES_FALLBACK_COLOR;
  const amountLabel = (amount: number | null) => amount == null || !Number.isFinite(amount) ? 'Unavailable' : formatCurrency(amount, history?.currency);
  const reasons = [...new Set([...(history?.unavailableReasons ?? []), ...points.flatMap((point) => point.unavailableReasons)])];
  const isYearlyView = points.length > 1 && selectedPeriod !== '1Y' && firstDate < cutoff(1);
  const getXAxisLabel = (point: WealthPoint) => {
    const date = dayjs(point.date.slice(0, 10));
    if (!isYearlyView) return date.format('MMM');
    const year = date.year() - (date.month() < 3 ? 1 : 0);
    return `FY ${year}-${String(year + 1).slice(-2)}`;
  };
  const labelSpacing = Math.max(80, plotWidth / 5);
  let lastLabelX = -Infinity;
  let lastLabelBucket = '';
  const labels = points.filter((point, index) => {
    const position = x(point);
    const bucket = isYearlyView ? getXAxisLabel(point) : point.date.slice(0, 7);
    if (index === 0 || index === points.length - 1 || (bucket !== lastLabelBucket && position - lastLabelX >= labelSpacing && x(points[points.length - 1]) - position >= labelSpacing)) {
      lastLabelX = position;
      lastLabelBucket = bucket;
      return true;
    }
    return false;
  });

  return (
    <SectionCard
      title="Financial Wealth Progression"
      contentSx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', scrollbarGutter: 'auto' }}
      info={`Partial recorded history for the current eligible-account cohort, starting after its latest account onboarding day. Cash uses recorded opening balances and dated account movements; internal transfers between included accounts cancel. Investment wealth uses the shared as-of valuation engine, including verified settled holdings. Newly onboarded holdings change tracked wealth, not investment returns. This is not a complete household history or an immutable as-known-at-the-time report. Missing values remain gaps; expected receipts and insurance coverage are excluded. ${reasons.join(' ')}`}
      action={allPoints.length > 0 ? (
        <ToggleButtonGroup size="small" exclusive value={selectedPeriod} onChange={(_, value: Period | null) => { if (value) setPeriod(value); }} aria-label="Wealth history period">
          {(['1Y', '3Y', 'All'] as const).map((candidate) => <ToggleButton key={candidate} value={candidate} disabled={!supportsPeriod(candidate)}>{candidate}</ToggleButton>)}
        </ToggleButtonGroup>
      ) : undefined}
    >
      {loading ? <Typography role="status" color="text.secondary">Loading wealth history...</Typography>
        : unavailable ? <Alert severity="error">Wealth history could not be loaded.</Alert>
          : !history || points.length === 0 || amounts.length === 0 ? <Alert severity="info">{reasons[0] ?? 'Recorded wealth history is not available yet.'}</Alert>
            : (
              <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1.5, flexShrink: 0 }}>
                  <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Box component="span" sx={{ width: 20, height: 10, bgcolor: alpha(overallColor, 0.12), borderTop: '3px solid', borderColor: overallColor }} />Overall wealth</Typography>
                  <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Box component="span" sx={{ width: 20, borderTop: '3px dashed', borderColor: investmentColor }} />Investment wealth</Typography>
                </Box>
                {points.some((point) => point.overallWealth == null) ? <Alert severity="info" sx={{ mb: 1, flexShrink: 0 }}>Overall wealth is unavailable for some dates.</Alert> : null}
                <Box ref={setChartElement} sx={{ width: '100%', flex: 1, minHeight: 0, minWidth: 0, '& [tabindex="0"]:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 } }}>
                  <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" style={{ display: 'block' }} role="group" aria-label="Recorded overall and investment wealth history">
                    <path d={createAreaPath(points, x, y)} fill={alpha(overallColor, 0.12)} aria-hidden="true" />
                    {Array.from({ length: 5 }, (_, index) => {
                      const amount = minimum + (maximum - minimum) * index / 4;
                      return <g key={index}>
                        <line x1={padding.left} x2={width - padding.right} y1={y(amount)} y2={y(amount)} stroke={theme.palette.divider} />
                        <text x={padding.left - 10} y={y(amount) + 4} textAnchor="end" fill={theme.palette.text.secondary} fontSize={12}>{formatCurrency(amount, history.currency, { notation: 'compact', maximumFractionDigits: 1 })}</text>
                      </g>;
                    })}
                    <path d={createLinePath(points, 'overallWealth', x, y)} fill="none" stroke={overallColor} strokeWidth={3} />
                    <path d={createLinePath(points, 'investmentWealth', x, y)} fill="none" stroke={investmentColor} strokeWidth={3} strokeDasharray="7 4" />
                    {points.map((point) => (
                      <Tooltip key={point.date} enterTouchDelay={0} followCursor={followCursor} placement="top"
                        slotProps={{
                          tooltip: {
                            sx: {
                              bgcolor: CHART_TOOLTIP_COLORS.backgroundHex,
                              color: CHART_TOOLTIP_COLORS.labelHex,
                              border: `1px solid ${CHART_TOOLTIP_COLORS.borderHex}`,
                              borderRadius: 1,
                              p: 1.5,
                              maxWidth: 'min(360px, calc(100vw - 32px))',
                            },
                          },
                        }}
                        title={
                        <Box>
                          <Typography variant="body2" component="div" sx={{ color: CHART_TOOLTIP_COLORS.titleHex, fontWeight: 700, mb: 0.5 }}>{formatDate(point.date.slice(0, 10))}</Typography>
                          <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.currentValueHex, fontWeight: 600 }}>Overall wealth: {amountLabel(point.overallWealth)}</Typography>
                          <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.investedHex, fontWeight: 600 }}>Investment wealth: {amountLabel(point.investmentWealth)}</Typography>
                          <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>Cash: {amountLabel(point.cashBalance)}</Typography>
                          {point.estimated ? <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>Includes estimated investment values</Typography> : null}
                          {point.onboardingCount > 0 ? <Typography variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>{point.onboardingCount} holding{point.onboardingCount === 1 ? '' : 's'} onboarded; not investment gains</Typography> : null}
                          {point.unavailableReasons.map((reason) => <Typography key={reason} variant="caption" component="div" sx={{ color: CHART_TOOLTIP_COLORS.mutedHex }}>{reason}</Typography>)}
                        </Box>
                      }>
                        <g tabIndex={0} onMouseEnter={() => setFollowCursor(true)} onMouseMove={() => setFollowCursor(true)} onFocus={() => setFollowCursor(false)} onTouchStart={() => setFollowCursor(false)} aria-label={`${formatDate(point.date.slice(0, 10))}: overall wealth ${amountLabel(point.overallWealth)}, investment wealth ${amountLabel(point.investmentWealth)}`}>
                          <rect x={x(point) - 6} y={padding.top} width={12} height={plotHeight} fill="transparent" />
                          {point.overallWealth != null ? <circle cx={x(point)} cy={y(point.overallWealth)} r={3.5} fill={overallColor} /> : null}
                          {point.investmentWealth != null ? <circle cx={x(point)} cy={y(point.investmentWealth)} r={3.5} fill={investmentColor} /> : null}
                        </g>
                      </Tooltip>
                    ))}
                    {labels.map((point, index) => <text key={point.date} x={x(point)} y={height - 14} textAnchor={labels.length === 1 ? 'middle' : index === 0 ? 'start' : index === labels.length - 1 ? 'end' : 'middle'} fill={theme.palette.text.secondary} fontSize={12}>{getXAxisLabel(point)}</text>)}
                  </svg>
                </Box>
              </Box>
            )}
    </SectionCard>
  );
}