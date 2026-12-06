import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsString, IsOptional, IsDateString, IsEnum, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { GoalTrackingMode } from '@prisma/client';

export class CreateGoalDto {
  @ApiProperty({ description: 'Goal name' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiProperty({ description: 'Goal category id' })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  categoryId: number;

  @ApiProperty({ description: 'Category label snapshot' })
  @IsNotEmpty()
  @IsString()
  categoryLabelSnapshot: string;

  @ApiProperty({ description: 'Goal description', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Target amount' })
  @IsNotEmpty()
  @IsNumber()
  targetAmount: number;

  @ApiProperty({ description: 'Goal icon key', required: false })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiProperty({ description: 'Current amount', required: false })
  @IsOptional()
  @IsNumber()
  currentAmount?: number;

  @ApiProperty({ enum: GoalTrackingMode, required: false, default: GoalTrackingMode.SAVINGS })
  @IsOptional()
  @IsEnum(GoalTrackingMode)
  trackingMode?: GoalTrackingMode;

  @ApiProperty({ description: 'Progress before linked transactions', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  openingAmount?: number;

  @ApiProperty({ description: 'Deadline', required: false })
  @IsOptional()
  @IsDateString()
  deadline?: string;
}
