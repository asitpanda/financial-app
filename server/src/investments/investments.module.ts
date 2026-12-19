import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { InvestmentContributionPlansModule } from '../investment-contribution-plans/investment-contribution-plans.module';
import { InvestmentEventsModule } from '../investment-events/investment-events.module';
import { ValuationSnapshotsModule } from '../valuation-snapshots/valuation-snapshots.module';
import { DatabaseModule } from '../database/database.module';
import { InvestmentAssetTaxonomyModule } from '../investment-asset-taxonomy/investment-asset-taxonomy.module';
import { InvestmentsController } from './investments.controller';
import { InvestmentsService } from './investments.service';
import { InvestmentMockRepository } from './repositories/investment.mock.repository';
import { InvestmentPrismaRepository } from './repositories/investment.prisma.repository';
import { InvestmentRepository } from './repositories/investment.repository';
import { createProviderBackedBinding } from '../database/db-provider';
import { AnalyticsEngineService } from './analytics/analytics-engine.service';
import { InvestmentBenefitsModule } from '../investment-benefits/investment-benefits.module';
import { FinancialWorkflowsModule } from '../financial-workflows/financial-workflows.module';
import { InvestmentCalculationEngine } from './calculation/investment-calculation.engine';

@Module({
  imports: [ConfigModule, DatabaseModule, InvestmentAssetTaxonomyModule, InvestmentContributionPlansModule, InvestmentEventsModule, ValuationSnapshotsModule, InvestmentBenefitsModule, FinancialWorkflowsModule],
  controllers: [InvestmentsController],
  providers: [
    InvestmentPrismaRepository,
    InvestmentMockRepository,
    createProviderBackedBinding({
      token: 'INVESTMENT_DATA_SOURCE',
      databaseToken: InvestmentPrismaRepository,
      mockToken: InvestmentMockRepository,
      logLabel: '📈 Investments',
    }),
    InvestmentRepository,
    AnalyticsEngineService,
    InvestmentCalculationEngine,
    InvestmentsService,
  ],
  exports: [InvestmentRepository, InvestmentsService, AnalyticsEngineService],
})
export class InvestmentsModule {}