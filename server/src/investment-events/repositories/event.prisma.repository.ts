import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InvestmentEventSource, InvestmentEventStatus, InvestmentEventType, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { InvestmentEventRecord } from '../investment-event.types';
import { CreateInvestmentEventDto } from '../dto/create-investment-event.dto';
import { UpdateInvestmentEventDto } from '../dto/update-investment-event.dto';
import { IEventDataSourcePort } from './event.datasource.port';
import { parseOptionalDateInput, parseRequiredDateInput } from '../../common/utils/date-input';
import { syncInvestmentDerivedValues } from '../../investments/repositories/investment-valuation';
import { resolveGoalTransactionDelta } from '../../goals/goal-progress';
import { RecurringScheduleCalculator } from '../../investment-contribution-plans/recurring-schedule-calculator.service';

const normalizeNullableNumber = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : Number(value);
const normalizeDecimal = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : new Prisma.Decimal(value);
const normalizeNullableFloat = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : Number(value);

type PrismaInvestmentEventRow = {
  id: number;
  investmentId: number;
  recurringPlanId: number | null;
  linkedTransactionId: number | null;
  linkedBenefitId?: number | null;
  eventType: InvestmentEventType;
  dueDate: Date | null;
  status: InvestmentEventRecord['status'];
  eventSource: InvestmentEventRecord['eventSource'];
  sequenceNumber: number | null;
  eventDate: Date;
  amount: Prisma.Decimal | null;
  units: number | null;
  pricePerUnit: Prisma.Decimal | null;
  netAmount: Prisma.Decimal | null;
  notes: string | null;
  meta: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
};

const normalizeMeta = (value: Prisma.JsonValue | Record<string, unknown> | null | undefined) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
};

const toPrismaMeta = (
  value: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
};

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (value instanceof Prisma.Decimal) return value.toNumber();
  const casted = Number(value);
  return Number.isFinite(casted) ? casted : null;
};

export const mapEventOutput = (event: PrismaInvestmentEventRow): InvestmentEventRecord => ({
  ...event,
  linkedBenefitId: event.linkedBenefitId ?? null,
  amount: toNumber(event.amount),
  units: toNumber(event.units),
  pricePerUnit: toNumber(event.pricePerUnit),
  netAmount: toNumber(event.netAmount),
  meta: normalizeMeta(event.meta),
});

@Injectable()
export class EventPrismaRepository implements IEventDataSourcePort {
  constructor(private prisma: PrismaService) {}

  async create(data: CreateInvestmentEventDto, transaction?: Prisma.TransactionClient): Promise<InvestmentEventRecord> {
    const create = async (tx: Prisma.TransactionClient) => {
      const createData: Prisma.InvestmentEventUncheckedCreateInput = {
        ...data,
        investmentId: Number(data.investmentId),
        recurringPlanId: normalizeNullableNumber(data.recurringPlanId),
        linkedTransactionId: normalizeNullableNumber(data.linkedTransactionId),
        linkedBenefitId: normalizeNullableNumber(data.linkedBenefitId),
        eventType: data.eventType,
        dueDate: parseOptionalDateInput(data.dueDate, 'dueDate'),
        status: data.status as InvestmentEventStatus | undefined,
        eventSource: data.eventSource as InvestmentEventSource | undefined,
        sequenceNumber: normalizeNullableNumber(data.sequenceNumber),
        eventDate: parseRequiredDateInput(data.eventDate, 'eventDate'),
        amount: normalizeDecimal(data.amount),
        units: normalizeNullableFloat(data.units),
        pricePerUnit: normalizeDecimal(data.pricePerUnit),
        netAmount: normalizeDecimal(data.netAmount),
        meta: toPrismaMeta(data.meta),
      };

      const scheduled = createData.recurringPlanId && createData.dueDate && createData.status === 'CONFIRMED'
        && (createData.eventType === 'CONTRIBUTION' || createData.eventType === 'PREMIUM')
        ? await tx.investmentEvent.findFirst({
          where: { investmentId: createData.investmentId, recurringPlanId: createData.recurringPlanId, dueDate: createData.dueDate, eventType: { in: ['CONTRIBUTION', 'PREMIUM'] } },
        }) : null;
      if (scheduled?.status === 'CONFIRMED') throw new ConflictException('This scheduled payment has already been recorded.');
      const created = scheduled
        ? await tx.investmentEvent.update({ where: { id: scheduled.id }, data: createData })
        : await tx.investmentEvent.create({ data: createData });

      await syncInvestmentDerivedValues(tx, created.investmentId);
      return mapEventOutput(created);
    };
    return transaction ? create(transaction) : this.prisma.$transaction(create, { isolationLevel: 'Serializable' });
  }

  async findAll(userId: number): Promise<InvestmentEventRecord[]> {
    const events = await this.prisma.investmentEvent.findMany({
      where: {
        investment: {
          userId,
        },
      },
      orderBy: [{ eventDate: 'desc' }, { id: 'desc' }],
    });

    return events.map(mapEventOutput);
  }

  async findAllByInvestment(investmentId: string): Promise<InvestmentEventRecord[]> {
    const events = await this.prisma.investmentEvent.findMany({
      where: { investmentId: Number(investmentId) },
      orderBy: { eventDate: 'desc' },
    });

    return events.map(mapEventOutput);
  }

  async findOne(id: string): Promise<InvestmentEventRecord | null> {
    const event = await this.prisma.investmentEvent.findUnique({
      where: { id: Number(id) },
    });

    return event ? mapEventOutput(event) : null;
  }

  async update(id: string, data: UpdateInvestmentEventDto): Promise<InvestmentEventRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.investmentEvent.findUnique({
        where: { id: Number(id) },
      });

      const updateData: Prisma.InvestmentEventUncheckedUpdateInput = {
        ...data,
        investmentId: data.investmentId !== undefined ? Number(data.investmentId) : undefined,
        recurringPlanId: data.recurringPlanId !== undefined ? normalizeNullableNumber(data.recurringPlanId) : undefined,
        linkedTransactionId: data.linkedTransactionId !== undefined ? normalizeNullableNumber(data.linkedTransactionId) : undefined,
        linkedBenefitId: data.linkedBenefitId !== undefined ? normalizeNullableNumber(data.linkedBenefitId) : undefined,
        eventType: data.eventType !== undefined ? data.eventType : undefined,
        dueDate: data.dueDate !== undefined ? parseOptionalDateInput(data.dueDate, 'dueDate') : undefined,
        status: data.status as InvestmentEventStatus | undefined,
        eventSource: data.eventSource as InvestmentEventSource | undefined,
        sequenceNumber: data.sequenceNumber !== undefined ? normalizeNullableNumber(data.sequenceNumber) : undefined,
        eventDate: data.eventDate !== undefined ? parseRequiredDateInput(data.eventDate, 'eventDate') : undefined,
        amount: data.amount !== undefined ? normalizeDecimal(data.amount) : undefined,
        units: data.units !== undefined ? normalizeNullableFloat(data.units) : undefined,
        pricePerUnit: data.pricePerUnit !== undefined ? normalizeDecimal(data.pricePerUnit) : undefined,
        netAmount: data.netAmount !== undefined ? normalizeDecimal(data.netAmount) : undefined,
        meta: data.meta !== undefined ? toPrismaMeta(data.meta) : undefined,
      };

      const updated = await tx.investmentEvent.update({
        where: { id: Number(id) },
        data: updateData,
      });

      if (existing?.linkedTransactionId != null) {
        const linkedTransaction = await tx.transaction.update({
          where: { id: existing.linkedTransactionId },
          data: {
            amount: data.amount !== undefined ? Number(updated.amount) : undefined,
            date: data.eventDate !== undefined ? parseRequiredDateInput(data.eventDate, 'eventDate') : undefined,
            notes: data.notes,
          },
        });
        await this.adjustGoalProgress(tx, linkedTransaction, Number(existing.amount), Number(updated.amount));
        if (Number(updated.amount) > Number(existing.amount) && linkedTransaction.sourceAccountId != null) {
          await this.assertAccountBalance(tx, linkedTransaction.sourceAccountId);
        }
        if (Number(updated.amount) < Number(existing.amount) && linkedTransaction.destinationAccountId != null) {
          await this.assertAccountBalance(tx, linkedTransaction.destinationAccountId);
        }
      }

      const investmentIds = new Set<number>();
      if (existing?.investmentId) investmentIds.add(existing.investmentId);
      if (updated.investmentId) investmentIds.add(updated.investmentId);

      for (const investmentId of investmentIds) {
        await syncInvestmentDerivedValues(tx, investmentId);
      }

      const linkedBenefitId =
        data.linkedBenefitId !== undefined
          ? normalizeNullableNumber(data.linkedBenefitId)
          : (existing as { linkedBenefitId?: number | null } | null)?.linkedBenefitId ?? null;

      return mapEventOutput({ ...updated, linkedBenefitId });
    }, { isolationLevel: 'Serializable' });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.investmentEvent.findUnique({
        where: { id: Number(id) },
        include: { recurringPlan: true, investment: { select: { status: true } } },
      });

      if (existing?.linkedBenefitId != null || existing?.investment.status.toLowerCase() === 'closed') {
        throw new BadRequestException('Benefit activity and closed investments cannot be changed through activity deletion.');
      }
      if (existing?.recurringPlanId != null) {
        const plan = existing.recurringPlan;
        if (!plan || plan.investmentId !== existing.investmentId || !existing.dueDate ||
          existing.status !== 'CONFIRMED' ||
          (existing.eventType !== 'CONTRIBUTION' && existing.eventType !== 'PREMIUM')) {
          throw new BadRequestException('Only a confirmed scheduled payment with a valid plan and due date can be reopened.');
        }
        const scheduledDate = new RecurringScheduleCalculator().firstUnsettledDueDate({
          ...plan, referenceDate: existing.dueDate,
        }, []);
        if (!scheduledDate || scheduledDate.getTime() !== existing.dueDate.getTime()) {
          throw new BadRequestException('This historical due date no longer matches the plan schedule. Correct the activity instead of deleting it.');
        }
        if (!plan.nextDueDate || existing.dueDate < plan.nextDueDate) {
          await tx.investmentContributionPlan.update({
            where: { id: plan.id },
            data: { nextDueDate: existing.dueDate },
          });
        }
      }

      await tx.investmentEvent.delete({
        where: { id: Number(id) },
      });

      if (existing?.linkedTransactionId != null) {
        const linkedTransaction = await tx.transaction.delete({ where: { id: existing.linkedTransactionId } });
        await this.adjustGoalProgress(tx, linkedTransaction, Number(existing.amount), 0);
        if (linkedTransaction.destinationAccountId != null) {
          await this.assertAccountBalance(tx, linkedTransaction.destinationAccountId);
        }
      }

      if (existing?.investmentId) {
        await syncInvestmentDerivedValues(tx, existing.investmentId);
      }

    }, { isolationLevel: 'Serializable' });
  }

  private async adjustGoalProgress(
    tx: Prisma.TransactionClient,
    transaction: { goalId: number | null; type: string },
    previousAmount: number,
    nextAmount: number,
  ) {
    if (transaction.goalId == null) return;
    const goal = await tx.goal.findUnique({ where: { id: transaction.goalId } });
    if (!goal) return;
    const delta =
      resolveGoalTransactionDelta({ type: transaction.type, amount: nextAmount }, goal.trackingMode) -
      resolveGoalTransactionDelta({ type: transaction.type, amount: previousAmount }, goal.trackingMode);
    if (delta === 0) return;
    await tx.goal.update({ where: { id: goal.id }, data: { currentAmount: { increment: delta } } });
  }

  private async assertAccountBalance(tx: Prisma.TransactionClient, accountId: number) {
    const [account, incoming, outgoing] = await Promise.all([
      tx.financialAccount.findUnique({ where: { id: accountId } }),
      tx.transaction.aggregate({
        where: { destinationAccountId: accountId, type: { in: ['INCOME', 'TRANSFER', 'INVESTMENT'] } },
        _sum: { amount: true },
      }),
      tx.transaction.aggregate({
        where: { sourceAccountId: accountId, type: { in: ['EXPENSE', 'TRANSFER', 'INVESTMENT'] } },
        _sum: { amount: true },
      }),
    ]);
    const balance = Number(account?.openingBalance ?? 0) + Number(incoming._sum.amount ?? 0) - Number(outgoing._sum.amount ?? 0);
    if (!account || balance < -0.005) {
      throw new BadRequestException('This correction would leave the linked account with insufficient funds.');
    }
  }
}
