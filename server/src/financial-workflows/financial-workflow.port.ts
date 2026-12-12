import type { Prisma } from '@prisma/client';
import type { InvestmentRecord } from '../investments/investment.types';
import type { InvestmentEventRecord } from '../investment-events/investment-event.types';
import type { InvestmentContributionPlanRecord } from '../investment-contribution-plans/investment-contribution-plan.types';
import type { TransactionRecord } from '../transactions/transaction.types';
import type { GoalRecord } from '../goals/goal.types';
import type { InvestmentMetadataAssetTypeDto } from '../investments/dto/investment-metadata-response.dto';
import type { CreateInvestmentBenefitDto } from '../investment-benefits/dto/create-investment-benefit.dto';

export interface FinancialWorkflowSession {
  readonly databaseTransaction?: Prisma.TransactionClient;
  findInvestment(id: number, userId: number): Promise<InvestmentRecord | null>;
  findAccount(
    id: number,
    userId: number,
  ): Promise<{ id: number; currency: string } | null>;
  findTransaction(
    id: number,
    userId: number,
  ): Promise<TransactionRecord | null>;
  findLinkedEvent(transactionId: number): Promise<InvestmentEventRecord | null>;
  findRequestEvent(
    requestId: string,
    userId: number,
  ): Promise<InvestmentEventRecord | null>;
  findPlan(
    id: number,
    investmentId: number,
    status?: string,
  ): Promise<InvestmentContributionPlanRecord | null>;
  findGoal(
    id: number,
    userId: number,
  ): Promise<Pick<GoalRecord, 'id' | 'trackingMode'> | null>;
  assignTransactionGoal(
    transaction: TransactionRecord,
    goalId: number,
  ): Promise<void>;
  createOpeningValuation(
    investmentId: number,
    userId: number,
    value: number,
    date: Date,
  ): Promise<void>;
  createExpectedBenefit(
    investmentId: number,
    data: CreateInvestmentBenefitDto,
  ): Promise<void>;
  getMetadata(): Promise<InvestmentMetadataAssetTypeDto[]>;
}

export interface FinancialWorkflowDataSource {
  read(): FinancialWorkflowSession;
  run<T>(work: (session: FinancialWorkflowSession) => Promise<T>): Promise<T>;
}
