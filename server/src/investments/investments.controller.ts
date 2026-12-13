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
    description: 'Investments-only runtime valuation: every non-protection holding uses its valid latest snapshot, otherwise contributions/premiums minus actual withdrawals and benefits, floored at zero. Estimates are not guaranteed surrender or market values and are not persisted. Settled holdings have zero remaining value. Main Dashboard and default detail behavior remain unchanged. Allocation and growth exclude closed holdings; lifetime KPIs include closed cash history. Protection, expected benefits, coverage and future/unconfirmed activity are excluded from wealth and performance. lifetimePerformance groups recorded history by currency with partial coverage; P/L and return remain nullable for missing capital or verified settlement evidence, not missing policy snapshots. unresolvedInvestmentIds identifies affected holdings. Growth preserves nullable contracts for insufficient evidence. Upcoming maturity uses recorded expected benefits due through day 90 with recorded/unrecorded counts. Contribution schedule reports current-month recurring occurrences; opening capital/income and actual benefit receipts remain separate activity fields.',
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
  getPerformance(@Param('id', ParseIntPipe) id: number, @CurrentUserId() userId: number, @Query('valuationMode') valuationMode?: string) {
    return valuationMode === 'portfolio' ? this.investmentsService.getPerformance(id, userId, true) : this.investmentsService.getPerformance(id, userId);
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