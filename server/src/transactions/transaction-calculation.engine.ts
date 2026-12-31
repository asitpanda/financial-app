import {
  classifyFinancialMovement,
  getAccountCashMovement,
  isNonCashInvestmentActivity,
  sumCashAmounts,
  type CashMovementTransaction,
} from './financial-movement';
import {
  getTransactionReportingPeriods,
  TRANSACTION_REPORTING_TIMEZONE,
  type TransactionReportingRange,
} from './transaction-reporting-period';
import type { TransactionAccountBalance } from './transaction.types';

export interface CashAccount {
  id: number;
  currency: string;
  openingBalance: number | null;
  createdAt: Date | null;
  name?: string;
  displayName?: string;
  institutionName?: string | null;
}

export interface CashTransaction extends CashMovementTransaction {
  id: number;
  date: Date | null;
  investmentAccountingTreatment?: string | null;
}

type Classification = ReturnType<typeof classifyFinancialMovement>;
type BalancePoint = { timestamp: number; balance: number | null };
type ResolvedMovement = {
  transaction: CashTransaction;
  timestamp: number;
  classification: Classification;
  debitAmount: number | null;
  creditAmount: number | null;
  accountBalancesAfter: TransactionAccountBalance[];
  financialUnavailableReason: string | null;
};

const known = (value: number | null) => value != null && Number.isFinite(value);
const add = (left: number, right: number) => sumCashAmounts([left, right])!;
const sum = sumCashAmounts;
const timestamp = (date: Date | null) => date == null ? NaN : new Date(date).getTime();

const LABELS = {
  ORDINARY_INCOME: 'Ordinary income',
  INVESTMENT_RECEIPT: 'Investment withdrawals / payouts',
  INSURANCE_BENEFIT: 'Insurance benefits',
  INCOMING_TRANSFER: 'Incoming transfers',
  INVESTMENT_FUNDING: 'Investment funding',
  INSURANCE_PREMIUM: 'Insurance premiums',
  EXPENSE: 'Other recorded expenses',
  OUTGOING_TRANSFER: 'Outgoing transfers',
} as const;
type BreakdownKey = keyof typeof LABELS;

/** One read's immutable financial facts; no clock, persistence or provider dependencies. */
export class TransactionCalculationEngine {
  private readonly accounts: Map<number, CashAccount>;
  private readonly history = new Map<number, BalancePoint[]>();
  private readonly movements = new Map<number, ResolvedMovement>();

  constructor(accounts: readonly CashAccount[], transactions: readonly CashTransaction[]) {
    this.accounts = new Map(accounts.map((account) => [account.id, { ...account }]));
    for (const account of accounts) {
      this.history.set(account.id, [{ timestamp: -Infinity, balance: known(account.openingBalance) ? account.openingBalance : null }]);
    }
    // An undated movement can belong anywhere in history; do not zero-fill affected accounts.
    for (const transaction of transactions.filter((item) => !isNonCashInvestmentActivity(item) && !Number.isFinite(timestamp(item.date)))) {
      for (const id of this.affectedIds(transaction)) {
        const history = this.history.get(id);
        if (history) history[0].balance = null;
      }
    }
    const ordered = [...transactions].sort((a, b) =>
      (Number.isFinite(timestamp(a.date)) ? timestamp(a.date) : -Infinity) -
      (Number.isFinite(timestamp(b.date)) ? timestamp(b.date) : -Infinity) || a.id - b.id);
    for (const transaction of ordered) this.append({ ...transaction });
  }

  private affectedIds(transaction: CashMovementTransaction) {
    return [...new Set([transaction.sourceAccountId, transaction.destinationAccountId].filter((id) => id != null))];
  }

  private describeBalance(accountId: number, balance: number | null): TransactionAccountBalance {
    const account = this.accounts.get(accountId);
    return { accountId, accountName: account?.displayName || account?.institutionName || account?.name || 'Unknown account',
      currency: account?.currency || null, balance };
  }

  private append(transaction: CashTransaction) {
    const classification = classifyFinancialMovement(transaction);
    const ids = this.affectedIds(transaction);
    const date = timestamp(transaction.date);
    let reason: string | null = classification !== 'NON_CASH' &&
      (!Number.isFinite(date) || !known(transaction.amount) || transaction.amount! < 0)
      ? 'Recorded activity contains an invalid date or amount.'
      : classification === 'UNVERIFIED' || ids.some((id) => !this.accounts.get(id)?.currency)
        ? 'Recorded activity has unverifiable account links or classification.' : null;
    if (new Set(ids.map((id) => this.accounts.get(id)?.currency.toUpperCase())).size > 1) {
      reason = 'A cross-currency movement requires verified conversion.';
    }
    const balances: TransactionAccountBalance[] = [];
    for (const id of ids) {
      const history = this.history.get(id);
      const previous = history?.[history.length - 1].balance ?? null;
      const movement = getAccountCashMovement(transaction, id);
      const balance = reason || previous == null ? null : add(add(previous, movement.creditAmount), -movement.debitAmount);
      if (history && Number.isFinite(date)) history.push({ timestamp: date, balance });
      const account = this.accounts.get(id);
      balances.push(this.describeBalance(id, Number.isFinite(timestamp(account?.createdAt ?? null)) &&
        date >= timestamp(account?.createdAt ?? null) ? balance : null));
    }
    const movementIds = ids.filter((id) => this.accounts.has(id));
    const credit = sum(movementIds.map((id) => getAccountCashMovement(transaction, id).creditAmount));
    const debit = sum(movementIds.map((id) => getAccountCashMovement(transaction, id).debitAmount));
    this.movements.set(transaction.id, {
      transaction, timestamp: date, classification,
      debitAmount: reason ? null : classification === 'INTERNAL_TRANSFER' ? 0 : debit,
      creditAmount: reason ? null : classification === 'INTERNAL_TRANSFER' ? 0 : credit,
      accountBalancesAfter: balances, financialUnavailableReason: reason,
    });
  }

  balancesAt(asOf: Date, before = false): TransactionAccountBalance[] {
    return [...this.accounts.values()].map((account) => {
      if (!Number.isFinite(timestamp(account.createdAt)) || timestamp(account.createdAt) > asOf.getTime()) {
        return this.describeBalance(account.id, null);
      }
      const history = this.history.get(account.id)!;
      let low = 0;
      let high = history.length;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (before ? history[middle].timestamp < asOf.getTime() : history[middle].timestamp <= asOf.getTime()) low = middle + 1;
        else high = middle;
      }
      return this.describeBalance(account.id, history[Math.max(0, low - 1)].balance);
    });
  }

  resolveRow(transactionId: number, accountId?: number) {
    const movement = this.movements.get(transactionId);
    if (!movement) throw new RangeError('The transaction is missing from the complete ledger.');
    const selected = accountId == null ? movement.accountBalancesAfter
      : movement.accountBalancesAfter.filter((entry) => entry.accountId === accountId);
    const amounts = accountId == null ? movement : getAccountCashMovement(movement.transaction, accountId);
    return {
      debitAmount: movement.financialUnavailableReason ? null : amounts.debitAmount,
      creditAmount: movement.financialUnavailableReason ? null : amounts.creditAmount,
      balanceAfter: selected.length === 1 ? selected[0].balance : null,
      accountBalancesAfter: selected.map((entry) => {
        const accountMovement = getAccountCashMovement(movement.transaction, entry.accountId);
        return {
          ...entry,
          debitAmount: movement.financialUnavailableReason ? null : accountMovement.debitAmount,
          creditAmount: movement.financialUnavailableReason ? null : accountMovement.creditAmount,
        };
      }),
      financialClassification: movement.classification,
      financialUnavailableReason: movement.financialUnavailableReason ??
        (selected.some((entry) => entry.balance == null) ? 'Historical account balance is unavailable.' : null),
    };
  }

  report(range: TransactionReportingRange, accountId?: number) {
    const accounts = [...this.accounts.values()].filter((account) => accountId == null || account.id === accountId);
    const ids = new Set(accounts.map((account) => account.id));
    const scoped = [...this.movements.values()].filter((movement) => movement.classification !== 'NON_CASH' &&
      (accountId == null || this.affectedIds(movement.transaction).includes(accountId)));
    const currencies = new Set(accounts.map((account) => account.currency?.toUpperCase()));
    const currency = currencies.size === 1 && !currencies.has('') ? [...currencies][0] : null;
    const multiCurrency = currencies.size > 1;
    const unavailableReasons: string[] = [];
    const currencyReason = multiCurrency || accounts.some((account) => !account.currency)
      ? 'Account currencies cannot be combined without verified conversion.' : null;
    if (currencyReason) unavailableReasons.push(currencyReason);
    const evidence = [...accounts.map((account) => timestamp(account.createdAt)),
      ...scoped.map((movement) => movement.timestamp)].filter((value) => Number.isFinite(value) && value <= range.to.getTime());
    const from = range.from ?? new Date(evidence.length ? Math.min(...evidence) : range.to.getTime());
    const flowMovements = scoped.filter((movement) => !Number.isFinite(movement.timestamp) ||
      (movement.timestamp >= from.getTime() && movement.timestamp <= range.to.getTime()));
    const invalidFlow = flowMovements.some((movement) => movement.financialUnavailableReason);
    if (invalidFlow) unavailableReasons.push('Some period movements have unverifiable dates, amounts, accounts or currency.');
    const availableFrom = accounts.length && accounts.every((account) => Number.isFinite(timestamp(account.createdAt)))
      ? new Date(Math.max(...accounts.map((account) => timestamp(account.createdAt)))) : null;
    const balanceAt = (date: Date, before = false) => currencyReason ? null
      : sum(this.balancesAt(date, before).filter((entry) => ids.has(entry.accountId)).map((entry) => entry.balance));
    const openingBalance = balanceAt(from, true);
    const closingBalance = balanceAt(range.to);
    if (openingBalance == null || closingBalance == null) unavailableReasons.push('Opening or closing cash balance lacks sufficient recorded history.');
    const getAmounts = (movement: ResolvedMovement) => accountId == null
      ? { creditAmount: movement.creditAmount, debitAmount: movement.debitAmount }
      : getAccountCashMovement(movement.transaction, accountId);
    const totals = (movements: ResolvedMovement[]) => ({
      moneyIn: currencyReason || movements.some((movement) => movement.financialUnavailableReason) ? null
        : sum(movements.map((movement) => getAmounts(movement).creditAmount)),
      moneyOut: currencyReason || movements.some((movement) => movement.financialUnavailableReason) ? null
        : sum(movements.map((movement) => getAmounts(movement).debitAmount)),
    });
    const { moneyIn, moneyOut } = totals(flowMovements);
    const netCashMovement = moneyIn == null || moneyOut == null ? null : add(moneyIn, -moneyOut);
    const { granularity, periods } = getTransactionReportingPeriods(from, range.to);
    const cashFlowTrend = periods.map((period) => ({
      key: period.key, label: period.label, from: period.start.toISOString(), to: period.end.toISOString(),
      ...totals(flowMovements.filter((movement) => !Number.isFinite(movement.timestamp) ||
        (movement.timestamp >= period.start.getTime() && movement.timestamp <= period.end.getTime()))),
    }));
    const cashBalanceTrend = [
      { date: from.toISOString(), balance: openingBalance, position: 'opening' as const },
      ...periods.map((period) => ({ date: period.end.toISOString(), balance: balanceAt(period.end), position: 'closing' as const })),
    ];
    const breakdown = (direction: 'moneyIn' | 'moneyOut', keys: BreakdownKey[]) => {
      const total = direction === 'moneyIn' ? moneyIn : moneyOut;
      return keys.map((key) => {
        const amount = total == null ? null : sum(flowMovements.filter((movement) =>
          movement.classification === key || (movement.classification === 'INTERNAL_TRANSFER' && key.endsWith('_TRANSFER')))
          .map((movement) => direction === 'moneyIn' ? getAmounts(movement).creditAmount : getAmounts(movement).debitAmount));
        return { key, label: LABELS[key], amount, percentage: amount == null || total == null || total === 0 ? null : amount / total * 100 };
      });
    };
    return {
      context: { accountId: accountId ?? null, accountIds: [...ids], currency, multiCurrency,
        from: from.toISOString(), to: range.to.toISOString(), asOf: range.asOf.toISOString(),
        timezone: TRANSACTION_REPORTING_TIMEZONE, fiscalYearStartMonth: 4, granularity,
        availableFrom: availableFrom?.toISOString() ?? null, historyQuality: 'partial' as const, unavailableReasons },
      kpis: { openingBalance, moneyIn, moneyOut, closingBalance },
      netCashMovement,
      cashBalanceTrend,
      cashFlowTrend,
      financialMovementBreakdown: {
        moneyIn: breakdown('moneyIn', ['ORDINARY_INCOME', 'INVESTMENT_RECEIPT', 'INSURANCE_BENEFIT', ...(accountId == null ? [] : ['INCOMING_TRANSFER' as const])]),
        moneyOut: breakdown('moneyOut', ['INVESTMENT_FUNDING', 'INSURANCE_PREMIUM', 'EXPENSE', ...(accountId == null ? [] : ['OUTGOING_TRANSFER' as const])]),
      },
    };
  }
}
