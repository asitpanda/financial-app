import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class InvestmentPerformanceHistoryPointResponseDto {
  @ApiProperty()
  date: string;

  @ApiProperty()
  currentValue: number;

  @ApiProperty({ description: 'Gross contributed capital through this point, including opening capital and qualifying savings-linked premiums; not reduced by withdrawals.' })
  investedValue: number;

  @ApiProperty({ nullable: true, description: 'Remaining value plus cumulative withdrawals/benefit receipts minus gross contributed capital; unavailable when evidence is insufficient.' })
  gainLossValue: number | null;

  @ApiProperty({ nullable: true, description: 'Simple return; unavailable for zero or unknown contributed capital.' })
  gainLossPercentage: number | null;

  @ApiPropertyOptional()
  source?: string | null;

  @ApiPropertyOptional()
  eventType?: string | null;
}

export class InvestmentPerformanceResponseDto {
  @ApiProperty()
  investmentId: string | number;

  @ApiProperty({ nullable: true })
  performanceHistorySource: string | null;

  @ApiProperty({ type: [InvestmentPerformanceHistoryPointResponseDto] })
  performanceHistory: InvestmentPerformanceHistoryPointResponseDto[];
}