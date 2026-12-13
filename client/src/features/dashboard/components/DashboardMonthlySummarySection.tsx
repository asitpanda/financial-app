import { Alert, Box, Button, MenuItem, Select, Typography } from '@mui/material';
import { useState } from 'react';
import { SectionCard } from '../../../components/common';
import EmptyState from '../../../components/common/EmptyState';
import { useCurrencyFormatter } from '../../../utils/currency';
import type { TransactionRecord } from '../../transactions/transaction.types';
import type { DashboardAccountRecord } from '../dashboard.types';
import { getDashboardFinancialMovementSummary, type DashboardMovementPeriod } from '../dashboard.selectors';

interface DashboardMonthlySummarySectionProps {
  height?: number;
  transactions: TransactionRecord[];
  accounts: DashboardAccountRecord[];
  unavailable?: boolean;
  loading?: boolean;
  asOf?: Date;
  timezone?: string;
  onOpenTransactions: () => void;
}

export default function DashboardMonthlySummarySection({
  height, transactions, accounts, unavailable, loading, asOf, timezone, onOpenTransactions,
}: DashboardMonthlySummarySectionProps) {
  const [period, setPeriod] = useState<DashboardMovementPeriod>('thisMonth');
  const summary = getDashboardFinancialMovementSummary(transactions, accounts, period, unavailable, asOf, timezone);
  const formatCurrency = useCurrencyFormatter();
  const amount = (value: number | null) => value == null ? 'Unavailable' : formatCurrency(value, summary.currency);
  const rows = [
    { label: 'Income', value: summary.income },
    { label: 'Expenses', value: summary.expense },
    { label: 'Investment contributions / premiums', value: summary.investmentContributions },
    { label: 'Investment withdrawals / receipts', value: summary.investmentReceipts },
    { label: 'Internal transfers (excluded from net)', value: summary.internalTransfers },
  ];
  return (
    <SectionCard height={height} title="Financial Movement Summary"
      contentSx={{ display: 'flex', flexDirection: 'column' }}
      info="Recorded account-linked cash activity through the reporting date. Net movement is income plus investment withdrawals/receipts, minus expenses and investment contributions/premiums. Internal transfers cancel and are shown separately; investment capital is not ordinary income or consumption. Opening balances, retained investment income and future activity are excluded. Missing links, dates, amounts or incompatible currencies leave totals unavailable. The period control applies only to this widget."
      action={<Select size="small" value={period} onChange={(event) => setPeriod(event.target.value as DashboardMovementPeriod)} inputProps={{ 'aria-label': 'Financial movement period' }} sx={{ height: 32, typography: 'body2', '& .MuiSelect-select': { py: 0.5, pl: 1, pr: 3 } }}>
        <MenuItem value="thisMonth">This Month</MenuItem>
        <MenuItem value="lastMonth">Last Month</MenuItem>
        <MenuItem value="all">All Recorded</MenuItem>
      </Select>}
    >
      <Box sx={{ flex: '1 0 auto' }}>
      {loading ? <Typography role="status" color="text.secondary">Loading financial movements...</Typography>
        : summary.unavailableReason ? <Alert severity="info">{summary.unavailableReason}</Alert>
          : summary.transactionCount === 0 ? <EmptyState title="No financial movements" description="No recorded activity in this period." />
          : <Box>
            <Typography variant="caption" color="text.secondary">Net cash movement</Typography>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2, color: summary.netCashMovement != null && summary.netCashMovement < 0 ? 'error.main' : 'text.primary' }}>{amount(summary.netCashMovement)}</Typography>
            {rows.map((row) => <Box key={row.label} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">{row.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{amount(row.value)}</Typography>
            </Box>)}
          </Box>}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, pt: 1, flexShrink: 0 }}>
        {!loading && !summary.unavailableReason && summary.transactionCount > 0 ? <Typography variant="caption" color="text.secondary">{summary.transactionCount} recorded transactions</Typography> : null}
        <Button size="small" onClick={onOpenTransactions} sx={{ ml: 'auto', flexShrink: 0 }}>View Transactions</Button>
      </Box>
    </SectionCard>
  );
}
