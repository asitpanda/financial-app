import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('api/dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get main Dashboard financial position and six widget payloads',
    description: 'Calculation version 2 uses InvestmentCalculationEngine for investment positions, retirement trends and dated investment wealth, matching Investments APIs. Ordinary no-snapshot wealth includes retained income without treating it as capital or external cash flow. financialPosition supplies all four KPI cards. widgets contains exactly financialWealthProgression, cashAvailabilityOutlook, retirementWealth, financialMovementSummary, accountOverview and goalsOverview. Recorded history is partial; unsupported endpoints remain gaps. Cash/account calculations, schedule assumptions and currency restrictions are unchanged.' })
  getDashboard(@CurrentUserId() userId: number) {
    return this.service.getDashboard(userId);
  }
}
