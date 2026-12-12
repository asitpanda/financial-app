import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvestmentBenefitStatus } from '@prisma/client';
import {
  InvestmentEventStatus,
  InvestmentEventSource,
  InvestmentBenefitType,
} from '@prisma/client';
import {
  mockInvestmentsStore as mockInvestmentsData,
  mockBenefitsStore as mockBenefits,
  mockInvestmentEventsStore as mockInvestmentEvents,
  mockContributionPlansStore,
  withMockFinancialTransaction,
} from '../../mockdata/financial-state';
import { mockTransactionsStore } from '../../mockdata/transactions';
import { syncMockInvestmentDerivedValues } from '../../investments/repositories/investment-mock-valuation';
import type { CreateInvestmentBenefitDto } from '../dto/create-investment-benefit.dto';
import type { UpdateInvestmentBenefitDto } from '../dto/update-investment-benefit.dto';
import type { InvestmentBenefitRecord } from '../investment-benefit.types';
import type { InvestmentEventRecord } from '../../investment-events/investment-event.types';
import type {
  QuickRealizeInvestmentBenefitDto,
  RealizeInvestmentBenefitDto,
} from '../dto/realize-investment-benefit.dto';
import type { IBenefitDataSourcePort } from './benefit.datasource.port';
import {
  assertBenefitDeletable,
  assertBenefitUpdate,
} from '../benefit-mutation';

const nextId = () =>
  mockBenefits.length
    ? Math.max(...mockBenefits.map((benefit) => benefit.id)) + 1
    : 1;
const nextEventId = () =>
  mockInvestmentEvents.length
    ? Math.max(...mockInvestmentEvents.map((event) => event.id)) + 1
    : 1;

@Injectable()
export class BenefitMockRepository implements IBenefitDataSourcePort {
  async create(
    investmentId: string,
    data: CreateInvestmentBenefitDto,
  ): Promise<InvestmentBenefitRecord> {
    return this.createBenefit(investmentId, data);
  }

  private createBenefit(
    investmentId: string,
    data: CreateInvestmentBenefitDto,
  ): InvestmentBenefitRecord {
    const now = new Date();
    const benefit: InvestmentBenefitRecord = {
      id: nextId(),
      investmentId: Number(investmentId),
      benefitType: data.benefitType,
      amount: data.amount,
      benefitDate: new Date(data.benefitDate),
      status: InvestmentBenefitStatus.EXPECTED,
      destinationAccountId: data.destinationAccountId ?? null,
      notes: data.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    mockBenefits.push(benefit);
    return benefit;
  }

  async findAll(userId: number) {
    const ownedIds = new Set(
      mockInvestmentsData
        .filter((investment) => investment.userId === userId)
        .map((investment) => investment.id),
    );
    return mockBenefits.filter((benefit) => ownedIds.has(benefit.investmentId));
  }

  async findAllByInvestment(investmentId: string) {
    return mockBenefits.filter(
      (benefit) => benefit.investmentId === Number(investmentId),
    );
  }

  async findAllByInvestmentWithDetails(investmentId: string) {
    return mockBenefits
      .filter((benefit) => benefit.investmentId === Number(investmentId))
      .map((benefit) => ({
        ...benefit,
        realizedEvents: mockInvestmentEvents.filter(
          (event) => event.linkedBenefitId === benefit.id,
        ),
      }));
  }

  async findOne(id: string) {
    return mockBenefits.find((benefit) => benefit.id === Number(id)) ?? null;
  }

  async findOneWithDetails(id: string) {
    const benefit = mockBenefits.find((benefit) => benefit.id === Number(id));
    return benefit
      ? {
          ...benefit,
          realizedEvents: mockInvestmentEvents.filter(
            (event) => event.linkedBenefitId === benefit.id,
          ),
        }
      : null;
  }

  async update(id: string, data: UpdateInvestmentBenefitDto) {
    const index = mockBenefits.findIndex(
      (benefit) => benefit.id === Number(id),
    );
    if (index < 0) return null;
    this.assertOpenInvestment(mockBenefits[index].investmentId);
    assertBenefitUpdate(
      mockBenefits[index],
      data,
      mockInvestmentEvents.some(
        (event) => event.linkedBenefitId === Number(id),
      ),
    );
    mockBenefits[index] = {
      ...mockBenefits[index],
      benefitType: data.benefitType ?? mockBenefits[index].benefitType,
      amount: data.amount ?? mockBenefits[index].amount,
      benefitDate: data.benefitDate
        ? new Date(data.benefitDate)
        : mockBenefits[index].benefitDate,
      status: data.status ?? mockBenefits[index].status,
      destinationAccountId:
        data.destinationAccountId !== undefined
          ? (data.destinationAccountId ?? null)
          : mockBenefits[index].destinationAccountId,
      notes: data.notes !== undefined ? data.notes : mockBenefits[index].notes,
      updatedAt: new Date(),
    };
    return mockBenefits[index];
  }

  async delete(id: string) {
    const existing = mockBenefits.find((benefit) => benefit.id === Number(id));
    if (existing) {
      this.assertOpenInvestment(existing.investmentId);
      assertBenefitDeletable(
        existing.status,
        mockInvestmentEvents.some(
          (event) => event.linkedBenefitId === existing.id,
        ),
      );
    }
    const index = mockBenefits.findIndex(
      (benefit) => benefit.id === Number(id),
    );
    if (index >= 0) mockBenefits.splice(index, 1);
  }

  async realize(
    id: string,
    investmentId: string,
    userId: number,
    data: RealizeInvestmentBenefitDto,
  ) {
    return withMockFinancialTransaction(() =>
      this.realizeBenefit(id, investmentId, userId, data),
    );
  }

  private realizeBenefit(
    id: string,
    investmentId: string,
    userId: number,
    data: RealizeInvestmentBenefitDto,
  ) {
    const benefit = mockBenefits.find(
      (item) =>
        item.id === Number(id) && item.investmentId === Number(investmentId),
    );
    const investment = mockInvestmentsData.find(
      (item) => item.id === Number(investmentId) && item.userId === userId,
    );
    if (!benefit || !investment)
      throw new Error('Investment benefit not found');
    this.assertOpenInvestment(investment.id);
    if (benefit.status !== InvestmentBenefitStatus.EXPECTED)
      throw new Error('Investment benefit was already realized');

    const timestamp = new Date();
    const settlementDate = data.benefitDate
      ? new Date(data.benefitDate)
      : benefit.benefitDate;
    const events = data.components.map((component) => {
      let linkedTransactionId: number | null = null;
      if (component.transaction) {
        const transaction = component.transaction;
        linkedTransactionId = mockTransactionsStore.length
          ? Math.max(...mockTransactionsStore.map((item) => item.id)) + 1
          : 1;
        mockTransactionsStore.push({
          id: linkedTransactionId,
          userId,
          type: transaction.type ?? 'INVESTMENT',
          amount: component.amount,
          sourceAccountId: transaction.sourceAccountId ?? null,
          destinationAccountId:
            transaction.destinationAccountId ??
            (data.destinationAccountId !== undefined
              ? data.destinationAccountId
              : benefit.destinationAccountId) ??
            investment.accountId ??
            null,
          categoryId: transaction.categoryId ?? null,
          categoryLabelSnapshot: null,
          goalId: transaction.goalId ?? null,
          notes: transaction.notes ?? component.notes ?? null,
          date: component.eventDate
            ? new Date(component.eventDate)
            : settlementDate,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }
      const event: InvestmentEventRecord = {
        id: nextEventId(),
        investmentId: Number(investmentId),
        recurringPlanId: null,
        linkedTransactionId,
        linkedBenefitId: benefit.id,
        eventType: component.eventType,
        dueDate: null,
        status: InvestmentEventStatus.CONFIRMED,
        eventSource: InvestmentEventSource.MANUAL,
        sequenceNumber: null,
        eventDate: component.eventDate
          ? new Date(component.eventDate)
          : settlementDate,
        amount: component.amount,
        units: null,
        pricePerUnit: null,
        netAmount: null,
        notes: component.notes ?? null,
        meta: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      mockInvestmentEvents.push(event);
      return event;
    });
    const closedAt = new Date(
      Math.max(...events.map((event) => event.eventDate.getTime())),
    );
    if (
      data.closesInvestment &&
      (closedAt > timestamp ||
        mockInvestmentEvents.some(
          (event) =>
            event.investmentId === investment.id &&
            event.status === 'CONFIRMED' &&
            event.eventDate &&
            new Date(event.eventDate) > closedAt,
        ))
    ) {
      throw new BadRequestException(
        'Investment closure requires a non-future settlement date on or after confirmed activity.',
      );
    }
    const updatedBenefit: InvestmentBenefitRecord = {
      ...benefit,
      amount: data.benefitAmount ?? benefit.amount,
      benefitDate: settlementDate,
      destinationAccountId:
        data.destinationAccountId !== undefined
          ? data.destinationAccountId
          : benefit.destinationAccountId,
      notes: data.notes ?? benefit.notes,
      status: InvestmentBenefitStatus.RECEIVED,
      updatedAt: timestamp,
    };
    mockBenefits[mockBenefits.indexOf(benefit)] = updatedBenefit;
    if (data.closesInvestment) {
      const investmentIndex = mockInvestmentsData.findIndex(
        (item) => item.id === Number(investmentId),
      );
      if (investmentIndex >= 0) {
        mockInvestmentsData[investmentIndex].status = 'closed';
        mockInvestmentsData[investmentIndex].currentValue = 0;
        mockInvestmentsData[investmentIndex].closedAt = closedAt;
        mockInvestmentsData[investmentIndex].closingBenefitId = benefit.id;
        mockInvestmentsData[investmentIndex].lastValuationAt = closedAt;
        for (const plan of mockContributionPlansStore) {
          if (
            plan.investmentId === investment.id &&
            plan.status.toLowerCase() === 'active'
          ) {
            plan.status = 'paused';
            plan.updatedAt = timestamp;
          }
        }
      }
    }
    syncMockInvestmentDerivedValues(investment.id);
    return { benefit: updatedBenefit, events };
  }

  async quickRealize(
    investmentId: string,
    userId: number,
    data: QuickRealizeInvestmentBenefitDto,
  ) {
    return withMockFinancialTransaction(() => {
      const benefit = this.createBenefit(investmentId, {
        benefitType: data.benefitType,
        amount: data.amount,
        benefitDate: data.benefitDate ?? new Date().toISOString(),
        notes: data.benefitNotes,
        destinationAccountId: data.destinationAccountId,
      });
      return this.realizeBenefit(String(benefit.id), investmentId, userId, {
        components: [
          {
            eventType: data.eventType,
            amount: data.amount,
            eventDate: data.eventDate ?? new Date().toISOString(),
            notes: data.notes,
            transaction: data.transaction,
          },
        ],
        closesInvestment: data.closesInvestment,
      });
    });
  }

  private assertOpenInvestment(investmentId: number) {
    const investment = mockInvestmentsData.find(
      (item) => item.id === investmentId,
    );
    if (!investment) throw new NotFoundException('Investment not found.');
    if (investment.status.toLowerCase() === 'closed') {
      throw new BadRequestException('Closed investments cannot be modified.');
    }
  }
}
