import { Box } from "@mui/material";
import { mdiLayersTripleOutline, mdiWalletOutline, mdiBriefcaseOutline, mdiChartLine, mdiTrendingUp, mdiTrendingDown } from "@mdi/js";
import { KpiCard } from "../../../components/common";
import { useCurrencyFormatter } from "../../../utils/currency";
import { useInvestmentDashboardAnalytics } from "../../investments/hooks/useInvestments";
import { getDashboardFinancialPosition, type getDashboardCashSummary } from "../dashboard.selectors";

interface DashboardKpiStripProps {
  cashSummary: ReturnType<typeof getDashboardCashSummary>;
}

export default function DashboardKpiStrip({ cashSummary }: DashboardKpiStripProps) {
  const formatCurrency = useCurrencyFormatter();
  const analyticsQuery = useInvestmentDashboardAnalytics();
  const analytics = analyticsQuery.data;
  const { currency, portfolioValue, profitLoss, returnPercentage, compatibleCurrency, overallWealth } =
    getDashboardFinancialPosition(cashSummary, analytics);
  const valueSources = analytics?.widgets.sourceOfValue;
  const estimatedCount = (valueSources?.estimatedCount ?? 0) + (valueSources?.investedOnlyCount ?? 0);
  const historyInfo = 'Recorded lifetime history includes eligible closed holdings and may be partial. Protection insurance, coverage and expected benefits are excluded.';
  const unavailableReason = analyticsQuery.isError
    ? 'Investment analytics could not be loaded.'
    : 'Investment totals require a single currency and sufficient recorded history.';
  const renderAmount = (amount: number | null, amountCurrency?: string, loading = false) =>
    loading ? 'Loading...' : amount == null || !Number.isFinite(amount)
      ? 'Unavailable'
      : formatCurrency(amount, amountCurrency);

  return (
    <Box component="section" aria-label="Financial position" sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 1.5, '& > *': { gridColumn: 'span 3', minWidth: 0 } }}>
      <KpiCard
        title="Overall Financial Wealth"
        iconPath={mdiLayersTripleOutline}
        value={renderAmount(overallWealth, currency, analyticsQuery.isLoading)}
        info={`Eligible current account balances plus resolved portfolio value. This is gross financial wealth, not net worth. ${cashSummary.unavailableReason || (!compatibleCurrency ? 'Cash and investments cannot be combined across currencies.' : overallWealth == null ? unavailableReason : historyInfo)}`}
      />
      <KpiCard
        title="Available Cash"
        iconPath={mdiWalletOutline}
        value={renderAmount(cashSummary.balance, cashSummary.currency)}
        info={`Current balances of active financial accounts. Scheduled commitments and expected receipts do not change this balance. ${cashSummary.unavailableReason}`}
      />
      <KpiCard
        title="Portfolio Value"
        iconPath={mdiBriefcaseOutline}
        value={renderAmount(portfolioValue, currency, analyticsQuery.isLoading)}
        info={`Uses the same runtime valuation and recorded-history scope as Investments. Valid snapshots take precedence; otherwise eligible capital less actual receipts supplies an estimate, floored at zero. Estimates are not observed market or guaranteed surrender values. ${estimatedCount > 0 ? `${estimatedCount} holdings have estimated values. ` : ''}${portfolioValue == null ? unavailableReason : historyInfo}`}
      />
      <KpiCard
        title="Investment P/L"
        iconPath={profitLoss == null || !Number.isFinite(profitLoss) || profitLoss === 0 ? mdiChartLine : profitLoss > 0 ? mdiTrendingUp : mdiTrendingDown}
        performanceValue={profitLoss}
        returnPercentage={returnPercentage}
        value={renderAmount(profitLoss, currency, analyticsQuery.isLoading)}
        info={`Lifetime P/L = remaining value + actual eligible receipts - contributed capital. Simple return divides P/L by eligible contributed capital, when calculable. ${profitLoss == null ? unavailableReason : historyInfo}`}
      />
    </Box>
  );
}
