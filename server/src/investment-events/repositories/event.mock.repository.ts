import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { InvestmentEventRecord } from '../investment-event.types';
import { CreateInvestmentEventDto } from '../dto/create-investment-event.dto';
import { UpdateInvestmentEventDto } from '../dto/update-investment-event.dto';
import { IEventDataSourcePort } from './event.datasource.port';
import {
  mockInvestmentEventsStore as mockInvestmentEvents,
  mockInvestmentsStore as mockInvestmentsData,
  mockContributionPlansStore,
  mockFinancialAccountsStore,
  withMockFinancialTransaction,
} from '../../mockdata/financial-state';
import { mockTransactionsStore } from '../../mockdata/transactions';
import { mockGoalsStore } from '../../mockdata/goals';
import { resolveGoalTransactionDelta } from '../../goals/goal-progress';
import { RecurringScheduleCalculator } from '../../investment-contribution-plans/recurring-schedule-calculator.service';
import { syncMockInvestmentDerivedValues as syncInvestmentDerivedValues } from '../../investments/repositories/investment-mock-valuation';

const normalizeDate = (value?: string | null) =>
  value ? new Date(value) : null;
const nextInvestmentEventId = () =>
  mockInvestmentEvents.length
    ? Math.max(...mockInvestmentEvents.map((event) => event.id)) + 1
    : 1;
const normalizeNullableNumber = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : Number(value);

@Injectable()
export class EventMockRepository implements IEventDataSourcePort {
  async create(data: CreateInvestmentEventDto): Promise<InvestmentEventRecord> {
    const timestamp = new Date();
    const newEvent: InvestmentEventRecord = {
      id: nextInvestmentEventId(),
      ...data,
      investmentId: Number(data.investmentId),
      recurringPlanId: normalizeNullableNumber(data.recurringPlanId),
      linkedTransactionId: normalizeNullableNumber(data.linkedTransactionId),
      linkedBenefitId: normalizeNullableNumber(data.linkedBenefitId),
      eventType: data.eventType,
      dueDate: normalizeDate(data.dueDate),
      status: (data.status || 'PENDING') as InvestmentEventRecord['status'],
      eventSource: (data.eventSource ||
        'MANUAL') as InvestmentEventRecord['eventSource'],
      sequenceNumber: normalizeNullableNumber(data.sequenceNumber),
      eventDate: new Date(data.eventDate),
      amount: data.amount ?? null,
      units: data.units ?? null,
      pricePerUnit: data.pricePerUnit ?? null,
      netAmount: data.netAmount ?? null,
      notes: data.notes ?? null,
      meta: data.meta ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockInvestmentEvents.push(newEvent);
    syncInvestmentDerivedValues(newEvent.investmentId);
    return newEvent;
  }

  async findAll(userId: number): Promise<InvestmentEventRecord[]> {
    const ownedInvestmentIds = new Set(
      mockInvestmentsData
        .filter((investment) => investment.userId === userId)
        .map((investment) => investment.id),
    );

    return mockInvestmentEvents.filter((event) =>
      ownedInvestmentIds.has(event.investmentId),
    );
  }

  async findAllByInvestment(
    investmentId: string,
  ): Promise<InvestmentEventRecord[]> {
    return mockInvestmentEvents.filter(
      (event) => event.investmentId === Number(investmentId),
    );
  }

  async findOne(id: string): Promise<InvestmentEventRecord | null> {
    return mockInvestmentEvents.find((event) => event.id === Number(id));
  }

  async update(
    id: string,
    data: UpdateInvestmentEventDto,
  ): Promise<InvestmentEventRecord | null> {
    return withMockFinancialTransaction(() => {
      const index = mockInvestmentEvents.findIndex(
        (event) => event.id === Number(id),
      );
      if (index === -1) return null;
      const existing = mockInvestmentEvents[index];
      this.assertEditableInvestment(existing);
      if (existing.linkedBenefitId != null) {
        throw new BadRequestException(
          'Benefit activity cannot be changed independently.',
        );
      }

      mockInvestmentEvents[index] = {
        ...mockInvestmentEvents[index],
        ...data,
        investmentId:
          data.investmentId !== undefined
            ? Number(data.investmentId)
            : mockInvestmentEvents[index].investmentId,
        recurringPlanId:
          data.recurringPlanId !== undefined
            ? normalizeNullableNumber(data.recurringPlanId)
            : mockInvestmentEvents[index].recurringPlanId,
        linkedTransactionId:
          data.linkedTransactionId !== undefined
            ? normalizeNullableNumber(data.linkedTransactionId)
            : mockInvestmentEvents[index].linkedTransactionId,
        linkedBenefitId:
          data.linkedBenefitId !== undefined
            ? normalizeNullableNumber(data.linkedBenefitId)
            : mockInvestmentEvents[index].linkedBenefitId,
        eventType:
          data.eventType !== undefined
            ? data.eventType
            : mockInvestmentEvents[index].eventType,
        dueDate:
          data.dueDate !== undefined
            ? normalizeDate(data.dueDate)
            : mockInvestmentEvents[index].dueDate,
        status:
          data.status !== undefined
            ? (data.status as InvestmentEventRecord['status'])
            : mockInvestmentEvents[index].status,
        eventSource:
          data.eventSource !== undefined
            ? (data.eventSource as InvestmentEventRecord['eventSource'])
            : mockInvestmentEvents[index].eventSource,
        sequenceNumber:
          data.sequenceNumber !== undefined
            ? normalizeNullableNumber(data.sequenceNumber)
            : mockInvestmentEvents[index].sequenceNumber,
        eventDate:
          data.eventDate !== undefined
            ? new Date(data.eventDate)
            : mockInvestmentEvents[index].eventDate,
        amount:
          data.amount !== undefined
            ? data.amount
            : mockInvestmentEvents[index].amount,
        units:
          data.units !== undefined
            ? data.units
            : mockInvestmentEvents[index].units,
        pricePerUnit:
          data.pricePerUnit !== undefined
            ? data.pricePerUnit
            : mockInvestmentEvents[index].pricePerUnit,
        netAmount:
          data.netAmount !== undefined
            ? data.netAmount
            : mockInvestmentEvents[index].netAmount,
        notes:
          data.notes !== undefined
            ? data.notes
            : mockInvestmentEvents[index].notes,
        meta:
          data.meta !== undefined
            ? data.meta
            : mockInvestmentEvents[index].meta,
        updatedAt: new Date(),
      };

      const updated = mockInvestmentEvents[index];
      if (existing.linkedTransactionId != null) {
        const transaction = mockTransactionsStore.find(
          (item) => item.id === existing.linkedTransactionId,
        );
        if (!transaction)
          throw new NotFoundException('Linked transaction not found.');
        const previousAmount = transaction.amount;
        if (data.amount !== undefined)
          transaction.amount = Number(updated.amount);
        if (data.eventDate !== undefined)
          transaction.date = new Date(data.eventDate);
        if (data.notes !== undefined) transaction.notes = data.notes;
        transaction.updatedAt = new Date();
        this.adjustGoalProgress(
          transaction,
          previousAmount,
          transaction.amount,
        );
        if (
          transaction.amount > previousAmount &&
          transaction.sourceAccountId != null
        ) {
          this.assertAccountBalance(transaction.sourceAccountId);
        }
        if (
          transaction.amount < previousAmount &&
          transaction.destinationAccountId != null
        ) {
          this.assertAccountBalance(transaction.destinationAccountId);
        }
      }
      for (const investmentId of new Set([
        existing.investmentId,
        updated.investmentId,
      ])) {
        syncInvestmentDerivedValues(investmentId);
      }
      return updated;
    });
  }

  async delete(id: string): Promise<void> {
    withMockFinancialTransaction(() => {
      const existing = mockInvestmentEvents.find(
        (event) => event.id === Number(id),
      );
      if (!existing) return;
      this.assertEditableInvestment(existing);
      if (existing.linkedBenefitId != null) {
        throw new BadRequestException(
          'Benefit activity cannot be deleted independently.',
        );
      }
      if (existing.recurringPlanId != null) {
        const plan = mockContributionPlansStore.find(
          (item) => item.id === existing.recurringPlanId,
        );
        if (
          !plan ||
          plan.investmentId !== existing.investmentId ||
          !existing.dueDate ||
          existing.status !== 'CONFIRMED' ||
          (existing.eventType !== 'CONTRIBUTION' &&
            existing.eventType !== 'PREMIUM')
        ) {
          throw new BadRequestException(
            'Only a confirmed scheduled payment with a valid plan and due date can be reopened.',
          );
        }
        const dueDate = new Date(existing.dueDate);
        const scheduledDate =
          new RecurringScheduleCalculator().firstUnsettledDueDate(
            {
              ...plan,
              referenceDate: dueDate,
            },
            [],
          );
        if (!scheduledDate || scheduledDate.getTime() !== dueDate.getTime()) {
          throw new BadRequestException(
            'This historical due date no longer matches the plan schedule. Correct the activity instead of deleting it.',
          );
        }
        if (!plan.nextDueDate || dueDate < new Date(plan.nextDueDate)) {
          plan.nextDueDate = dueDate;
        }
      }
      if (existing.linkedTransactionId != null) {
        const index = mockTransactionsStore.findIndex(
          (item) => item.id === existing.linkedTransactionId,
        );
        if (index < 0)
          throw new NotFoundException('Linked transaction not found.');
        const [transaction] = mockTransactionsStore.splice(index, 1);
        this.adjustGoalProgress(transaction, transaction.amount, 0);
        if (transaction.destinationAccountId != null) {
          this.assertAccountBalance(transaction.destinationAccountId);
        }
      }
      mockInvestmentEvents.splice(mockInvestmentEvents.indexOf(existing), 1);
      syncInvestmentDerivedValues(existing.investmentId);
    });
  }

  private assertEditableInvestment(event: InvestmentEventRecord) {
    const investment = mockInvestmentsData.find(
      (item) => item.id === event.investmentId,
    );
    if (!investment) throw new NotFoundException('Investment not found.');
    if (investment.status.toLowerCase() === 'closed') {
      throw new BadRequestException('Closed investments cannot be modified.');
    }
  }

  private adjustGoalProgress(
    transaction: { goalId: number | null; type: string },
    previousAmount: number,
    nextAmount: number,
  ) {
    if (transaction.goalId == null) return;
    const goal = mockGoalsStore.find((item) => item.id === transaction.goalId);
    if (!goal) return;
    goal.currentAmount +=
      resolveGoalTransactionDelta(
        { type: transaction.type, amount: nextAmount },
        goal.trackingMode,
      ) -
      resolveGoalTransactionDelta(
        { type: transaction.type, amount: previousAmount },
        goal.trackingMode,
      );
    goal.updatedAt = new Date();
  }

  private assertAccountBalance(accountId: number) {
    const account = mockFinancialAccountsStore.find(
      (item) => item.id === accountId,
    );
    const balance = mockTransactionsStore.reduce(
      (sum, transaction) =>
        sum +
        (transaction.destinationAccountId === accountId &&
        ['INCOME', 'TRANSFER', 'INVESTMENT'].includes(transaction.type)
          ? transaction.amount
          : 0) -
        (transaction.sourceAccountId === accountId &&
        ['EXPENSE', 'TRANSFER', 'INVESTMENT'].includes(transaction.type)
          ? transaction.amount
          : 0),
      account?.openingBalance ?? 0,
    );
    if (!account || balance < -0.005) {
      throw new BadRequestException(
        'This correction would leave the linked account with insufficient funds.',
      );
    }
  }
}
