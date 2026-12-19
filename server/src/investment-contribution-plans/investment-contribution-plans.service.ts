import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InvestmentEventType } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { CreateInvestmentContributionPlanDto } from './dto/create-investment-contribution-plan.dto';
import { UpdateInvestmentContributionPlanDto } from './dto/update-investment-contribution-plan.dto';
import { ConfirmRecurringContributionPlanDto } from './dto/confirm-recurring-contribution-plan.dto';
import { PreviewRecurringContributionPlanDto } from './dto/preview-recurring-contribution-plan.dto';
import { SkipCurrentContributionDto } from './dto/skip-current-contribution.dto';
import type {
  InvestmentContributionPlanRecord,
  PreviewOpeningBalanceOccurrence,
  RecurringPlanLike,
  ScheduledContributionOccurrence,
} from './investment-contribution-plan.types';
import { ContributionPlanRepository } from './repositories/contribution-plan.repository';
import {
  RecurringCadenceUnit,
  RecurringScheduleCalculator,
} from './recurring-schedule-calculator.service';
import { InvestmentRepository } from '../investments/repositories/investment.repository';

@Injectable()
export class InvestmentContributionPlansService {
  private readonly writableStatuses = new Set(['active', 'paused', 'completed', 'closed', 'cancelled']);

  constructor(
    private readonly repository: ContributionPlanRepository,
    private readonly scheduleCalculator: RecurringScheduleCalculator,
    private readonly investmentRepository: InvestmentRepository,
  ) {}

  private normalizePlanStatus(status: string | null | undefined) {
    return String(status || 'active').trim().toLowerCase();
  }

  private getEffectiveAnchorDate(
    anchorDate: string | undefined,
    fallbackPlan?: InvestmentContributionPlanRecord | null,
  ) {
    if (anchorDate !== undefined) {
      return anchorDate;
    }

    if (!fallbackPlan?.anchorDate) {
      return undefined;
    }

    return this.toDateOnlyString(this.toUtcDateOnly(fallbackPlan.anchorDate));
  }

  private getEffectiveEndDate(
    endDate: string | undefined,
    fallbackPlan?: InvestmentContributionPlanRecord | null,
  ) {
    if (endDate !== undefined) {
      return endDate;
    }

    if (!fallbackPlan?.endDate) {
      return undefined;
    }

    return this.toDateOnlyString(this.toUtcDateOnly(fallbackPlan.endDate));
  }

  private validatePlanMutationInput(
    input: Partial<CreateInvestmentContributionPlanDto>,
    fallbackPlan?: InvestmentContributionPlanRecord | null,
  ) {
    if (input.amount !== undefined && Number(input.amount) <= 0) {
      throw new BadRequestException('Contribution amount must be greater than 0');
    }

    if (
      input.cadenceInterval !== undefined &&
      (!Number.isInteger(Number(input.cadenceInterval)) || Number(input.cadenceInterval) < 1)
    ) {
      throw new BadRequestException('cadenceInterval must be a positive integer');
    }

    if (input.cadenceUnit !== undefined) {
      this.toCadenceUnit(String(input.cadenceUnit));
    }

    if (input.status !== undefined) {
      const normalizedStatus = this.normalizePlanStatus(input.status);
      if (!this.writableStatuses.has(normalizedStatus)) {
        throw new BadRequestException('status must be either active or paused');
      }
    }

    const effectiveAnchorDate = this.getEffectiveAnchorDate(input.anchorDate, fallbackPlan);
    const effectiveEndDate = this.getEffectiveEndDate(input.endDate, fallbackPlan);
    if (effectiveAnchorDate) {
      this.validatePlanDates(effectiveAnchorDate, effectiveEndDate);
    }
  }

  private async assertNoConflictingActivePlan(investmentId: string, planIdToExclude?: string) {
    const existingActivePlan = await this.repository.findActiveByInvestment(investmentId);
    if (
      existingActivePlan &&
      String(existingActivePlan.id) !== String(planIdToExclude ?? '')
    ) {
      throw new ConflictException('An active recurring plan already exists for this investment');
    }
  }

  async create(createDto: CreateInvestmentContributionPlanDto, userId?: number) {
    if (userId !== undefined) {
      await this.assertOpenInvestment(
        createDto.investmentId, userId, undefined,
        this.normalizePlanStatus(createDto.status) === 'active',
      );
    }

    this.validatePlanMutationInput(createDto);
    if (this.normalizePlanStatus(createDto.status) === 'active') {
      await this.assertNoConflictingActivePlan(String(createDto.investmentId));
    }

    return this.repository.create(createDto);
  }

  async findAllByUser(userId: number) {
    return this.repository.findAllByUser(userId);
  }

  async findAllByInvestmentIds(investmentIds: number[]) {
    return this.repository.findAllByInvestmentIds(investmentIds);
  }

  async findScheduledOccurrencesByInvestmentIds(
    investmentIds: number[],
    startDate: Date,
    cutoffDate: Date,
    suppliedPlans?: Awaited<ReturnType<InvestmentContributionPlansService['findAllByUser']>>,
  ): Promise<ScheduledContributionOccurrence[]> {
    if (investmentIds.length === 0) return [];

    const plans = suppliedPlans
      ? suppliedPlans.filter((plan) => investmentIds.includes(Number(plan.investmentId)))
      : await this.repository.findAllByInvestmentIds(investmentIds);
    return plans
      .filter((plan) => this.normalizePlanStatus(plan.status) === 'active')
      .flatMap((plan) => {
        const cadenceUnit = this.toCadenceUnit(plan.cadenceUnit);
        let dueDates = this.scheduleCalculator.calculateDueDates({
          anchorDate: plan.anchorDate,
          cadenceUnit,
          cadenceInterval: Number(plan.cadenceInterval),
          startDate: plan.nextDueDate ?? startDate,
          cutoffDate,
          endDate: plan.endDate ?? undefined,
        });
        if (plan.nextDueDate) {
          const date = this.toUtcDateOnly(plan.nextDueDate);
          if (
            date >= this.toUtcDateOnly(plan.anchorDate) &&
            date <= this.toUtcDateOnly(cutoffDate) &&
            (!plan.endDate || date <= this.toUtcDateOnly(plan.endDate))
          ) {
            // A shifted monthly due replaces that month's anchor, not an extra installment.
            if (cadenceUnit === 'month' || cadenceUnit === 'quarter' || cadenceUnit === 'year') {
              const dueMonth = this.toDateOnlyString(date).slice(0, 7);
              dueDates = dueDates.filter((dueDate) => this.toDateOnlyString(dueDate).slice(0, 7) !== dueMonth);
            }
            if (!dueDates.some((dueDate) => dueDate.getTime() === date.getTime())) {
              dueDates.unshift(date);
            }
          }
        }
        return dueDates.map((dueDate) => ({
          planId: plan.id,
          investmentId: plan.investmentId,
          dueDate: this.toDateOnlyString(dueDate),
          amount: Number(plan.amount),
        }));
      });
  }

  async findAllActiveByUser(userId: number) {
    return this.repository.findAllActiveByUser(userId);
  }

  async previewRecurringPlan(
    investmentId: string,
    dto: PreviewRecurringContributionPlanDto,
    userId?: number,
  ) {
    if (userId !== undefined) {
      await this.assertOwnedInvestment(investmentId, userId);
    }

    this.validatePlanDates(dto.anchorDate, dto.endDate);

    const today = this.toUtcDateOnly(new Date());
    const allDueDatesThroughToday = this.scheduleCalculator.calculateDueDates({
      anchorDate: dto.anchorDate,
      cadenceUnit: this.toCadenceUnit(dto.cadenceUnit),
      cadenceInterval: dto.cadenceInterval,
      cutoffDate: today,
      endDate: dto.endDate,
    });

    const nextDueDate = this.scheduleCalculator.firstDueDateOnOrAfter({
      anchorDate: dto.anchorDate,
      cadenceUnit: this.toCadenceUnit(dto.cadenceUnit),
      cadenceInterval: dto.cadenceInterval,
      referenceDate: today,
      endDate: dto.endDate,
    });

    if (dto.historicalImportMode === 'TRACK_FROM_TODAY') {
      return {
        investmentId,
        historicalImportMode: dto.historicalImportMode,
        historicalOccurrenceCount: 0,
        expectedHistoricalTotal: 0,
        nextDueDate,
        occurrences: [],
      };
    }

    if (dto.historicalImportMode === 'OPENING_BALANCE') {
      const principalAmount = Number(dto.openingPrincipalAmount || 0);
      const incomeAmount = Number(dto.openingIncomeAmount || 0);

      const occurrences: PreviewOpeningBalanceOccurrence[] = [];
      let sequenceNumber = 1;

      if (principalAmount > 0) {
        occurrences.push({
          sequenceNumber: sequenceNumber++,
          dueDate: this.toDateOnlyString(today),
          amount: principalAmount,
          selected: true,
          suggestedStatus: 'CONFIRMED',
          source: 'OPENING_BALANCE',
          eventType: InvestmentEventType.OPENING_BALANCE,
        });
      }

      if (incomeAmount > 0) {
        occurrences.push({
          sequenceNumber: sequenceNumber++,
          dueDate: this.toDateOnlyString(today),
          amount: incomeAmount,
          selected: true,
          suggestedStatus: 'CONFIRMED',
          source: 'OPENING_BALANCE',
          eventType: InvestmentEventType.OPENING_INCOME_CREDIT,
        });
      }

      return {
        investmentId,
        historicalImportMode: dto.historicalImportMode,
        historicalOccurrenceCount: occurrences.length,
        expectedHistoricalTotal: occurrences.reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0,
        ),
        nextDueDate,
        occurrences,
      };
    }

    // Only OPENING_BALANCE and TRACK_FROM_TODAY are supported modes.
    throw new BadRequestException(
      `Unsupported historicalImportMode: ${dto.historicalImportMode}`,
    );
  }

  async confirmRecurringPlan(
    investmentId: string,
    dto: ConfirmRecurringContributionPlanDto,
    userId: number,
    transaction?: Prisma.TransactionClient,
  ) {
    await this.assertOpenInvestment(investmentId, userId, transaction, true);
    this.validatePlanDates(dto.anchorDate, dto.endDate);

    const today = this.toUtcDateOnly(new Date());
    const nextDueDate = this.scheduleCalculator.firstDueDateOnOrAfter({
      anchorDate: dto.anchorDate,
      cadenceUnit: this.toCadenceUnit(dto.cadenceUnit),
      cadenceInterval: dto.cadenceInterval,
      referenceDate: today,
      endDate: dto.endDate,
    });

    const planPayload = {
      ...dto,
      investmentId,
      nextDueDate,
      status: 'active',
      historicalImportMode: dto.historicalImportMode,
    };

    const selectedHistoricalItems = (dto.reviewedHistoricalItems || []).filter(
      (item) => item.selected,
    );

    // GENERATE_ALL mode removed — clients should supply reviewedHistoricalItems when necessary.

    if (dto.historicalImportMode !== 'OPENING_BALANCE') {
      const anchor = this.toUtcDateOnly(dto.anchorDate);
      const endDate = dto.endDate ? this.toUtcDateOnly(dto.endDate) : null;
      for (const item of selectedHistoricalItems) {
        const dueDate = this.toUtcDateOnly(item.dueDate);
        if (dueDate < anchor) {
          throw new BadRequestException(
            `Historical dueDate ${item.dueDate} is before anchorDate`,
          );
        }
        if (endDate && dueDate > endDate) {
          throw new BadRequestException(
            `Historical dueDate ${item.dueDate} is after endDate`,
          );
        }
      }
    }

    if (
      dto.historicalImportMode === 'OPENING_BALANCE' &&
      selectedHistoricalItems.length === 0
    ) {
      const principalAmount = Number(dto.openingPrincipalAmount || 0);
      const incomeAmount = Number(dto.openingIncomeAmount || 0);
      if (principalAmount <= 0 && incomeAmount <= 0) {
        throw new BadRequestException(
          'OPENING_BALANCE requires opening principal and/or opening income amount',
        );
      }

      const openingDate = this.toDateOnlyString(today);
      if (principalAmount > 0) {
        selectedHistoricalItems.push({
          dueDate: openingDate,
          eventDate: openingDate,
          amount: principalAmount,
          selected: true,
          status: 'CONFIRMED',
          eventType: InvestmentEventType.OPENING_BALANCE,
          notes: 'Opening principal import',
        });
      }
      if (incomeAmount > 0) {
        selectedHistoricalItems.push({
          dueDate: openingDate,
          eventDate: openingDate,
          amount: incomeAmount,
          selected: true,
          status: 'CONFIRMED',
          eventType: InvestmentEventType.OPENING_INCOME_CREDIT,
          notes: 'Opening historical income import',
        });
      }
    }

    let result;
    try {
      result = await this.repository.createPlanWithHistoricalEvents({
        investmentId,
        userId,
        planPayload,
        selectedHistoricalItems,
      }, transaction);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('already exists') || message.includes('Duplicate recurring event')) {
        throw new ConflictException(message);
      }

      if (message.includes('not found') || message.includes('ownership mismatch')) {
        throw new NotFoundException(message);
      }

      throw new InternalServerErrorException('Failed to confirm recurring plan');
    }

    return {
      ...result,
      nextDueDate,
    };
  }

  async findAllByInvestment(investmentId: string, userId?: number) {
    if (userId !== undefined) {
      await this.assertOwnedInvestment(investmentId, userId);
    }

    return this.repository.findAllByInvestment(investmentId);
  }

  async findOne(id: string, userId?: number, transaction?: Prisma.TransactionClient) {
    const plan = await this.repository.findOne(id, transaction);
    if (!plan) return null;

    if (userId !== undefined) {
      await this.assertOwnedInvestment(String(plan.investmentId), userId, transaction);
    }

    return plan;
  }

  async update(id: string, updateDto: UpdateInvestmentContributionPlanDto, userId?: number, transaction?: Prisma.TransactionClient) {
    const plan = await this.findOne(id, userId, transaction);
    if (!plan) return null;
    const targetStatus =
      updateDto.status !== undefined
        ? this.normalizePlanStatus(updateDto.status)
        : this.normalizePlanStatus(plan.status);

    if (userId !== undefined) {
      await this.assertOpenInvestment(plan.investmentId, userId, transaction);
      const investmentId = String(updateDto.investmentId ?? plan.investmentId);
      await this.assertOpenInvestment(investmentId, userId, transaction, targetStatus === 'active');
    }

    this.validatePlanMutationInput(updateDto, plan);

    const targetInvestmentId = String(updateDto.investmentId ?? plan.investmentId);
    if (targetStatus === 'active') {
      await this.assertNoConflictingActivePlan(targetInvestmentId, id);
    }

    return this.repository.update(id, updateDto, transaction);
  }

  async remove(id: string, userId?: number) {
    if (userId !== undefined) {
      const plan = await this.findOne(id, userId);
      if (!plan) return;
      await this.assertOpenInvestment(plan.investmentId, userId);
    }

    return this.repository.delete(id);
  }

  async skipCurrentContribution(
    investmentId: string,
    planId: string,
    userId: number,
    dto: SkipCurrentContributionDto,
  ) {
    await this.assertOpenInvestment(investmentId, userId);

    const plan = await this.repository.findOne(planId);
    if (!plan || String(plan.investmentId) !== String(investmentId)) {
      throw new NotFoundException('Recurring plan not found');
    }

    if (!plan.nextDueDate) {
      throw new BadRequestException('Recurring plan does not have a due contribution to skip');
    }

    const nextDueDate = this.calculateNextDueDate(plan);

    try {
      return await this.repository.skipCurrentContribution({
        investmentId,
        planId,
        userId,
        dueDate: this.toDateOnlyString(this.toUtcDateOnly(plan.nextDueDate)),
        nextDueDate,
        notes: dto.notes,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found')) {
        throw new NotFoundException(message);
      }

      throw new BadRequestException(message);
    }
  }

  async advanceNextDueDate(id: number, transaction?: Prisma.TransactionClient) {
    // Get the current plan
    const plan = await this.repository.findOne(String(id), transaction);
    if (!plan) return null;

    if (this.normalizePlanStatus(plan.status) !== 'active') {
      throw new BadRequestException('Paused recurring plans cannot advance due dates');
    }

    return this.repository.advanceNextDueDate(String(id), transaction);
  }

  async generateDueRecurringInvestmentEvents(cutoffDate: Date) {
    return this.repository.generateDueRecurringInvestmentEvents({ cutoffDate });
  }

  private validatePlanDates(anchorDate: string, endDate?: string) {
    const anchor = new Date(anchorDate);
    if (Number.isNaN(anchor.getTime())) {
      throw new BadRequestException('Invalid anchorDate');
    }

    if (!endDate) return;
    const end = new Date(endDate);
    if (Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid endDate');
    }

    if (end < anchor) {
      throw new BadRequestException('endDate cannot be earlier than anchorDate');
    }
  }

  private toUtcDateOnly(value: string | Date): Date {
    const d = value instanceof Date ? value : new Date(value);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private toDateOnlyString(value: Date): string {
    return value.toISOString().split('T')[0];
  }

  private async assertOwnedInvestment(investmentId: string, userId: number, transaction?: Prisma.TransactionClient) {
    const investment = transaction
      ? await transaction.investment.findFirst({ where: { id: Number(investmentId), userId } })
      : await this.investmentRepository.findOne(Number(investmentId), userId);
    if (!investment) {
      throw new NotFoundException(`Investment ${investmentId} not found`);
    }

    return investment;
  }

  private async assertOpenInvestment(
    investmentId: string | number,
    userId: number,
    transaction?: Prisma.TransactionClient,
    activatingPlan = false,
  ) {
    const investment = await this.assertOwnedInvestment(String(investmentId), userId, transaction);
    if (String(investment.status || '').trim().toLowerCase() === 'closed') {
      throw new BadRequestException('Closed investments cannot be modified.');
    }
    if (activatingPlan && String(investment.status || '').trim().toLowerCase() === 'matured') {
      throw new BadRequestException('Contribution schedules cannot be activated for matured investments.');
    }
    return investment;
  }

  private toCadenceUnit(value: string): RecurringCadenceUnit {
    if (
      value === 'day' ||
      value === 'week' ||
      value === 'month' ||
      value === 'quarter' ||
      value === 'year'
    ) {
      return value;
    }

    throw new BadRequestException(`Unsupported cadenceUnit: ${value}`);
  }

  private calculateNextDueDate(plan: RecurringPlanLike): string | null {
    if (!plan.nextDueDate) return null;

    const nextDueDate = this.scheduleCalculator.firstDueDateOnOrAfter({
      anchorDate: this.toDateOnlyString(this.toUtcDateOnly(plan.anchorDate)),
      cadenceUnit: this.toCadenceUnit(plan.cadenceUnit),
      cadenceInterval: Number(plan.cadenceInterval) || 1,
      endDate: plan.endDate ? this.toDateOnlyString(this.toUtcDateOnly(plan.endDate)) : undefined,
      referenceDate: this.toDateOnlyString(
        this.toUtcDateOnly(new Date(new Date(plan.nextDueDate).getTime() + 24 * 60 * 60 * 1000)),
      ),
    });

    return nextDueDate ? this.toDateOnlyString(nextDueDate) : null;
  }
}