import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { syncInvestmentDerivedValues } from '../../investments/repositories/investment-valuation';
import { InvestmentBenefitStatus, InvestmentBenefitType, InvestmentEventSource, InvestmentEventStatus, Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { parseRequiredDateInput } from '../../common/utils/date-input';
import type { CreateInvestmentBenefitDto } from '../dto/create-investment-benefit.dto';
import type { UpdateInvestmentBenefitDto } from '../dto/update-investment-benefit.dto';
import type { InvestmentBenefitDetailRecord, InvestmentBenefitRecord } from '../investment-benefit.types';
import type { InvestmentEventRecord } from '../../investment-events/investment-event.types';
import type { QuickRealizeInvestmentBenefitDto, RealizeInvestmentBenefitDto } from '../dto/realize-investment-benefit.dto';
import type { IBenefitDataSourcePort } from './benefit.datasource.port';
import { assertBenefitDeletable, assertBenefitUpdate } from '../benefit-mutation';

type PrismaBenefitRow = {
  id: number;
  investmentId: number;
  benefitType: InvestmentBenefitType;
  amount: Prisma.Decimal;
  benefitDate: Date;
  status: InvestmentBenefitStatus;
  destinationAccountId: number | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const mapBenefit = (benefit: PrismaBenefitRow): InvestmentBenefitRecord => ({
  ...benefit,
  amount: benefit.amount.toNumber(),
});

const mapEvent = (event: any): InvestmentEventRecord => ({
  ...event,
  amount: event.amount?.toNumber?.() ?? event.amount ?? null,
  units: event.units ?? null,
  pricePerUnit: event.pricePerUnit?.toNumber?.() ?? event.pricePerUnit ?? null,
  netAmount: event.netAmount?.toNumber?.() ?? event.netAmount ?? null,
  meta: event.meta && typeof event.meta === 'object' && !Array.isArray(event.meta) ? event.meta : null,
});

@Injectable()
export class BenefitPrismaRepository implements IBenefitDataSourcePort {
  constructor(private readonly prisma: PrismaService) {}

  async create(investmentId: string, data: CreateInvestmentBenefitDto): Promise<InvestmentBenefitRecord> {
    const benefit = await this.prisma.investmentBenefit.create({
      data: {
        investmentId: Number(investmentId),
        benefitType: data.benefitType,
        amount: new Prisma.Decimal(data.amount),
        benefitDate: parseRequiredDateInput(data.benefitDate, 'benefitDate'),
        destinationAccountId: data.destinationAccountId ?? null,
        notes: data.notes,
      },
    });

    return mapBenefit(benefit);
  }

  async findAll(userId: number): Promise<InvestmentBenefitRecord[]> {
    const benefits = await this.prisma.investmentBenefit.findMany({
      where: { investment: { userId } },
      orderBy: [{ benefitDate: 'asc' }, { id: 'asc' }],
    });
    return benefits.map(mapBenefit);
  }

  async findAllByInvestment(investmentId: string): Promise<InvestmentBenefitRecord[]> {
    const benefits = await this.prisma.investmentBenefit.findMany({
      where: { investmentId: Number(investmentId) },
      orderBy: [{ benefitDate: 'asc' }, { id: 'asc' }],
    });
    return benefits.map(mapBenefit);
  }

  async findAllByInvestmentWithDetails(investmentId: string): Promise<InvestmentBenefitDetailRecord[]> {
    const benefits = await this.prisma.investmentBenefit.findMany({
      where: { investmentId: Number(investmentId) },
      orderBy: [{ benefitDate: 'asc' }, { id: 'asc' }],
    });
    const events = await this.prisma.investmentEvent.findMany({
      where: {
        investmentId: Number(investmentId),
        linkedBenefitId: { in: benefits.map((benefit) => benefit.id) },
      },
      orderBy: { eventDate: 'asc' },
    });
    const eventsByBenefitId = new Map<number, InvestmentEventRecord[]>();
    for (const event of events) {
      const mappedEvent = mapEvent(event);
      const benefitEvents = eventsByBenefitId.get(event.linkedBenefitId!) ?? [];
      benefitEvents.push(mappedEvent);
      eventsByBenefitId.set(event.linkedBenefitId!, benefitEvents);
    }
    return benefits.map((benefit) => ({
      ...mapBenefit(benefit),
      realizedEvents: eventsByBenefitId.get(benefit.id) ?? [],
    }));
  }

  async findOne(id: string): Promise<InvestmentBenefitRecord | null> {
    const benefit = await this.prisma.investmentBenefit.findUnique({ where: { id: Number(id) } });
    return benefit ? mapBenefit(benefit) : null;
  }

  async findOneWithDetails(id: string): Promise<InvestmentBenefitDetailRecord | null> {
    const benefit = await this.prisma.investmentBenefit.findUnique({
      where: { id: Number(id) },
    });
    if (!benefit) return null;

    const events = await this.prisma.investmentEvent.findMany({
      where: { linkedBenefitId: benefit.id },
      orderBy: { eventDate: 'asc' },
    });
    return {
      ...mapBenefit(benefit),
      realizedEvents: events.map(mapEvent),
    };
  }

  async update(id: string, data: UpdateInvestmentBenefitDto): Promise<InvestmentBenefitRecord | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.investmentBenefit.findUnique({
          where: { id: Number(id) },
          include: { _count: { select: { realizedEvents: true } }, investment: { select: { status: true } } },
        });
        if (!existing) return null;
        if (existing.investment.status.toLowerCase() === 'closed') {
          throw new BadRequestException('Closed investments cannot be modified.');
        }
        assertBenefitUpdate(mapBenefit(existing), data, existing._count.realizedEvents > 0);
        const benefit = await tx.investmentBenefit.update({
          where: { id: Number(id) },
          data: {
            benefitType: data.benefitType,
            amount: data.amount === undefined ? undefined : new Prisma.Decimal(data.amount),
            benefitDate: data.benefitDate === undefined ? undefined : parseRequiredDateInput(data.benefitDate, 'benefitDate'),
            destinationAccountId: data.destinationAccountId === undefined ? undefined : data.destinationAccountId,
            status: data.status,
            notes: data.notes,
          },
        });
        return mapBenefit(benefit);
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.investmentBenefit.findUnique({
        where: { id: Number(id) },
        include: { _count: { select: { realizedEvents: true } }, investment: { select: { status: true } } },
      });
      if (!existing) throw new NotFoundException(`Investment benefit ${id} not found`);
      if (existing.investment.status.toLowerCase() === 'closed') {
        throw new BadRequestException('Closed investments cannot be modified.');
      }
      assertBenefitDeletable(existing.status, existing._count.realizedEvents > 0);
      await tx.investmentBenefit.delete({ where: { id: Number(id) } });
    }, { isolationLevel: 'Serializable' });
  }

  async realize(id: string, investmentId: string, userId: number, data: RealizeInvestmentBenefitDto) {
    return this.prisma.$transaction(async (tx) => {
      const benefit = await tx.investmentBenefit.findFirst({
        where: { id: Number(id), investmentId: Number(investmentId), investment: { userId } },
        include: { investment: { select: { accountId: true, status: true } } },
      });
      if (!benefit) throw new Error('Investment benefit not found');
      if (benefit.investment.status.toLowerCase() === 'closed') throw new Error('Closed investments cannot be modified.');
      if (benefit.status !== InvestmentBenefitStatus.EXPECTED) throw new Error('Investment benefit was already realized');

      const events = [] as InvestmentEventRecord[];
      const investmentAccountId = benefit.investment.accountId;
      const finalAmount = data.benefitAmount ?? benefit.amount.toNumber();
      const finalBenefitDate = data.benefitDate
        ? parseRequiredDateInput(data.benefitDate, 'benefitDate')
        : benefit.benefitDate;
      const finalDestinationAccountId =
        data.destinationAccountId !== undefined
          ? data.destinationAccountId
          : benefit.destinationAccountId;
      for (const component of data.components) {
        let linkedTransactionId: number | null = null;
        if (component.transaction) {
          const transaction = component.transaction;
          const createdTransaction = await tx.transaction.create({
            data: {
              userId,
              type: transaction.type ?? TransactionType.INVESTMENT,
              amount: component.amount,
              sourceAccountId: transaction.sourceAccountId ?? null,
              destinationAccountId: transaction.destinationAccountId ?? finalDestinationAccountId ?? investmentAccountId ?? null,
              categoryId: transaction.categoryId ?? null,
              goalId: transaction.goalId ?? null,
              notes: transaction.notes ?? component.notes ?? null,
              date: component.eventDate ? new Date(component.eventDate) : finalBenefitDate,
            },
          });
          linkedTransactionId = createdTransaction.id;
        }

        const event = await tx.investmentEvent.create({
          data: {
            investmentId: Number(investmentId),
            recurringPlanId: null,
            linkedTransactionId,
            linkedBenefitId: benefit.id,
            eventType: component.eventType,
            dueDate: null,
            status: InvestmentEventStatus.CONFIRMED,
            eventSource: InvestmentEventSource.MANUAL,
            sequenceNumber: null,
            eventDate: component.eventDate ? new Date(component.eventDate) : finalBenefitDate,
            amount: new Prisma.Decimal(component.amount),
            units: null,
            pricePerUnit: null,
            netAmount: null,
            notes: component.notes ?? null,
            meta: Prisma.JsonNull,
          },
        });
        events.push(mapEvent(event));
      }

      const updatedBenefit = await tx.investmentBenefit.update({
        where: { id: benefit.id },
        data: {
          amount: new Prisma.Decimal(finalAmount),
          benefitDate: finalBenefitDate,
          destinationAccountId: finalDestinationAccountId,
          notes: data.notes ?? undefined,
          status: InvestmentBenefitStatus.RECEIVED,
        },
      });
      if (data.closesInvestment) {
        const closedAt = new Date(Math.max(...events.map((event) =>
          new Date(event.eventDate ?? finalBenefitDate).getTime(),
        )));
        await this.closeInvestment(tx, benefit.investmentId, benefit.id, closedAt);
      }
      await syncInvestmentDerivedValues(tx, benefit.investmentId);
      return { benefit: mapBenefit(updatedBenefit), events };
    }, { isolationLevel: 'Serializable' });
  }

  async quickRealize(investmentId: string, userId: number, data: QuickRealizeInvestmentBenefitDto) {
    return this.prisma.$transaction(async (tx) => {
      const investment = await tx.investment.findFirst({ where: { id: Number(investmentId), userId } });
      if (!investment) throw new Error('Investment not found');
      if (investment.status.toLowerCase() === 'closed') throw new Error('Closed investments cannot be modified.');
      const benefit = await tx.investmentBenefit.create({
        data: {
          investmentId: Number(investmentId),
          benefitType: data.benefitType,
          amount: new Prisma.Decimal(data.amount),
          benefitDate: data.benefitDate ? parseRequiredDateInput(data.benefitDate, 'benefitDate') : new Date(),
          destinationAccountId: data.destinationAccountId ?? null,
          notes: data.benefitNotes,
          status: InvestmentBenefitStatus.EXPECTED,
        },
      });
      const result = await this.realizeInTransaction(tx, benefit, userId, data, investment.accountId);
      return result;
    }, { isolationLevel: 'Serializable' });
  }

  private async realizeInTransaction(
    tx: Prisma.TransactionClient,
    benefit: any,
    userId: number,
    data: QuickRealizeInvestmentBenefitDto,
    investmentAccountId: number | null,
  ) {
    const transaction = data.transaction
      ? await tx.transaction.create({
          data: {
            userId,
            type: data.transaction.type ?? TransactionType.INVESTMENT,
            amount: data.amount,
            sourceAccountId: data.transaction.sourceAccountId ?? null,
            destinationAccountId: data.transaction.destinationAccountId ?? benefit.destinationAccountId ?? investmentAccountId ?? null,
            categoryId: data.transaction.categoryId ?? null,
            goalId: data.transaction.goalId ?? null,
            notes: data.transaction.notes ?? data.notes ?? null,
            date: data.eventDate ? new Date(data.eventDate) : new Date(),
          },
        })
      : null;
    const event = await tx.investmentEvent.create({
      data: {
        investmentId: benefit.investmentId,
        linkedTransactionId: transaction?.id ?? null,
        linkedBenefitId: benefit.id,
        eventType: data.eventType,
        status: InvestmentEventStatus.CONFIRMED,
        eventSource: InvestmentEventSource.MANUAL,
        eventDate: data.eventDate ? new Date(data.eventDate) : new Date(),
        amount: new Prisma.Decimal(data.amount),
      },
    });
    const updatedBenefit = await tx.investmentBenefit.update({
      where: { id: benefit.id },
      data: { status: InvestmentBenefitStatus.RECEIVED },
    });
    if (data.closesInvestment) {
      await this.closeInvestment(tx, benefit.investmentId, benefit.id, event.eventDate);
    }
    await syncInvestmentDerivedValues(tx, benefit.investmentId);
    return { benefit: mapBenefit(updatedBenefit), events: [mapEvent(event)] };
  }

  private async closeInvestment(
    tx: Prisma.TransactionClient,
    investmentId: number,
    closingBenefitId: number,
    closedAt: Date,
  ) {
    if (closedAt > new Date()) {
      throw new BadRequestException('Investment closure requires a settlement date that is not in the future.');
    }
    const laterActivity = await tx.investmentEvent.findFirst({
      where: { investmentId, status: 'CONFIRMED', eventDate: { gt: closedAt } },
      select: { id: true },
    });
    if (laterActivity) {
      throw new BadRequestException('Investment closure cannot precede confirmed financial activity.');
    }
    await tx.investment.update({
      where: { id: investmentId },
      data: {
        status: 'closed',
        closedAt,
        closingBenefitId,
        currentValue: 0,
        currentValueSource: 'manual',
        lastValuationAt: closedAt,
      },
    });
    await tx.investmentContributionPlan.updateMany({
      where: { investmentId, status: 'active' },
      data: { status: 'paused' },
    });
  }
}