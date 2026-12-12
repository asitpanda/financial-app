import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsNotFutureDate } from '../../common/validators/is-not-future-date.validator';

export class CreateValuationSnapshotDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  investmentId: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsDateString()
  @IsNotFutureDate()
  snapshotDate: string;

  @ApiProperty({ minimum: 0, description: 'Observed investment value. Zero is valid; negative values are rejected.' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  marketValue: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  units?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  price?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  source?: string;
}