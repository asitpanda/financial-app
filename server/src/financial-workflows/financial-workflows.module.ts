import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { createProviderBackedBinding } from '../database/db-provider';
import { FinancialWorkflowRepository } from './financial-workflow.repository';
import { FinancialWorkflowPrismaRepository } from './financial-workflow.prisma.repository';
import { FinancialWorkflowMockRepository } from './financial-workflow.mock.repository';
import { ValuationSnapshotMockRepository } from '../valuation-snapshots/repositories/valuation-snapshot.mock.repository';
import { BenefitMockRepository } from '../investment-benefits/repositories/benefit.mock.repository';
import { InvestmentPrismaRepository } from '../investments/repositories/investment.prisma.repository';

@Module({
  imports: [ConfigModule, DatabaseModule],
  providers: [
    FinancialWorkflowRepository,
    FinancialWorkflowPrismaRepository,
    FinancialWorkflowMockRepository,
    InvestmentPrismaRepository,
    ValuationSnapshotMockRepository,
    BenefitMockRepository,
    createProviderBackedBinding({
      token: 'FINANCIAL_WORKFLOW_DATA_SOURCE',
      databaseToken: FinancialWorkflowPrismaRepository,
      mockToken: FinancialWorkflowMockRepository,
      logLabel: 'Financial workflows',
    }),
  ],
  exports: [FinancialWorkflowRepository],
})
export class FinancialWorkflowsModule {}
