import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class InvestmentPerformanceHistoryPointResponseDto {
  @ApiProperty()
  date: string;

  @ApiProperty()
  currentValue: number;

  @ApiProperty({ description: 'Gross contributed capital through this point, including opening capital and qualifying savings-linked premiums; not reduced by withdrawals.' })
  investedValue: number;

  @ApiProperty({ description: 'Remaining value plus cumulative withdrawals/benefit receipts minus gross contributed capital.' })
  gainLossValue: number;

  @ApiProperty()
  gainLossPercentage: number;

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