import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUUID, ValidateIf } from 'class-validator';

export class RecordContributionDto {
  @ApiProperty({ required: false, description: 'Stable identity for retries of the same activity' })
  @IsOptional()
  @IsUUID()
  requestId?: string;

  @ApiProperty({ description: 'Investment id' })
  @IsNotEmpty()
  @IsString()
  investmentId: string;

  @ApiProperty({ description: 'Contribution plan id', required: false })
  @IsOptional()
  @IsString()
  contributionPlanId?: string;

  @ApiProperty({ description: 'Savings goal this contribution counts toward', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  goalId?: number;

  @ApiProperty({ description: 'Existing cash transaction to attach instead of creating a new one', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  existingTransactionId?: number;

  @ApiProperty({ description: 'Contribution amount; taken from the transaction when existingTransactionId is set', required: false })
  @ValidateIf((dto: RecordContributionDto) => dto.existingTransactionId == null)
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount?: number;

  @ApiProperty({ description: 'Transaction date (YYYY-MM-DD); taken from the transaction when existingTransactionId is set', required: false })
  @ValidateIf((dto: RecordContributionDto) => dto.existingTransactionId == null)
  @IsDateString()
  transactionDate?: string;

  @ApiProperty({ description: 'Optional notes', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
