import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvestmentActiveContributionPlanResponseDto } from './investment-detail-response.dto';
import { PaginationMetaDto } from '../../common/listing/pagination-meta.dto';
import type { InvestmentBenefitRecord } from '../../investment-benefits/investment-benefit.types';

export class InvestmentSummaryResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  assetType?: string;

  @ApiPropertyOptional()
  assetCategory?: string;

  @ApiPropertyOptional()
  institutionName?: string | null;

  @ApiProperty({ description: 'Legacy principal field; ordinary investments retain net capital, which may be negative after profit withdrawals.' })
  totalInvested: number;

  @ApiProperty({ description: 'Gross confirmed capital contributions as of now, using a legacy basis fallback when capital history is absent.' })
  totalContributed: number;

  @ApiProperty({ description: 'Confirmed withdrawals plus benefit receipts as of now; excludes retained income.' })
  totalReceived: number;

  @ApiProperty({ description: 'Paginated rows use the shared portfolio resolver: valid snapshots first, otherwise remaining funding estimates; closed and protection holdings have zero remaining value.' })
  currentValue: number;

  @ApiPropertyOptional({ description: 'Confirmed savings-linked capital or protection premiums; absent for ordinary investments.' })
  premiumsPaid?: number;

  @ApiPropertyOptional({ type: [Object], description: 'Investment-scoped benefit records for paginated holding rows; no dashboard enrichment is required.' })
  benefits?: InvestmentBenefitRecord[];

  @ApiProperty({ type: Number, nullable: true, description: 'Remaining value plus receipts minus gross capital; null for closed investments without sufficient capital and settlement evidence.' })
  gainLossAmount: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Simple return on gross capital; unavailable for zero/unknown capital or unresolved closed performance.' })
  gainLossPercentage?: number | null;

  @ApiProperty()
  status: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Recorded actual closure date, not inferred from maturity or valuation.' })
  closedAt?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Final settlement benefit reference; legacy closure evidence may be absent.' })
  closingBenefitId?: number | null;

  @ApiPropertyOptional()
  currency?: string;

  @ApiPropertyOptional()
  maturityDate?: string | null;

  @ApiPropertyOptional()
  lastValuationAt?: string | null;

  @ApiPropertyOptional()
  currentValueSource?: string | null;

  @ApiPropertyOptional({ type: InvestmentActiveContributionPlanResponseDto, nullable: true })
  activeContributionPlan?: InvestmentActiveContributionPlanResponseDto | null;
}

export class InvestmentSummaryPageResponseDto {
  @ApiProperty({ type: [InvestmentSummaryResponseDto] })
  data: InvestmentSummaryResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  pagination: PaginationMetaDto;
}