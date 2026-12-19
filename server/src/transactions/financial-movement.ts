import type { TransactionRecord } from './transaction.types';

export type FinancialMovementPeriod = 'thisMonth' | 'lastMonth' | 'all';
type AccountCurrency = { id: number; currency: string };

export const getAccountCashMovement = (transaction: TransactionRecord, accountId: number) => ({
  debitAmount: ['EXPENSE', 'TRANSFER', 'INVESTMENT'].includes(transaction.type) &&
    transaction.sourceAccountId === accountId ? Number(transaction.amount) : 0,
  creditAmount: ['INCOME', 'TRANSFER', 'INVESTMENT'].includes(transaction.type) &&
    transaction.destinationAccountId === accountId ? Number(transaction.amount) : 0,
});

export function calculateFinancialMovement(
  transactions: TransactionRecord[], accounts: AccountCurrency[], asOf: Date,
) {
  const timezone = 'Asia/Kolkata';
  const formatter = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit' });
  const monthOf = (date: Date) => {
    const parts = formatter.formatToParts(date);
    return `${parts.find((part) => part.type === 'year')!.value}-${parts.find((part) => part.type === 'month')!.value}`;
  };
  const [year, month] = monthOf(asOf).split('-').map(Number);
  // Reporting months use IST (UTC+05:30), not the process timezone.
  const boundary = (monthOffset: number) => new Date(Date.UTC(year, month - 1 + monthOffset, 1) - 330 * 60_000);
  const accountsById = new Map(accounts.map((account) => [String(account.id), account]));
  const summarize = (period: FinancialMovementPeriod) => {
    const from = period === 'all' ? null : boundary(period === 'lastMonth' ? -1 : 0);
    const to = period === 'lastMonth' ? new Date(boundary(0).getTime() - 1) : asOf;
    const totals = { income: 0, expense: 0, investmentContributions: 0, investmentReceipts: 0, internalTransfers: 0 };
    const currencies = new Set<string>();
    let count = 0;
    let unavailableReason = '';
    for (const transaction of transactions) {
      const date = transaction.date == null ? null : new Date(transaction.date);
      if (!date || !Number.isFinite(date.getTime())) {
        unavailableReason ||= 'Recorded activity contains missing or invalid dates.';
        continue;
      }
      if (date > asOf || (from && date < from) || date > to) continue;
      count++;
      const amount = transaction.amount;
      const source = transaction.sourceAccountId != null ? accountsById.get(String(transaction.sourceAccountId)) : undefined;
      const destination = transaction.destinationAccountId != null ? accountsById.get(String(transaction.destinationAccountId)) : undefined;
      if (amount == null || !Number.isFinite(amount) || amount < 0 ||
        (transaction.sourceAccountId != null && !source?.currency) ||
        (transaction.destinationAccountId != null && !destination?.currency) || (!source && !destination)) {
        unavailableReason ||= 'Recorded activity is missing a valid amount or a verifiable account currency.';
        continue;
      }
      if (source?.currency) currencies.add(source.currency);
      if (destination?.currency) currencies.add(destination.currency);
      if (transaction.type === 'INCOME' && destination && !source) totals.income += getAccountCashMovement(transaction, destination.id).creditAmount;
      else if (transaction.type === 'EXPENSE' && source && !destination) totals.expense += getAccountCashMovement(transaction, source.id).debitAmount;
      else if (transaction.type === 'INVESTMENT' && source && !destination) totals.investmentContributions += getAccountCashMovement(transaction, source.id).debitAmount;
      else if (transaction.type === 'INVESTMENT' && destination && !source) totals.investmentReceipts += getAccountCashMovement(transaction, destination.id).creditAmount;
      else if (transaction.type === 'TRANSFER' && source && destination) totals.internalTransfers += amount;
      else unavailableReason ||= 'Recorded activity has unsupported account movement links.';
    }
    if (currencies.size > 1) unavailableReason = 'Financial movements cannot be combined across currencies without verified conversion.';
    return {
      month: period === 'all' ? null : monthOf(from!), currency: currencies.size === 1 ? [...currencies][0] : null,
      count, from: from?.toISOString() ?? null, to: to.toISOString(), unavailableReason,
      income: unavailableReason ? null : totals.income,
      expense: unavailableReason ? null : totals.expense,
      investmentContributions: unavailableReason ? null : totals.investmentContributions,
      investmentReceipts: unavailableReason ? null : totals.investmentReceipts,
      internalTransfers: unavailableReason ? null : totals.internalTransfers,
      netCashMovement: unavailableReason ? null : totals.income + totals.investmentReceipts - totals.expense - totals.investmentContributions,
    };
  };
  return { thisMonth: summarize('thisMonth'), lastMonth: summarize('lastMonth'), all: summarize('all') };
}
