import { Injectable } from '@nestjs/common';
import { CreateFinancialAccountDto } from './dto/create-financial-account.dto';
import { UpdateFinancialAccountDto } from './dto/update-financial-account.dto';
import { FinancialAccountRepository } from './repositories/financial-account.repository';
import type { FinancialAccountRecord } from './financial-account.types';

export type FinancialAccountWithBalance = FinancialAccountRecord & { currentBalance: number };

@Injectable()
export class FinancialAccountsService {
  constructor(private readonly repository: FinancialAccountRepository) {}

  async create(createDto: CreateFinancialAccountDto, userId: number) {
    return this.repository.create(createDto, String(userId));
  }

  async findAll(userId: number): Promise<FinancialAccountWithBalance[]> {
    const accounts = await this.repository.findAll(String(userId));
    return this.withCurrentBalance(accounts);
  }

  async findOne(id: number, userId: number): Promise<FinancialAccountWithBalance | null> {
    const account = await this.repository.findOne(String(id), String(userId));
    if (!account) return null;
    const [withBalance] = await this.withCurrentBalance([account]);
    return withBalance;
  }

  async update(id: number, updateDto: UpdateFinancialAccountDto, userId: number) {
    return this.repository.update(String(id), updateDto, String(userId));
  }

  async remove(id: number, userId: number) {
    return this.repository.delete(String(id), String(userId));
  }

  /** Single source of truth for currentBalance = openingBalance + incoming - outgoing; only ever called with already ownership-filtered accounts. */
  async withCurrentBalance(accounts: FinancialAccountRecord[]): Promise<FinancialAccountWithBalance[]> {
    const flows = await this.repository.sumTransactionFlows(accounts.map((account) => account.id));
    return accounts.map((account) => {
      const flow = flows.get(account.id) ?? { incoming: 0, outgoing: 0 };
      return {
        ...account,
        currentBalance: Number(account.openingBalance) + flow.incoming - flow.outgoing,
      };
    });
  }

  /** Convenience accessor for callers (e.g. TransactionsService) that only need one account's balance. */
  async getCurrentBalance(account: FinancialAccountRecord): Promise<number> {
    const [withBalance] = await this.withCurrentBalance([account]);
    return withBalance.currentBalance;
  }

  async getRecordedBalanceHistory(userId: number, additionalDates: Date[] = [], asOf = new Date(), suppliedAccounts?: FinancialAccountRecord[]) {
    const accounts = (suppliedAccounts ?? await this.repository.findAll(String(userId))).filter((account) => account.isActive);
    const currencies = new Set(accounts.map((account) => String(account.currency ?? '').toUpperCase()));
    const currency = currencies.size === 1 ? [...currencies][0] : null;
    const invalidAccounts = accounts.some((account) => !account.currency || account.openingBalance == null || account.createdAt == null || !Number.isFinite(Number(account.openingBalance)) ||
      !Number.isFinite(new Date(account.createdAt).getTime()) || new Date(account.createdAt) > asOf);
    if (currencies.size > 1 || invalidAccounts) {
      return { currency, historyQuality: 'partial' as const, from: null, points: [] as Array<{ date: string; cashBalance: number | null }>,
        unavailableReasons: [currencies.size > 1 ? 'Account currencies cannot be combined without conversion.' : 'Account onboarding dates or opening balances are unavailable.'] };
    }
    const validAdditionalDates = additionalDates.filter((date) => Number.isFinite(date.getTime()) && date <= asOf);
    const baseline = accounts.length > 0
      ? new Date(Math.max(...accounts.map((account) => new Date(account.createdAt).getTime())))
      : new Date(validAdditionalDates.length > 0 ? Math.min(...validAdditionalDates.map((date) => date.getTime())) : asOf.getTime());
    baseline.setUTCHours(23, 59, 59, 999);
    if (baseline > asOf) baseline.setTime(asOf.getTime());
    const dates = new Set([baseline.getTime(), asOf.getTime()]);
    const monthEnd = new Date(Date.UTC(baseline.getUTCFullYear(), baseline.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    while (monthEnd < asOf) {
      if (monthEnd >= baseline) dates.add(monthEnd.getTime());
      monthEnd.setTime(Date.UTC(monthEnd.getUTCFullYear(), monthEnd.getUTCMonth() + 2, 0, 23, 59, 59, 999));
    }
    validAdditionalDates.forEach((date) => { if (date >= baseline) dates.add(date.getTime()); });
    const accountIds = new Set(accounts.map((account) => account.id));
    const transactions = await this.repository.findHistoryTransactions(userId, [...accountIds]);
    const unavailableReasons: string[] = [];
    const invalidTransactions = transactions.some((transaction) => transaction.date == null || transaction.amount == null || !Number.isFinite(new Date(transaction.date).getTime()) ||
      !Number.isFinite(Number(transaction.amount)) || Number(transaction.amount) < 0);
    const hasFutureActivity = transactions.some((transaction) => new Date(transaction.date) > asOf);
    if (invalidTransactions) unavailableReasons.push('Recorded account activity contains missing dates or amounts.');
    if (hasFutureActivity) unavailableReasons.push('Current account balances include future-dated activity; the current history endpoint is unavailable.');
    const openingBalance = accounts.reduce((total, account) => total + Number(account.openingBalance), 0);
    const points = [...dates].sort((left, right) => left - right).map((timestamp) => {
      let cashBalance: number | null = invalidTransactions || (hasFutureActivity && timestamp === asOf.getTime()) ? null : openingBalance;
      if (cashBalance != null) {
        transactions.forEach((transaction) => {
          if (new Date(transaction.date).getTime() > timestamp) return;
          if (transaction.destinationAccountId != null && accountIds.has(transaction.destinationAccountId) &&
            ['INCOME', 'TRANSFER', 'INVESTMENT'].includes(transaction.type)) cashBalance! += Number(transaction.amount);
          if (transaction.sourceAccountId != null && accountIds.has(transaction.sourceAccountId) &&
            ['EXPENSE', 'TRANSFER', 'INVESTMENT'].includes(transaction.type)) cashBalance! -= Number(transaction.amount);
        });
      }
      return { date: new Date(timestamp).toISOString(), cashBalance };
    });
    return { currency, historyQuality: 'partial' as const, from: baseline.toISOString(), points, unavailableReasons };
  }
}
