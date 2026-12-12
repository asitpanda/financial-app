import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { InvestmentPrismaRepository } from '../investments/repositories/investment.prisma.repository';
import { mapEventOutput } from '../investment-events/repositories/event.prisma.repository';
import { resolveGoalTransactionDelta } from '../goals/goal-progress';
import type {
  FinancialWorkflowDataSource,
  FinancialWorkflowSession,
} from './financial-workflow.port';

@Injectable()
export class FinancialWorkflowPrismaRepository implements FinancialWorkflowDataSource {
  constructor(
    private readonly prisma: PrismaService,
    private readonly investments: InvestmentPrismaRepository,
  ) {}

  read() {
    return this.session(this.prisma);
  }

  run<T>(work: (session: FinancialWorkflowSession) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      (transaction) => work(this.session(transaction)),
      { isolationLevel: 'Serializable' },
    );
  }

  private session(client: Prisma.TransactionClient): FinancialWorkflowSession {
    return {
      databaseTransaction: client,
      findInvestment: (id, userId) =>
        this.investments.findOne(id, userId, client),
      findAccount: (id, userId) =>
        client.financialAccount.findFirst({
          where: { id, userId },
          select: { id: true, currency: true },
        }),
      findTransaction: (id, userId) =>
        client.transaction.findFirst({ where: { id, userId } }),
      findLinkedEvent: async (linkedTransactionId) => {
        const row = await client.investmentEvent.findFirst({
          where: { linkedTransactionId },
        });
        return row ? mapEventOutput(row) : null;
      },
      findRequestEvent: async (requestId, userId) => {
        const row = await client.investmentEvent.findFirst({
          where: {
            investment: { userId },
            meta: { path: ['requestId'], equals: requestId },
          },
        });
        return row ? mapEventOutput(row) : null;
      },
      findPlan: async (id, investmentId, status) => {
        const row = await client.investmentContributionPlan.findFirst({
          where: { id, investmentId, status },
        });
        return row ? { ...row, amount: row.amount.toNumber() } : null;
      },
      findGoal: (id, userId) =>
        client.goal.findFirst({
          where: { id, userId },
          select: { id: true, trackingMode: true },
        }),
      assignTransactionGoal: async (transaction, goalId) => {
        await client.transaction.update({
          where: { id: transaction.id },
          data: { goalId },
        });
        await client.goal.update({
          where: { id: goalId },
          data: {
            currentAmount: {
              increment: resolveGoalTransactionDelta(transaction, 'SAVINGS'),
            },
          },
        });
      },
      createOpeningValuation: async (
        investmentId,
        userId,
        marketValue,
        snapshotDate,
      ) => {
        await client.valuationSnapshot.create({
          data: {
            investmentId,
            userId,
            marketValue,
            snapshotDate,
            source: 'manual',
          },
        });
        await client.investment.update({
          where: { id: investmentId },
          data: {
            currentValue: marketValue,
            currentValueSource: 'valuation_snapshot',
            lastValuationAt: snapshotDate,
          },
        });
      },
      createExpectedBenefit: async (investmentId, data) => {
        await client.investmentBenefit.create({
          data: {
            ...data,
            investmentId,
            benefitDate: new Date(data.benefitDate),
          },
        });
      },
      getMetadata: async () => {
        const rows = await client.appMetaConfigRef.findMany({
          where: {
            module: 'INVESTMENT',
            configType: { in: ['ASSET_TYPE', 'ASSET_CATEGORY'] },
            isActive: true,
          },
          orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        });
        return rows
          .filter((row) => row.configType === 'ASSET_TYPE')
          .map((row) => ({
            id: row.id,
            code: row.code,
            label: row.label,
            accountingTreatment: row.accountingTreatment,
            categories: rows
              .filter(
                (category) =>
                  category.configType === 'ASSET_CATEGORY' &&
                  category.parentId === row.id,
              )
              .map((category) => ({
                id: category.id,
                code: category.code,
                label: category.label,
                accountingTreatment: category.accountingTreatment,
              })),
          }));
      },
    };
  }
}
