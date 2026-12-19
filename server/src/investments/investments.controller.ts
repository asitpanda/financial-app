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
  @ApiOperation({ summary: 'Get paginated investment summary rows', description: 'InvestmentCalculationEngine supplies the same positions as Investments widgets and portfolio detail: ordinary no-snapshot values include opening and subsequent retained income; valid snapshots take precedence. Rows retain gross contributed/received amounts, nullable P/L and savings-insurance funding estimates. Incomplete valuation evidence produces an explicit error. Filtering, pagination and page-scoped fact loading remain unchanged; no mixed-currency aggregation or persisted valuation update is performed.' })
  @ApiOkResponse({ type: InvestmentSummaryPageResponseDto })
  findAll(@CurrentUserId() userId: number, @Query() query: InvestmentListQueryDto) {
    return this.investmentsService.findPage(userId, query);
  }

  @Get('dashboard')
  @ApiOperation({
    summary: 'Get Investments dashboard widget payloads',
    description: 'Calculation version 2 uses InvestmentCalculationEngine for current positions and dated widget valuations. Ordinary no-snapshot estimates include confirmed opening and subsequent retained income, not as capital or external receipts. Valid snapshots take precedence and include eligible subsequent activity; savings-insurance policy is unchanged. Incomplete current valuation evidence produces an explicit error. lifetimePerformance supplies the four KPI cards. Each widgets node maps to one Investments UI widget: portfolioGrowth, contributionSchedule, assetTypePerformance, insurancePosition, capitalDeployment, wealthGrowthBreakdown and maturityBenefitOutlook. Closed holdings have zero remaining wealth; incomplete capital/settlement evidence leaves P/L unavailable. Asset-type and category rows return null returnAmount if any included holding has unavailable engine P/L, and null returnPercentage for unavailable P/L or zero capital. Expected benefits and protection coverage do not increase actual wealth. Grid, default/portfolio detail, performance history and main Dashboard investment analytics use the same engine.',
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
  @ApiOperation({ summary: 'Get investment performance history', description: 'InvestmentCalculationEngine resolves each confirmed-event or valid-snapshot date, matching detail. valuationMode=portfolio remains accepted but no longer changes calculations. Opening and subsequent retained income are included in ordinary no-snapshot estimates. Missing valuation evidence produces an explicit error; P/L and return remain nullable when evidence or denominator is insufficient.' })
  @ApiOkResponse({ type: InvestmentPerformanceResponseDto })
  getPerformance(@Param('id', ParseIntPipe) id: number, @CurrentUserId() userId: number, @Query('valuationMode') valuationMode?: string) {
    return valuationMode === 'portfolio' ? this.investmentsService.getPerformance(id, userId, true) : this.investmentsService.getPerformance(id, userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an investment by ID', description: 'InvestmentCalculationEngine supplies the same current position and nullable P/L as Investments widgets, paginated rows and history. valuationMode=portfolio remains accepted but no longer changes calculations. Ordinary no-snapshot estimates include opening and subsequent retained income; snapshots remain authoritative. Incomplete valuation evidence produces an explicit error.' })
  @ApiOkResponse({ type: InvestmentDetailResponseDto })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUserId() userId: number, @Query('valuationMode') valuationMode?: string) {
    return valuationMode === 'portfolio' ? this.investmentsService.findDetailShell(id, userId, true)
      : this.investmentsService.findOne(id, userId);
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