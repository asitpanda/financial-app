import { Module } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { TransactionsController } from './transactions.controller';
import { TransactionPrismaRepository } from './repositories/transaction.prisma.repository';
import { TransactionMockRepository } from './repositories/transaction.mock.repository';
import { TransactionRepository } from './repositories/transaction.repository';
import { InvestmentEventsModule } from '../investment-events/investment-events.module';
import { InvestmentContributionPlansModule } from '../investment-contribution-plans/investment-contribution-plans.module';
import { InvestmentsModule } from '../investments/investments.module';
import { CategoriesModule } from '../categories/categories.module';
import { FinancialAccountsModule } from '../financial-accounts/financial-accounts.module';
import { createProviderBackedBinding } from '../database/db-provider';
import { FinancialWorkflowsModule } from '../financial-workflows/financial-workflows.module';

@Module({
  imports: [
    FinancialWorkflowsModule,
    InvestmentEventsModule,
    InvestmentContributionPlansModule,
    InvestmentsModule,
    CategoriesModule,
    FinancialAccountsModule,
  ],
  controllers: [TransactionsController],
  exports: [TransactionsService],
  providers: [
    TransactionsService,
    TransactionPrismaRepository,
    TransactionMockRepository,
    createProviderBackedBinding({
      token: 'TRANSACTION_DATA_SOURCE',
      databaseToken: TransactionPrismaRepository,
      mockToken: TransactionMockRepository,
      logLabel: '💸 Transactions',
    }),
    TransactionRepository,
  ],
})
export class TransactionsModule {}
