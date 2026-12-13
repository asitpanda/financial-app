import { Alert, Box, Button, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { SectionCard } from '../../../components/common';
import { useCurrencyFormatter } from '../../../utils/currency';
import { useInvestmentDashboardAnalytics } from '../../investments/hooks/useInvestments';
import { getDashboardCashOutlook, type getDashboardCashSummary } from '../dashboard.selectors';

interface DashboardCashAvailabilitySectionProps {
  height?: number;
  cashSummary: ReturnType<typeof getDashboardCashSummary>;
  loading?: boolean;
  onOpenInvestments: () => void;
}

export default function DashboardCashAvailabilitySection({ height, cashSummary, loading, onOpenInvestments }: DashboardCashAvailabilitySectionProps) {
  const query = useInvestmentDashboardAnalytics();
  const outlook = getDashboardCashOutlook(cashSummary, query.data);
  const formatCurrency = useCurrencyFormatter();
  const amount = (value: number | null, currency = outlook.currency) => value == null ? 'Unavailable' : formatCurrency(value, currency);
  const rows = [
    { label: 'Current cash', value: amount(outlook.cashBalance, outlook.cashCurrency) },
    { label: `Remaining payments${outlook.month ? ` (${dayjs(`${outlook.month}-01`).format('MMM YYYY')})` : ''}`, value: amount(outlook.remaining) },
    { label: 'Overdue payments, including arrears', value: amount(outlook.overdue) },
    { label: `Next month${outlook.nextMonth ? ` (${dayjs(`${outlook.nextMonth}-01`).format('MMM YYYY')})` : ''}`, value: amount(outlook.nextMonthNeeded) },
    { label: 'Recorded expected maturities (90 days)', value: amount(outlook.expectedMaturities) },
  ];
  return (
    <SectionCard height={height} title="Cash Availability Outlook"
      info="Projected cash is current active-account cash minus unpaid current-month scheduled contributions/premiums, including prior arrears once. It assumes these payments are funded entirely from current cash, not future income; this is a projection, not a confirmed available balance or a complete household cash forecast. Paid and skipped occurrences are excluded from outstanding amounts. Negative projected cash indicates a shortfall. Next-month commitments and recorded expected maturities are shown separately and do not enter this projection. Expected maturity amounts are not available cash, valuations or insurance cover. Missing cash, incomplete schedules or incompatible currencies leave the projection unavailable."
      action={<Button size="small" onClick={onOpenInvestments} sx={{ height: 32 }}>View Investments</Button>}
    >
      {loading || query.isLoading ? <Typography role="status" color="text.secondary">Loading cash outlook...</Typography>
        : query.isError ? <Alert severity="error">Cash outlook could not be loaded.</Alert>
          : <Box>
            <Typography variant="caption" color="text.secondary">Projected cash after scheduled payments</Typography>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2, color: outlook.cashAfterCommitments != null && outlook.cashAfterCommitments < 0 ? 'error.main' : 'text.primary' }}>{amount(outlook.cashAfterCommitments, outlook.cashCurrency)}</Typography>
            {rows.map((row) => <Box key={row.label} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">{row.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{row.value}</Typography>
            </Box>)}
            {outlook.unavailableReason ? <Alert severity="info" sx={{ mt: 1.5 }}>{outlook.unavailableReason}</Alert> : null}
            {outlook.overdue != null && outlook.overdue > 0 ? <Alert severity="warning" sx={{ mt: 1.5 }}>Outstanding overdue payments: {amount(outlook.overdue)}</Alert> : null}
            {outlook.unrecordedMaturities > 0 ? <Alert severity="info" sx={{ mt: 1.5 }}>{outlook.unrecordedMaturities} maturity reminder(s) have no recorded payout amount.</Alert> : null}
          </Box>}
    </SectionCard>
  );
}