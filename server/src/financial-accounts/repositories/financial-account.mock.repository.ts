import { Injectable } from '@nestjs/common';
import { IFinancialAccountDataSourcePort } from './financial-account.datasource.port';
import { mockTransactionsStore } from '../../mockdata';
import { mockFinancialAccountsStore as mockFinancialAccounts } from '../../mockdata/financial-state';
import { mockInvestmentEventsStore, mockInvestmentsStore } from '../../mockdata/financial-state';
import type { FinancialAccountRecord } from '../financial-account.types';
import { CreateFinancialAccountDto } from '../dto/create-financial-account.dto';
import { UpdateFinancialAccountDto } from '../dto/update-financial-account.dto';

const INCOMING_TYPES = new Set(['INCOME', 'TRANSFER', 'INVESTMENT']);
const OUTGOING_TYPES = new Set(['EXPENSE', 'TRANSFER', 'INVESTMENT']);

const nextAccountId = () => (mockFinancialAccounts.length ? Math.max(...mockFinancialAccounts.map((account) => account.id)) + 1 : 1);

@Injectable()
export class FinancialAccountMockRepository implements IFinancialAccountDataSourcePort {
  async create(data: CreateFinancialAccountDto, userId: string): Promise<FinancialAccountRecord> {
    const timestamp = new Date();
    const normalizedUserId = Number(userId);
    const newAccount: FinancialAccountRecord = {
      id: nextAccountId(),
      ...data,
      institutionName: data.institutionName ?? null,
      accountNumberMasked: data.accountNumberMasked ?? null,
      isActive: data.isActive ?? true,
      openingBalance: data.openingBalance ?? 0,
      userId: normalizedUserId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockFinancialAccounts.push(newAccount);
    return newAccount;
  }

  async findAll(userId: string): Promise<FinancialAccountRecord[]> {
    const normalizedUserId = Number(userId);
    return mockFinancialAccounts.filter((account) => account.userId === normalizedUserId);
  }

  async findOne(id: string, userId: string): Promise<FinancialAccountRecord | null> {
    const normalizedId = Number(id);
    const normalizedUserId = Number(userId);
    return mockFinancialAccounts.find((account) => account.id === normalizedId && account.userId === normalizedUserId) ?? null;
  }

  async update(id: string, data: UpdateFinancialAccountDto, userId: string): Promise<FinancialAccountRecord | null> {
    const normalizedId = Number(id);
    const normalizedUserId = Number(userId);
    const index = mockFinancialAccounts.findIndex((account) => account.id === normalizedId && account.userId === normalizedUserId);
    if (index === -1) return null;

    mockFinancialAccounts[index] = {
      ...mockFinancialAccounts[index],
      ...data,
      updatedAt: new Date(),
    };

    return mockFinancialAccounts[index];
  }

  async delete(id: string, userId: string): Promise<void> {
    const normalizedId = Number(id);
    const normalizedUserId = Number(userId);
    const index = mockFinancialAccounts.findIndex((account) => account.id === normalizedId && account.userId === normalizedUserId);
    if (index >= 0) mockFinancialAccounts.splice(index, 1);
  }

  async sumTransactionFlows(accountIds: number[]): Promise<Map<number, { incoming: number; outgoing: number }>> {
    const flows = new Map<number, { incoming: number; outgoing: number }>();
    for (const accountId of accountIds) {
      flows.set(accountId, { incoming: 0, outgoing: 0 });
    }

    for (const transaction of mockTransactionsStore) {
      const amount = Number(transaction.amount) || 0;
      if (
        transaction.destinationAccountId != null &&
        flows.has(transaction.destinationAccountId) &&
        INCOMING_TYPES.has(transaction.type)
      ) {
        flows.get(transaction.destinationAccountId)!.incoming += amount;
      }
      if (
        transaction.sourceAccountId != null &&
        flows.has(transaction.sourceAccountId) &&
        OUTGOING_TYPES.has(transaction.type)
      ) {
        flows.get(transaction.sourceAccountId)!.outgoing += amount;
      }
    }

    return flows;
  }

  async findHistoryTransactions(userId: number, accountIds: number[]) {
    const includedIds = new Set(accountIds);
    return mockTransactionsStore
      .filter((transaction) => transaction.userId === userId &&
        (includedIds.has(transaction.sourceAccountId as number) || includedIds.has(transaction.destinationAccountId as number)))
      .map(({ id, type, amount, date, sourceAccountId, destinationAccountId }) => {
        const event = mockInvestmentEventsStore.find((item) => item.linkedTransactionId === id &&
          mockInvestmentsStore.some((investment) => investment.id === item.investmentId && investment.userId === userId));
        return { id, type, amount, date: date == null ? null : new Date(date), sourceAccountId: sourceAccountId ?? null,
          destinationAccountId: destinationAccountId ?? null, investmentEventType: event?.eventType ?? null };
      })
      .sort((left, right) => left.date.getTime() - right.date.getTime() || left.id - right.id);
  }
}