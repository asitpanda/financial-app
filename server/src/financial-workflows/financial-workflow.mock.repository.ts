import { Injectable, NotFoundException } from '@nestjs/common';
import {
  mockInvestmentsStore,
  mockInvestmentEventsStore,
  mockContributionPlansStore,
  mockFinancialAccountsStore,
} from '../mockdata/financial-state';
import { mockTransactionsStore } from '../mockdata/transactions';
import { mockGoalsStore } from '../mockdata/goals';
import { mockInvestmentMetadata } from '../mockdata/investmentMetadata';
import { runMockUnitOfWork } from '../mockdata/mock-unit-of-work';
import { resolveGoalTransactionDelta } from '../goals/goal-progress';
import { ValuationSnapshotMockRepository } from '../valuation-snapshots/repositories/valuation-snapshot.mock.repository';
import { BenefitMockRepository } from '../investment-benefits/repositories/benefit.mock.repository';
import type {
  FinancialWorkflowDataSource,
  FinancialWorkflowSession,
} from './financial-workflow.port';

@Injectable()
export class FinancialWorkflowMockRepository implements FinancialWorkflowDataSource {
  constructor(
    private readonly snapshots: ValuationSnapshotMockRepository,
    private readonly benefits: BenefitMockRepository,
  ) {}

  read(): FinancialWorkflowSession {
    return {
      findInvestment: async (id, userId) =>
        mockInvestmentsStore.find(
          (row) => row.id === id && row.userId === userId,
        ) ?? null,
      findAccount: async (id, userId) =>
        mockFinancialAccountsStore.find(
          (row) => row.id === id && row.userId === userId,
        ) ?? null,
      findTransaction: async (id, userId) =>
        mockTransactionsStore.find(
          (row) => row.id === id && row.userId === userId,
        ) ?? null,
      findLinkedEvent: async (transactionId) =>
        mockInvestmentEventsStore.find(
          (row) => row.linkedTransactionId === transactionId,
        ) ?? null,
      findRequestEvent: async (requestId, userId) => {
        const ownedIds = new Set(
          mockInvestmentsStore
            .filter((row) => row.userId === userId)
            .map((row) => row.id),
        );
        return (
          mockInvestmentEventsStore.find(
            (row) =>
              ownedIds.has(row.investmentId) &&
              row.meta?.requestId === requestId,
          ) ?? null
        );
      },
      findPlan: async (id, investmentId, status) =>
        mockContributionPlansStore.find(
          (row) =>
            row.id === id &&
            row.investmentId === investmentId &&
            (status === undefined || row.status === status),
        ) ?? null,
      findGoal: async (id, userId) => {
        const goal = mockGoalsStore.find(
          (row) => row.id === id && row.userId === userId,
        );
        return goal
          ? { id: goal.id, trackingMode: goal.trackingMode ?? 'SAVINGS' }
          : null;
      },
      assignTransactionGoal: async (transaction, goalId) => {
        const row = mockTransactionsStore.find(
          (item) =>
            item.id === transaction.id && item.userId === transaction.userId,
        );
        const goal = mockGoalsStore.find(
          (item) => item.id === goalId && item.userId === transaction.userId,
        );
        if (!row || !goal)
          throw new NotFoundException('Transaction or goal not found.');
        row.goalId = goalId;
        row.updatedAt = new Date();
        goal.currentAmount += resolveGoalTransactionDelta(
          transaction,
          'SAVINGS',
        );
        goal.updatedAt = new Date();
      },
      createOpeningValuation: async (
        investmentId,
        userId,
        marketValue,
        snapshotDate,
      ) => {
        await this.snapshots.create({
          investmentId: String(investmentId),
          userId: String(userId),
          marketValue,
          snapshotDate: snapshotDate.toISOString(),
          source: 'manual',
        });
        const investment = mockInvestmentsStore.find(
          (row) => row.id === investmentId && row.userId === userId,
        );
        if (!investment) throw new NotFoundException('Investment not found.');
        investment.currentValue = marketValue;
        investment.currentValueSource = 'valuation_snapshot';
        investment.lastValuationAt = snapshotDate;
      },
      createExpectedBenefit: async (investmentId, data) => {
        await this.benefits.create(String(investmentId), data);
      },
      getMetadata: async () => structuredClone(mockInvestmentMetadata),
    };
  }

  run<T>(work: (session: FinancialWorkflowSession) => Promise<T>): Promise<T> {
    return runMockUnitOfWork(() => work(this.read()));
  }
}
