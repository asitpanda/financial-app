import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvestmentEventsService } from './investment-events.service';
import { CreateInvestmentEventDto } from './dto/create-investment-event.dto';
import { UpdateInvestmentEventDto } from './dto/update-investment-event.dto';
import { CurrentUserId } from '../auth/current-user-id.decorator';

@ApiTags('investment-events')
@Controller('api')
@ApiBearerAuth()
export class InvestmentEventsController {
  constructor(private readonly service: InvestmentEventsService) {}

  @Get('investments/:investmentId/events')
  async findAllByInvestment(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @CurrentUserId() userId: number,
  ) {
    return this.service.findAllByInvestment(String(investmentId), userId);
  }

  @Post('investments/:investmentId/events')
  async create(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Body() createInvestmentEventDto: CreateInvestmentEventDto,
    @CurrentUserId() userId: number,
  ) {
    return this.service.create({
      ...createInvestmentEventDto,
      investmentId: String(investmentId),
    }, userId);
  }

  @Get('investments/:investmentId/events/:eventId')
  async findOne(
    @Param('investmentId', ParseIntPipe) _investmentId: number,
    @Param('eventId', ParseIntPipe) eventId: number,
    @CurrentUserId() userId: number,
  ) {
    return this.service.findOne(String(eventId), userId);
  }

  @Patch('investments/:investmentId/events/:eventId')
  @ApiOperation({ summary: 'Correct investment activity', description: 'Amount, date and notes corrections synchronize linked cash, goal progress and derived values atomically. Recurring payment corrections do not change the plan template. Benefit-owned activity cannot be corrected independently.' })
  async update(
    @Param('investmentId', ParseIntPipe) investmentId: number,
    @Param('eventId', ParseIntPipe) eventId: number,
    @Body() updateInvestmentEventDto: UpdateInvestmentEventDto,
    @CurrentUserId() userId: number,
  ) {
    return this.service.update(String(eventId), {
      ...updateInvestmentEventDto,
      investmentId: String(investmentId),
    }, userId);
  }

  @Delete('investments/:investmentId/events/:eventId')
  @ApiOperation({ summary: 'Delete investment activity', description: 'Reverses eligible linked cash and goal effects atomically. Confirmed scheduled contributions/premiums with a valid original due date can reopen that occurrence, preserving plan status and other settled occurrences. Benefit-owned activity cannot be deleted independently.' })
  async remove(
    @Param('investmentId', ParseIntPipe) _investmentId: number,
    @Param('eventId', ParseIntPipe) eventId: number,
    @CurrentUserId() userId: number,
  ) {
    return this.service.remove(String(eventId), userId);
  }
}
