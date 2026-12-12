import { BadRequestException, Injectable } from '@nestjs/common';
import { InvestmentEventType } from '@prisma/client';
import {
  mockContributionPlansStore as mockInvestmentContributionPlans,
  mockInvestmentEventsStore as mockInvestmentEvents,
  mockInvestmentsStore as mockInvestmentsData,
  withMockFinancialTransaction,
} from '../../mockdata/financial-state';
import { syncMockInvestmentDerivedValues as syncInvestmentDerivedValues } from '../../investments/repositories/investment-mock-valuation';
import type { InvestmentContributionPlanRecord } from '../investment-contribution-plan.types';
import type { InvestmentEventRecord } from '../../investment-events/investment-event.types';
import {
  ContributionPlanUpdateInput,
  ContributionPlanWriteInput,
  CreatePlanWithHistoricalEventsInput,
  CreatePlanWithHistoricalEventsResult,
  RecurringPlanLike,
  SkipCurrentContributionInput,
  SkipCurrentContributionResult,
} from '../investment-contribution-plan.types';
import type { IContributionPlanDataSourcePort } from './contribution-plan.datasource.port';
import { RecurringScheduleCalculator } from '../recurring-schedule-calculator.service';

const normalizeDate = (value?: string | Date | null) =>
  value ? new Date(value) : null;
const normalizeNullableNumber = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : Number(value);
const nextPlanId = () =>
  mockInvestmentContributionPlans.length
    ? Math.max(...mockInvestmentContributionPlans.map((plan) => plan.id)) + 1
    : 1;

@Injectable()
export class ContributionPlanMockRepository implements IContributionPlanDataSourcePort {
  private readonly scheduleCalculator = new RecurringScheduleCalculator();

  async advanceNextDueDate(
    id: string,
  ): Promise<InvestmentContributionPlanRecord | null> {
    const plan = mockInvestmentContributionPlans.find(
      (item) => item.id === Number(id),
    );
    if (!plan) return null;
    if (plan.status.toLowerCase() !== 'active') {
      throw new BadRequestException(
        'Paused recurring plans cannot advance due dates',
      );
    }
    if (plan.nextDueDate) {
      plan.nextDueDate = this.nextUnsettledDueDate(
        plan,
        new Date(plan.nextDueDate),
      );
      plan.updatedAt = new Date();
    }
    return plan;
  }

  private nextUnsettledDueDate(
    plan: InvestmentContributionPlanRecord,
    after: Date,
  ) {
    const settled = mockInvestmentEvents.filter(
      (event) =>
        event.recurringPlanId === plan.id &&
        event.dueDate &&
        (event.status === 'CONFIRMED' || event.status === 'SKIPPED') &&
        (event.eventType === 'CONTRIBUTION' || event.eventType === 'PREMIUM'),
    );
    return this.scheduleCalculator.firstUnsettledDueDate(
      {
        ...plan,
        referenceDate: new Date(after.getTime() + 24 * 60 * 60 * 1000),
      },
      settled.map((event) => new Date(event.dueDate)),
    );
  }

  async create(
    data: ContributionPlanWriteInput,
  ): Promise<InvestmentContributionPlanRecord> {
    const timestamp = new Date();
    const newPlan: InvestmentContributionPlanRecord = {
      id: nextPlanId(),
      ...data,
      investmentId: Number(data.investmentId),
      amount: Number(data.amount),
      reminderDaysBefore: normalizeNullableNumber(data.reminderDaysBefore),
      anchorDate: new Date(data.anchorDate),
      lastGeneratedDueDate: normalizeDate(data.lastGeneratedDueDate),
      nextDueDate: normalizeDate(data.nextDueDate),
      endDate: normalizeDate(data.endDate),
      historicalImportMode: data.historicalImportMode ?? 'TRACK_FROM_TODAY',
      notes: data.notes ?? null,
      autoCreateEvent: Boolean(data.autoCreateEvent),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockInvestmentContributionPlans.push(newPlan);
    return newPlan;
  }

  async findAllByInvestment(
    investmentId: string,
  ): Promise<InvestmentContributionPlanRecord[]> {
    return mockInvestmentContributionPlans.filter(
      (plan) => plan.investmentId === Number(investmentId),
    );
  }

  async findAllByInvestmentIds(
    investmentIds: number[],
  ): Promise<InvestmentContributionPlanRecord[]> {
    const ids = new Set(investmentIds);
    return mockInvestmentContributionPlans.filter((plan) =>
      ids.has(plan.investmentId),
    );
  }

  async findAllByUser(
    userId: number,
  ): Promise<InvestmentContributionPlanRecord[]> {
    const ownedInvestmentIds = new Set(
      mockInvestmentsData
        .filter((investment) => investment.userId === userId)
        .map((investment) => investment.id),
    );

    return mockInvestmentContributionPlans
      .filter((plan) => ownedInvestmentIds.has(plan.investmentId))
      .sort((left, right) => {
        if (left.investmentId !== right.investmentId) {
          return left.investmentId - right.investmentId;
        }

        return (
          right.updatedAt.getTime() - left.updatedAt.getTime() ||
          right.id - left.id
        );
      });
  }

  async findAllActiveByUser(
    userId: number,
  ): Promise<InvestmentContributionPlanRecord[]> {
    const ownedActiveInvestmentIds = new Set(
      mockInvestmentsData
        .filter(
          (investment) =>
            investment.userId === userId &&
            String(investment.status).toLowerCase() === 'active',
        )
        .map((investment) => investment.id),
    );

    return mockInvestmentContributionPlans.filter(
      (plan) =>
        ownedActiveInvestmentIds.has(plan.investmentId) &&
        String(plan.status).toLowerCase() === 'active',
    );
  }

  async findOne(id: string): Promise<InvestmentContributionPlanRecord | null> {
    return (
      mockInvestmentContributionPlans.find((plan) => plan.id === Number(id)) ??
      null
    );
  }

  async update(
    id: string,
    data: ContributionPlanUpdateInput,
  ): Promise<InvestmentContributionPlanRecord | null> {
    const index = mockInvestmentContributionPlans.findIndex(
      (plan) => plan.id === Number(id),
    );
    if (index === -1) return null;

    mockInvestmentContributionPlans[index] = {
      ...mockInvestmentContributionPlans[index],
      ...data,
      investmentId:
        data.investmentId !== undefined
          ? Number(data.investmentId)
          : mockInvestmentContributionPlans[index].investmentId,
      amount:
        data.amount !== undefined
          ? Number(data.amount)
          : mockInvestmentContributionPlans[index].amount,
      reminderDaysBefore:
        data.reminderDaysBefore !== undefined
          ? normalizeNullableNumber(data.reminderDaysBefore)
          : mockInvestmentContributionPlans[index].reminderDaysBefore,
      anchorDate:
        data.anchorDate !== undefined
          ? new Date(data.anchorDate)
          : mockInvestmentContributionPlans[index].anchorDate,
      lastGeneratedDueDate:
        data.lastGeneratedDueDate !== undefined
          ? normalizeDate(data.lastGeneratedDueDate)
          : mockInvestmentContributionPlans[index].lastGeneratedDueDate,
      nextDueDate:
        data.nextDueDate !== undefined
          ? normalizeDate(data.nextDueDate)
          : mockInvestmentContributionPlans[index].nextDueDate,
      endDate:
        data.endDate !== undefined
          ? normalizeDate(data.endDate)
          : mockInvestmentContributionPlans[index].endDate,
      autoCreateEvent:
        data.autoCreateEvent !== undefined
          ? Boolean(data.autoCreateEvent)
          : mockInvestmentContributionPlans[index].autoCreateEvent,
      updatedAt: new Date(),
    };

    return mockInvestmentContributionPlans[index];
  }

  async delete(id: string): Promise<void> {
    const index = mockInvestmentContributionPlans.findIndex(
      (plan) => plan.id === Number(id),
    );
    if (index < 0) return;
    mockInvestmentContributionPlans.splice(index, 1);
    for (const event of mockInvestmentEvents) {
      if (event.recurringPlanId === Number(id)) event.recurringPlanId = null;
    }
  }

  async findActiveByInvestment(
    investmentId: string,
  ): Promise<InvestmentContributionPlanRecord | null> {
    return (
      mockInvestmentContributionPlans.find(
        (plan) =>
          plan.investmentId === Number(investmentId) &&
          String(plan.status).toLowerCase() === 'active',
      ) || null
    );
  }

  async createPlanWithHistoricalEvents(
    data: CreatePlanWithHistoricalEventsInput,
  ): Promise<CreatePlanWithHistoricalEventsResult> {
    return withMockFinancialTransaction(() => {
      const { investmentId, userId, planPayload, selectedHistoricalItems } =
        data;
      const investmentIdNum = Number(investmentId);

      const investment = mockInvestmentsData.find(
        (inv) => inv.id === investmentIdNum && inv.userId === userId,
      );
      if (!investment) {
        throw new Error('Investment not found');
      }

      if (String(planPayload.status || '').toLowerCase() === 'active') {
        const existingActive = mockInvestmentContributionPlans.find(
          (plan) =>
            plan.investmentId === investmentIdNum &&
            String(plan.status).toLowerCase() === 'active',
        );
        if (existingActive) {
          throw new Error(
            'An active recurring plan already exists for this investment',
          );
        }
      }

      const timestamp = new Date();
      const newPlan: InvestmentContributionPlanRecord = {
        id: nextPlanId(),
        investmentId: investmentIdNum,
        status: planPayload.status || 'active',
        amount: Number(planPayload.amount),
        cadenceUnit: String(planPayload.cadenceUnit),
        cadenceInterval: Number(planPayload.cadenceInterval),
        historicalImportMode:
          planPayload.historicalImportMode || 'TRACK_FROM_TODAY',
        anchorDate: new Date(planPayload.anchorDate),
        lastGeneratedDueDate: normalizeDate(planPayload.lastGeneratedDueDate),
        nextDueDate: normalizeDate(planPayload.nextDueDate),
        endDate: normalizeDate(planPayload.endDate),
        reminderDaysBefore: normalizeNullableNumber(
          planPayload.reminderDaysBefore,
        ),
        autoCreateEvent: Boolean(planPayload.autoCreateEvent),
        notes: planPayload.notes || null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      mockInvestmentContributionPlans.push(newPlan);

      const historicalEvents: InvestmentEventRecord[] = [];
      let sequenceCounter = 1;
      for (const item of selectedHistoricalItems || []) {
        if (!item?.selected) continue;
        const dueDate = normalizeDate(item.dueDate);
        if (!dueDate) continue;

        const eventType = item.eventType || InvestmentEventType.CONTRIBUTION;
        const duplicate = mockInvestmentEvents.find(
          (event) =>
            event.recurringPlanId === newPlan.id &&
            event.eventType === eventType &&
            event.dueDate &&
            new Date(event.dueDate).toISOString() === dueDate.toISOString(),
        );

        if (duplicate) {
          throw new Error(
            `Duplicate recurring event for dueDate ${dueDate.toISOString()}`,
          );
        }

        const newEvent: InvestmentEventRecord = {
          id: mockInvestmentEvents.length
            ? Math.max(...mockInvestmentEvents.map((event) => event.id)) + 1
            : 1,
          investmentId: investmentIdNum,
          recurringPlanId: newPlan.id,
          linkedTransactionId: null,
          linkedBenefitId: null,
          eventType,
          dueDate,
          status: (item.status || 'PENDING') as InvestmentEventRecord['status'],
          eventSource: eventType.startsWith('OPENING_')
            ? 'MANUAL'
            : 'HISTORICAL_IMPORT',
          sequenceNumber: Number(item.sequenceNumber || sequenceCounter),
          eventDate: normalizeDate(item.eventDate) || dueDate,
          amount: Number(item.amount ?? newPlan.amount),
          units: item.units !== undefined ? Number(item.units) : null,
          pricePerUnit:
            item.pricePerUnit !== undefined ? Number(item.pricePerUnit) : null,
          netAmount:
            item.netAmount !== undefined ? Number(item.netAmount) : null,
          notes: item.notes || null,
          meta: item.meta || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockInvestmentEvents.push(newEvent);
        historicalEvents.push(newEvent);
        sequenceCounter += 1;
      }

      syncInvestmentDerivedValues(investmentIdNum);

      return {
        plan: newPlan,
        historicalEvents,
      };
    });
  }

  async skipCurrentContribution(
    data: SkipCurrentContributionInput,
  ): Promise<SkipCurrentContributionResult> {
    return withMockFinancialTransaction(() => {
      const investmentIdNum = Number(data.investmentId);
      const planIdNum = Number(data.planId);
      const dueDate = normalizeDate(data.dueDate);

      const plan = mockInvestmentContributionPlans.find(
        (item) =>
          item.id === planIdNum && item.investmentId === investmentIdNum,
      );
      if (!plan) {
        throw new Error('Recurring plan not found');
      }

      const investment = mockInvestmentsData.find(
        (item) => item.id === investmentIdNum && item.userId === data.userId,
      );
      if (!investment) {
        throw new Error('Investment not found');
      }

      if (!dueDate) {
        throw new Error('Current due contribution date is invalid');
      }
      if (
        !plan.nextDueDate ||
        new Date(plan.nextDueDate).getTime() !== dueDate.getTime()
      ) {
        throw new BadRequestException(
          'The due contribution changed. Refresh before skipping it.',
        );
      }

      const existingEventIndex = mockInvestmentEvents.findIndex(
        (event) =>
          event.recurringPlanId === planIdNum &&
          event.eventType === InvestmentEventType.CONTRIBUTION &&
          event.dueDate &&
          new Date(event.dueDate).toISOString() === dueDate.toISOString(),
      );

      if (existingEventIndex >= 0) {
        if (mockInvestmentEvents[existingEventIndex].status === 'CONFIRMED') {
          throw new Error('This due contribution is already recorded as paid');
        }
        if (mockInvestmentEvents[existingEventIndex].status === 'SKIPPED') {
          throw new Error('This due contribution was already skipped');
        }

        mockInvestmentEvents[existingEventIndex] = {
          ...mockInvestmentEvents[existingEventIndex],
          status: 'SKIPPED',
          notes: data.notes?.trim() || 'Skipped scheduled contribution',
          updatedAt: new Date(),
        };
      } else {
        mockInvestmentEvents.push({
          id: mockInvestmentEvents.length
            ? Math.max(...mockInvestmentEvents.map((event) => event.id)) + 1
            : 1,
          investmentId: investmentIdNum,
          recurringPlanId: planIdNum,
          linkedTransactionId: null,
          linkedBenefitId: null,
          eventType: InvestmentEventType.CONTRIBUTION,
          dueDate,
          status: 'SKIPPED',
          eventSource: 'RECURRING_PLAN',
          sequenceNumber: null,
          eventDate: dueDate,
          amount: Number(plan.amount),
          units: null,
          pricePerUnit: null,
          netAmount: null,
          notes: data.notes?.trim() || 'Skipped scheduled contribution',
          meta: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      plan.nextDueDate = this.nextUnsettledDueDate(plan, dueDate);
      plan.updatedAt = new Date();

      return {
        plan,
        skippedEvent:
          existingEventIndex >= 0
            ? mockInvestmentEvents[existingEventIndex]
            : mockInvestmentEvents[mockInvestmentEvents.length - 1],
      };
    });
  }

  async generateDueRecurringInvestmentEvents(data: {
    cutoffDate: Date;
    limit?: number;
  }): Promise<{ processedPlans: number; generatedEvents: number }> {
    const cutoffDate = new Date(data.cutoffDate);
    const limit = data.limit ?? 200;
    const activePlans = mockInvestmentContributionPlans
      .filter(
        (plan) =>
          String(plan.status).toLowerCase() === 'active' &&
          plan.nextDueDate &&
          plan.nextDueDate <= cutoffDate,
      )
      .sort(
        (left, right) =>
          (left.nextDueDate?.getTime() || 0) -
          (right.nextDueDate?.getTime() || 0),
      )
      .slice(0, limit);

    let generatedEvents = 0;

    for (const plan of activePlans) {
      let nextDueDate = plan.nextDueDate
        ? new Date(plan.nextDueDate)
        : new Date(plan.anchorDate);
      let lastGeneratedDueDate: Date | null = null;

      while (nextDueDate && nextDueDate <= cutoffDate) {
        if (plan.endDate && nextDueDate > plan.endDate) break;

        const generatedDueDate = new Date(nextDueDate);

        const duplicate = mockInvestmentEvents.find(
          (event) =>
            event.recurringPlanId === plan.id &&
            event.eventType === InvestmentEventType.CONTRIBUTION &&
            event.dueDate &&
            new Date(event.dueDate).toISOString() === nextDueDate.toISOString(),
        );

        if (!duplicate) {
          mockInvestmentEvents.push({
            id: mockInvestmentEvents.length
              ? Math.max(...mockInvestmentEvents.map((event) => event.id)) + 1
              : 1,
            investmentId: plan.investmentId,
            recurringPlanId: plan.id,
            linkedTransactionId: null,
            linkedBenefitId: null,
            eventType: InvestmentEventType.CONTRIBUTION,
            dueDate: new Date(nextDueDate),
            status: 'EXPECTED',
            eventSource: 'SYSTEM_GENERATED',
            sequenceNumber: null,
            eventDate: new Date(nextDueDate),
            amount: Number(plan.amount),
            units: null,
            pricePerUnit: null,
            netAmount: null,
            notes: null,
            meta: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          generatedEvents += 1;
        }

        lastGeneratedDueDate = generatedDueDate;
        nextDueDate = this.advanceByCadence(
          nextDueDate,
          plan.cadenceUnit,
          plan.cadenceInterval,
          plan.anchorDate,
        );
      }

      if (plan.endDate && nextDueDate && nextDueDate > plan.endDate)
        nextDueDate = null;

      plan.lastGeneratedDueDate = lastGeneratedDueDate;
      plan.updatedAt = new Date();
    }

    return {
      processedPlans: activePlans.length,
      generatedEvents,
    };
  }

  private advanceByCadence(
    current: Date,
    cadenceUnit: string,
    cadenceInterval: number,
    anchorDate: Date,
  ): Date {
    const interval = Number(cadenceInterval) > 0 ? Number(cadenceInterval) : 1;
    const anchorDay = anchorDate.getUTCDate();

    if (cadenceUnit === 'day') {
      return new Date(current.getTime() + interval * 24 * 60 * 60 * 1000);
    }

    if (cadenceUnit === 'week') {
      return new Date(current.getTime() + interval * 7 * 24 * 60 * 60 * 1000);
    }

    const monthStep =
      cadenceUnit === 'month'
        ? interval
        : cadenceUnit === 'quarter'
          ? interval * 3
          : cadenceUnit === 'year'
            ? interval * 12
            : interval;

    const year = current.getUTCFullYear();
    const month = current.getUTCMonth() + monthStep;

    const targetYear = year + Math.floor(month / 12);
    const targetMonth = ((month % 12) + 12) % 12;
    const maxDay = new Date(
      Date.UTC(targetYear, targetMonth + 1, 0),
    ).getUTCDate();
    const safeDay = Math.min(anchorDay, maxDay);

    return new Date(Date.UTC(targetYear, targetMonth, safeDay));
  }
}
