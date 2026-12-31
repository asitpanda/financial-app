import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import type { TransactionPeriod, TransactionScopeQuery } from '../transaction.types';

export const TRANSACTION_PERIODS: TransactionPeriod[] = [
  'all', 'custom', 'last7', 'last30', 'lastMonth', 'thisMonth', 'thisYear',
  'currentFinancialYear', 'previousFinancialYear',
];

export class TransactionReportingQueryDto implements TransactionScopeQuery {
  @ApiPropertyOptional({ minimum: 1, description: 'Omit for all owned accounts, including inactive accounts.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  accountId?: number;

  @ApiPropertyOptional({ enum: TRANSACTION_PERIODS, description: 'IST reporting periods; financial years start April 1. Do not combine shortcuts with date boundaries.' })
  @IsOptional()
  @IsIn(TRANSACTION_PERIODS)
  period?: TransactionPeriod;

  @ApiPropertyOptional({ description: 'Inclusive start. Date-only values use midnight Asia/Kolkata; timestamps retain their offset or default to IST.' })
  @IsOptional()
  @IsDateString({ strict: true })
  fromDate?: string;

  @ApiPropertyOptional({ description: 'Inclusive end, capped at reporting time. Date-only values include the entire IST day.' })
  @IsOptional()
  @IsDateString({ strict: true })
  toDate?: string;
}
