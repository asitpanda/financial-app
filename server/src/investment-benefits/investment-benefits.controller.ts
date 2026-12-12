import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { CreateInvestmentBenefitDto } from './dto/create-investment-benefit.dto';
import { QuickRealizeInvestmentBenefitDto, RealizeInvestmentBenefitDto } from './dto/realize-investment-benefit.dto';
import { UpdateInvestmentBenefitDto } from './dto/update-investment-benefit.dto';
import { InvestmentBenefitsService } from './investment-benefits.service';

@ApiTags('investment-benefits')
@Controller('api')
@ApiBearerAuth()
export class InvestmentBenefitsController {
  constructor(private readonly service: InvestmentBenefitsService) {}

  @Get('investment-benefits')
  findAll(@CurrentUserId() userId: number) {
    return this.service.findAll(userId);
  }

  @Get('investments/:investmentId/benefits')
  findAllByInvestment(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @CurrentUserId() userId: number,
  ) {
    return this.service.findAllByInvestment(String(investmentId), userId);
  }

  @Post('investments/:investmentId/benefits')
  create(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Body() dto: CreateInvestmentBenefitDto,
    @CurrentUserId() userId: number,
  ) {
    return this.service.create(String(investmentId), dto, userId);
  }

  @Get('investments/:investmentId/benefits/:benefitId')
  findOne(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Param('benefitId', ParseIntPipe) benefitId: number,
    @CurrentUserId() userId: number,
  ) {
    return this.service.findOneWithDetails(String(benefitId), String(investmentId), userId);
  }

  @Patch('investments/:investmentId/benefits/:benefitId')
  @ApiOperation({ summary: 'Update a benefit', description: 'Expected benefits may be edited or cancelled. Receipt requires realization, not a status-only edit. Received or realization-linked financial details are immutable; notes may be changed while the investment is open.' })
  update(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Param('benefitId', ParseIntPipe) benefitId: number,
    @Body() dto: UpdateInvestmentBenefitDto,
    @CurrentUserId() userId: number,
  ) {
    return this.service.update(String(benefitId), String(investmentId), dto, userId);
  }

  @Delete('investments/:investmentId/benefits/:benefitId')
  @ApiOperation({ summary: 'Delete an unrealized benefit', description: 'Received or realization-linked benefits cannot be deleted independently. Closed investments cannot be modified.' })
  remove(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Param('benefitId', ParseIntPipe) benefitId: number,
    @CurrentUserId() userId: number,
  ) {
    return this.service.remove(String(benefitId), String(investmentId), userId);
  }

  @Post('investments/:investmentId/benefits/:benefitId/realize')
  @ApiOperation({ summary: 'Record actual benefit receipt', description: 'Actual component dates cannot be future. Optional payout transactions must be INVESTMENT with an owned, same-currency destination, no source account and no goal. Destination falls back from the component to the submitted/stored benefit, then investment account. Retained income cannot create a bank receipt. Optional closure records final settlement evidence and pauses active plans atomically; received-benefit financial correction/reversal is not supported.' })
  realize(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Param('benefitId', ParseIntPipe) benefitId: number,
    @Body() dto: RealizeInvestmentBenefitDto,
    @CurrentUserId() userId: number,
  ) {
    return this.service.realize(String(benefitId), String(investmentId), dto, userId);
  }

  @Post('investments/:investmentId/benefits/quick-realize')
  @ApiOperation({ summary: 'Create a benefit and record receipt atomically', description: 'Uses the same receipt and closure safeguards as existing-benefit realization. Actual component dates default to now, not a future expected benefit date. Transaction-free manual realization remains supported.' })
  quickRealize(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Body() dto: QuickRealizeInvestmentBenefitDto,
    @CurrentUserId() userId: number,
  ) {
    return this.service.quickRealize(String(investmentId), dto, userId);
  }
}