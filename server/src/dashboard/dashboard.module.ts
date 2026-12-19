import { Module } from '@nestjs/common';
import { InvestmentsModule } from '../investments/investments.module';
import { FinancialAccountsModule } from '../financial-accounts/financial-accounts.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { TransactionsModule } from '../transactions/transactions.module';
import { GoalsModule } from '../goals/goals.module';

@Module({
  imports: [InvestmentsModule, FinancialAccountsModule, TransactionsModule, GoalsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
