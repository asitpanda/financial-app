import { Alert, Box, Button, ButtonBase, LinearProgress, Typography } from "@mui/material";
import { SectionCard } from "../../../components/common";
import type { DashboardAccountOverviewRow } from "../dashboard.types";
import { useCurrencyFormatter } from "../../../utils/currency";

interface DashboardAccountsSectionProps {
  accountOverviewRows: DashboardAccountOverviewRow[];
  unavailable?: boolean;
  loading?: boolean;
  onAddAccount: () => void;
  onEditAccount: (accountId: string | number) => void;
}

export default function DashboardAccountsSection({
  accountOverviewRows,
  unavailable = false,
  loading = false,
  onAddAccount,
  onEditAccount,
}: DashboardAccountsSectionProps) {
  const formatCurrency = useCurrencyFormatter();

  return (
    <SectionCard
      title="Account Overview"
      info="Current balances of active financial accounts. Distribution bars compare nonnegative, known balances within the same currency only. Bars are unavailable for a currency with missing or negative balances. Select an account to edit it."
      action={
        <Button size="small" onClick={onAddAccount}>Add Account</Button>
      }
      empty={!loading && !unavailable && accountOverviewRows.length === 0}
      emptyState={{
        title: "No active accounts",
        description: "No available cash accounts to display.",
        actionLabel: "Add Account",
        onAction: onAddAccount,
      }}
    >
      {loading ? <Typography role="status" color="text.secondary">Loading accounts...</Typography> : unavailable ? <Alert severity="error">Account balances could not be loaded.</Alert> : (
        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {accountOverviewRows.map((account) => (
            <ButtonBase
              key={account.id ?? account.name}
              onClick={() => onEditAccount(account.id)}
              aria-label={`Edit ${account.name}`}
              sx={{ display: 'block', width: '100%', textAlign: 'left', py: 1.25, px: 0.5, borderRadius: 0.5, '&:hover, &.Mui-focusVisible': { bgcolor: 'action.hover' } }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1.5 }}>
                <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600 }}>{account.name}</Typography>
                <Typography variant="body2" sx={{ flexShrink: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: account.balance != null && account.balance < 0 ? 'error.main' : 'text.primary' }}>
                  {account.balance != null && Number.isFinite(account.balance) && account.currency ? formatCurrency(account.balance, account.currency) : 'Unavailable'}
                </Typography>
              </Box>
              {account.percentage != null ? (
                <LinearProgress
                  variant="determinate"
                  value={account.percentage}
                  aria-label={`${account.name} balance share in ${account.currency}`}
                  aria-valuetext={`${account.percentage.toFixed(1)}%`}
                  sx={{ mt: 1, height: 4, borderRadius: 0.5, bgcolor: 'action.hover' }}
                />
              ) : null}
            </ButtonBase>
          ))}
        </Box>
      )}
    </SectionCard>
  );
}
