import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvestmentsService } from './investments.service';
import { CreateInvestmentDto } from './dto/create-investment.dto';
import { InvestmentDetailResponseDto } from './dto/investment-detail-response.dto';
import { InvestmentMetadataResponseDto } from './dto/investment-metadata-response.dto';
import { InvestmentPerformanceResponseDto } from './dto/investment-performance-response.dto';
import { UpdateInvestmentDto } from './dto/update-investment.dto';
import { InvestmentListQueryDto } from './dto/investment-list-query.dto';
import { InvestmentSummaryPageResponseDto } from './dto/investment-summary-response.dto';
import { CurrentUserId } from '../auth/current-user-id.decorator';

@ApiTags('investments')
@Controller('api/investments')
@ApiBearerAuth()
export class InvestmentsController {
  constructor(private readonly investmentsService: InvestmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new investment' })
  create(@Body() createInvestmentDto: CreateInvestmentDto, @CurrentUserId() userId: number) {
    return this.investmentsService.create(createInvestmentDto, userId);
  }

  @Get()
  @ApiOperation({ summary: 'Get paginated investment summary rows' })
  @ApiOkResponse({ type: InvestmentSummaryPageResponseDto })
  findAll(@CurrentUserId() userId: number, @Query() query: InvestmentListQueryDto) {
    return this.investmentsService.findPage(userId, query);
  }

  @Get('dashboard')
  @ApiOperation({
    summary: 'Get widget-level dashboard analytics for investments',
    description: 'Current widgets exclude closed holdings and future facts. The additive lifetimePerformance array groups recorded history by currency, with partial coverage and nullable currentValue/profitLoss/returnPercentage when evidence is unresolved; unresolvedInvestmentIds identifies affected holdings. Each group includes scope, historyQuality, investmentCount, closedInvestmentCount, totalContributed and totalReceived. widgets.kpis.upcomingMaturity sums recorded expected maturity benefits due today through day 90 and exposes recordedCount/unrecordedCount, not inferred valuations. widgets.contributionSchedule reports current-month scheduled occurrences for active recurring plans, reconciles confirmed recurring payments by due date, and excludes skipped/cancelled occurrences; it is not a lifetime outstanding-plan total. Period activity separates openingCapital, openingIncomeCredit and newBenefitReceipt; cumulativeReceived includes withdrawals and benefits, while cumulativeWithdrawn includes withdrawals only. Cash-flow quality is partial or unknown.',
  })
  getDashboardAnalytics(@CurrentUserId() userId: number) {
    return this.investmentsService.getDashboardAnalytics(userId);
  }

  @Get('metadata')
  @ApiOperation({ summary: 'Get investment metadata for classification and form configuration' })
  @ApiOkResponse({ type: InvestmentMetadataResponseDto })
  getMetadata() {
    return this.investmentsService.getMetadata();
  }

  @Get(':id/performance')
  @ApiOperation({ summary: 'Get investment performance history' })
  @ApiOkResponse({ type: InvestmentPerformanceResponseDto })
  getPerformance(@Param('id', ParseIntPipe) id: number, @CurrentUserId() userId: number) {
    return this.investmentsService.getPerformance(id, userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an investment by ID' })
  @ApiOkResponse({ type: InvestmentDetailResponseDto })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUserId() userId: number) {
    return this.investmentsService.findOne(id, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an investment' })
  update(@Param('id', ParseIntPipe) id: number, @Body() updateInvestmentDto: UpdateInvestmentDto, @CurrentUserId() userId: number) {
    return this.investmentsService.update(id, updateInvestmentDto, userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an investment', description: 'Closed investments and investments with confirmed financial activity, including opening imports or future-dated confirmed events, cannot be deleted.' })
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUserId() userId: number) {
    return this.investmentsService.remove(id, userId);
  }
}