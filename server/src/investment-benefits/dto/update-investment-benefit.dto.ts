import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CreateInvestmentBenefitDto } from './create-investment-benefit.dto';
import { InvestmentBenefitStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class UpdateInvestmentBenefitDto extends PartialType(CreateInvestmentBenefitDto) {
  @ApiPropertyOptional({
    enum: InvestmentBenefitStatus,
    description: 'Only expected benefits can transition to cancelled here. Recording receipt requires benefit realization; received financial details are immutable.',
  })
  @IsOptional()
  @IsEnum(InvestmentBenefitStatus)
  status?: InvestmentBenefitStatus;
}