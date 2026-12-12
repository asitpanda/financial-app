import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvestmentBenefitType, InvestmentEventType, TransactionType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsPositive, IsString, Min, ValidateNested } from 'class-validator';

export const BENEFIT_REALIZATION_EVENT_TYPES: readonly InvestmentEventType[] = [
  InvestmentEventType.BENEFIT_RECEIPT,
  InvestmentEventType.WITHDRAWAL_PRINCIPAL,
  InvestmentEventType.INCOME_CREDIT,
];

export class BenefitRealizationTransactionDto {
  @ApiPropertyOptional({ enum: [TransactionType.INVESTMENT], default: TransactionType.INVESTMENT })
  @IsOptional() @IsIn([TransactionType.INVESTMENT]) type?: TransactionType;
  @ApiPropertyOptional({ description: 'Not supported for benefit payouts; source-account debits are rejected.' })
  @IsOptional() @IsNumber() sourceAccountId?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() destinationAccountId?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() categoryId?: number;
  @ApiPropertyOptional({ description: 'Not supported for benefit payouts; goal linkage is rejected to avoid counting existing goal funding again.' })
  @IsOptional() @IsNumber() goalId?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class InvestmentBenefitRealizationComponentDto {
  @ApiProperty({ enum: [...BENEFIT_REALIZATION_EVENT_TYPES] })
  @IsIn(BENEFIT_REALIZATION_EVENT_TYPES)
  eventType: InvestmentEventType;
  @ApiProperty()
  @IsNumber() @IsPositive()
  amount: number;
  @ApiPropertyOptional({ description: 'Actual receipt date; must not be in the future. Defaults to the benefit date for an existing benefit, or now for quick realization.' })
  @IsOptional() @IsDateString() eventDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional({ type: BenefitRealizationTransactionDto, description: 'Optional external payout transaction. Requires an effective destination account and is not allowed for retained income credits.' })
  @IsOptional() @IsObject() @ValidateNested() @Type(() => BenefitRealizationTransactionDto)
  transaction?: BenefitRealizationTransactionDto;
}

export class RealizeInvestmentBenefitDto {
  @ApiProperty({ type: [InvestmentBenefitRealizationComponentDto] })
  @ValidateNested({ each: true }) @Type(() => InvestmentBenefitRealizationComponentDto)
  components: InvestmentBenefitRealizationComponentDto[];
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional() @IsNumber() @IsPositive()
  benefitAmount?: number;
  @ApiPropertyOptional()
  @IsOptional() @IsDateString()
  benefitDate?: string;
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional() @IsInt() @Min(1)
  destinationAccountId?: number | null;
  @ApiPropertyOptional()
  @IsOptional() @IsString()
  notes?: string;
  @ApiPropertyOptional({ default: false }) @IsOptional() closesInvestment?: boolean;
}

export class QuickRealizeInvestmentBenefitDto extends InvestmentBenefitRealizationComponentDto {
  @ApiProperty({ enum: InvestmentBenefitType })
  @IsEnum(InvestmentBenefitType)
  benefitType: InvestmentBenefitType;
  @ApiPropertyOptional() @IsOptional() @IsDateString() benefitDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() benefitNotes?: string;
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional() @IsInt() @Min(1)
  destinationAccountId?: number | null;
  @ApiPropertyOptional({ default: false }) @IsOptional() closesInvestment?: boolean;
}