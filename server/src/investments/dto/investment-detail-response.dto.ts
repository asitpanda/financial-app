import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class InvestmentActiveContributionPlanResponseDto {
  @ApiProperty()
  id: string | number;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  cadenceUnit: string;

  @ApiProperty()
  cadenceInterval: number;

  @ApiPropertyOptional()
  historicalImportMode?: string;

  @ApiPropertyOptional()
  anchorDate?: string | null;

  @ApiPropertyOptional()
  nextDueDate?: string | null;

  @ApiPropertyOptional()
  endDate?: string | null;

  @ApiPropertyOptional()
  status?: string;
}

export class InvestmentLatestSnapshotResponseDto {
  @ApiProperty()
  id: string | number;

  @ApiProperty()
  snapshotDate: string;

  @ApiProperty()
  marketValue: number;

  @ApiPropertyOptional()
  units?: number | null;

  @ApiPropertyOptional()
  price?: number | null;

  @ApiPropertyOptional()
  source?: string | null;
}

export class InvestmentDetailResponseDto {
  @ApiProperty()
  id: string | number;

  @ApiPropertyOptional()
  accountId?: number | null;

  @ApiPropertyOptional()
  assetTaxonomyId?: string | number | null;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  assetType?: string;

  @ApiPropertyOptional()
  assetCategory?: string;

  @ApiPropertyOptional()
  institutionName?: string | null;

  @ApiProperty()
  totalInvested: number;

  @ApiPropertyOptional()
  currentValue?: number;

  @ApiPropertyOptional({ description: 'Gross contributed capital when valuationMode=portfolio.' })
  totalContributed?: number;

  @ApiPropertyOptional({ description: 'Actual withdrawals and benefits when valuationMode=portfolio.' })
  totalReceived?: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  gainLossAmount?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  gainLossPercentage?: number | null;

  @ApiPropertyOptional()
  premiumsPaid?: number;

  @ApiPropertyOptional({ description: 'Actual withdrawals plus received benefits for a closed investment.' })
  realizedAmount?: number;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Recorded receipts minus gross capital; null without sufficient capital and closure evidence. Not trade-level realized gains.' })
  realizedProfitLoss?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Simple return on gross capital; null when closure evidence or a positive capital denominator is unavailable.' })
  realizedProfitLossPercentage?: number | null;

  @ApiPropertyOptional()
  startDate?: string | null;

  @ApiProperty()
  status: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Actual settlement date recorded by benefit-driven closure, not the maturity or valuation date. Legacy records can be null.' })
  closedAt?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Unique final settlement benefit reference; null for legacy closures without recorded evidence.' })
  closingBenefitId?: number | null;

  @ApiPropertyOptional()
  maturityDate?: string | null;

  @ApiPropertyOptional()
  currency?: string;

  @ApiPropertyOptional()
  contributionMode?: string;

  @ApiPropertyOptional()
  currentValueSource?: string | null;

  @ApiPropertyOptional()
  lastValuationAt?: string | null;

  @ApiPropertyOptional()
  insuranceCover?: number;

  @ApiPropertyOptional()
  referenceNumber?: string | null;

  @ApiPropertyOptional()
  notes?: string | null;

  @ApiPropertyOptional({ type: InvestmentActiveContributionPlanResponseDto, nullable: true })
  activeContributionPlan?: InvestmentActiveContributionPlanResponseDto | null;

  @ApiProperty()
  eventCount: number;

  @ApiProperty()
  snapshotCount: number;

  @ApiPropertyOptional({ type: InvestmentLatestSnapshotResponseDto, nullable: true })
  latestSnapshot?: InvestmentLatestSnapshotResponseDto | null;

  @ApiPropertyOptional()
  createdAt?: string;

  @ApiPropertyOptional()
  updatedAt?: string;
}