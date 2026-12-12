import { BadRequestException } from '@nestjs/common';
import { InvestmentBenefitStatus } from '@prisma/client';
import type { UpdateInvestmentBenefitDto } from './dto/update-investment-benefit.dto';
import type { InvestmentBenefitRecord } from './investment-benefit.types';

export function assertBenefitUpdate(
  existing: InvestmentBenefitRecord,
  data: UpdateInvestmentBenefitDto,
  hasRealizedEvents = false,
) {
  if (data.status !== undefined && data.status !== existing.status) {
    if (data.status === InvestmentBenefitStatus.RECEIVED) {
      throw new BadRequestException('Use benefit realization to record a received benefit and its financial activity.');
    }
    if (existing.status !== InvestmentBenefitStatus.EXPECTED || data.status !== InvestmentBenefitStatus.CANCELLED) {
      throw new BadRequestException('Only expected benefits can be cancelled.');
    }
  }

  if (existing.status !== InvestmentBenefitStatus.RECEIVED && !hasRealizedEvents) return;

  const financialDetailsChanged =
    (data.benefitType !== undefined && data.benefitType !== existing.benefitType) ||
    (data.amount !== undefined && data.amount !== existing.amount) ||
    (data.benefitDate !== undefined && new Date(data.benefitDate).getTime() !== existing.benefitDate.getTime()) ||
    (data.destinationAccountId !== undefined && data.destinationAccountId !== existing.destinationAccountId) ||
    (data.status !== undefined && data.status !== existing.status);

  if (financialDetailsChanged) {
    throw new BadRequestException(
      'Received benefit financial details cannot be changed independently. Synchronized benefit corrections are not yet supported.',
    );
  }
}

export function assertBenefitDeletable(status: InvestmentBenefitStatus, hasRealizedEvents = false) {
  if (status === InvestmentBenefitStatus.RECEIVED || hasRealizedEvents) {
    throw new BadRequestException('Received benefits cannot be deleted independently of their recorded financial activity.');
  }
}
