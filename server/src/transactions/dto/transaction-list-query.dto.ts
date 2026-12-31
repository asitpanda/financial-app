import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { TransactionType } from '@prisma/client';
import { ListQueryDto } from '../../common/listing/list-query.dto';
import type { TransactionListQuery, TransactionPeriod } from '../transaction.types';
import { TRANSACTION_PERIODS } from './transaction-reporting-query.dto';

export class TransactionListQueryDto
  extends ListQueryDto
  implements TransactionListQuery
{
  @IsOptional()
  @IsIn(TRANSACTION_PERIODS)
  period?: TransactionPeriod;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  accountId?: number;

  @IsOptional()
  @IsIn(Object.values(TransactionType))
  type?: TransactionType;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === '' || value === null || value === undefined) return value === '' ? undefined : value;
    return Number(value);
  })
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @IsDateString({ strict: true })
  fromDate?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  toDate?: string;

  @IsOptional()
  @IsIn(['date', 'amount', 'createdAt'])
  sortBy?: 'date' | 'amount' | 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDirection?: 'asc' | 'desc';
}