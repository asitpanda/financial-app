import { BadRequestException, Injectable } from '@nestjs/common';
import { InvestmentEventType } from '@prisma/client';
import { InvestmentContributionPlansService } from '../investment-contribution-plans/investment-contribution-plans.service';
import { InvestmentEventsService } from '../investment-events/investment-events.service';
import { ValuationSnapshotsService } from '../valuation-snapshots/valuation-snapshots.service';
import { CreateInvestmentDto } from './dto/create-investment.dto';
import {
  InvestmentDashboardSummaryDto,
  InvestmentValueSourceSummaryDto,
} from './dto/dashboard-analytics-response.dto';
import {
  InvestmentActiveContributionPlanResponseDto,
  InvestmentDetailResponseDto,
  InvestmentLatestSnapshotResponseDto,
} from './dto/investment-detail-response.dto';
import { InvestmentPerformanceResponseDto } from './dto/investment-performance-response.dto';
import type {
  ActivePlanLike,
  EventLike,
  InvestmentCrudRuleInput,
  InvestmentLike,
  InvestmentContributionScheduleProgress,
  ResolvedAnalyticsRecord,
  SnapshotLike,
  SummaryInvestment,
  AccountingTreatment,
} from './investment.types';
import { UpdateInvestmentDto } from './dto/update-investment.dto';
import { InvestmentRepository } from './repositories/investment.repository';
import { AssetTaxonomyRepository } from '../investment-asset-taxonomy/repositories/asset-taxonomy.repository';
import { FinancialWorkflowRepository } from '../financial-workflows/financial-workflow.repository';
import type { FinancialWorkflowSession } from '../financial-workflows/financial-workflow.port';
import { AnalyticsEngineService } from './analytics/analytics-engine.service';
import type { InvestmentPositionResolver } from './analytics/analytics-engine.service';
import { InvestmentCalculationEngine, type InvestmentPosition } from './calculation/investment-calculation.engine';
import { buildPage } from '../common/listing/listing.utils';
import type { InvestmentListQuery } from './investment.types';
import { InvestmentBenefitsService } from '../investment-benefits/investment-benefits.service';
import type { InvestmentBenefitRecord } from '../investment-benefits/investment-benefit.types';

@Injectable()
export class InvestmentsService {
  constructor(
    private readonly repository: InvestmentRepository,
    private readonly assetTaxonomyRepository: AssetTaxonomyRepository,
    private readonly contributionPlansService: InvestmentContributionPlansService,
    private readonly investmentEventsService: InvestmentEventsService,
    private readonly valuationSnapshotsService: ValuationSnapshotsService,
    private readonly workflows: FinancialWorkflowRepository,
    private readonly analyticsEngine: AnalyticsEngineService,
    private readonly investmentBenefitsService: InvestmentBenefitsService,
    private readonly calculationEngine: InvestmentCalculationEngine,
  ) {}

  private async getInvestmentAssetTypeConfigByCode(assetType: string | null | undefined, session = this.workflows.read()) {
    const normalizedAssetType = String(assetType || '').trim().toUpperCase();
    if (!normalizedAssetType) return null;
    return (await session.getMetadata()).find((type) => type.code === normalizedAssetType) ?? null;
  }

  private async isValidInvestmentClassification(
    assetType: string | null | undefined,
    assetCategory: string | null | undefined,
    session = this.workflows.read(),
  ) {
    const typeConfig = await this.getInvestmentAssetTypeConfigByCode(assetType, session);
    if (!typeConfig) return false;

    const normalizedAssetCategory = String(assetCategory || '').trim().toUpperCase();
    return typeConfig.categories.some((categoryConfig) => categoryConfig.code === normalizedAssetCategory);
  }

  private async getInvestmentAssetTypeConfigs() {
    return this.workflows.read().getMetadata();
  }

  private async assertInvestmentCrudRules(investment: InvestmentCrudRuleInput, userId: number, session: FinancialWorkflowSession) {
    const accountId = Number(investment.accountId);
    if (!Number.isInteger(accountId) || accountId < 1) {
      throw new BadRequestException({
        message: 'Account is required',
        field: 'accountId',
      });
    }

    const account = await session.findAccount(accountId, userId);
    if (!account) {
      throw new BadRequestException({
        message: 'Selected account was not found for the current user',
        field: 'accountId',
      });
    }

    if (investment.currency && account.currency.toUpperCase() !== investment.currency.toUpperCase()) {
      throw new BadRequestException({ message: 'Investment and linked account must use the same currency', field: 'accountId' });
    }

    if (!String(investment.name || '').trim()) {
      throw new BadRequestException({
        message: 'Investment name is required',
        field: 'name',
      });
    }

    if (!String(investment.assetType || '').trim()) {
      throw new BadRequestException({
        message: 'Investment type is required',
        field: 'assetType',
      });
    }

    if (!String(investment.assetCategory || '').trim()) {
      throw new BadRequestException({
        message: 'Investment category is required',
        field: 'assetCategory',
      });
    }

    const assetTypeConfig = await this.getInvestmentAssetTypeConfigByCode(investment.assetType, session);
    if (!assetTypeConfig) {
      throw new BadRequestException({
        message: 'Unsupported investment type',
        field: 'assetType',
      });
    }

    if (!(await this.isValidInvestmentClassification(investment.assetType, investment.assetCategory, session))) {
      throw new BadRequestException({
        message: 'Investment category is not valid for the selected type',
        field: 'assetCategory',
      });
    }

    if (!String(investment.institutionName || '').trim()) {
      throw new BadRequestException({
        message: 'Institution is required',
        field: 'institutionName',
      });
    }

    if (!investment.startDate || Number.isNaN(new Date(investment.startDate).getTime())) {
      throw new BadRequestException({
        message: 'Start date is required',
        field: 'startDate',
      });
    }

    if (
      investment.maturityDate &&
      !Number.isNaN(new Date(investment.maturityDate).getTime()) &&
      new Date(investment.maturityDate).getTime() < new Date(investment.startDate).getTime()
    ) {
      throw new BadRequestException({
        message: 'Maturity date cannot be before start date',
        field: 'maturityDate',
      });
    }

    const numericChecks = [
      ['totalInvested', investment.totalInvested, 'Total invested cannot be negative'],
      ['currentValue', investment.currentValue, 'Current value cannot be negative'],
      ['insuranceCover', investment.insuranceCover, 'Insurance cover cannot be negative'],
    ] as const;

    numericChecks.forEach(([field, value, message]) => {
      if (value != null && Number(value) < 0) {
        throw new BadRequestException({ message, field });
      }
    });
  }

  private async assertTaxonomyOwnership(
    assetTaxonomyId: string | number | null | undefined,
    userId: number,
  ) {
    if (assetTaxonomyId == null || assetTaxonomyId === '') {
      return;
    }

    const taxonomyNode = await this.assetTaxonomyRepository.findOne(Number(assetTaxonomyId), userId);
    if (!taxonomyNode) {
      throw new BadRequestException({
        message: 'Selected taxonomy bucket was not found for the current user',
        field: 'assetTaxonomyId',
      });
    }
  }

  async create(createInvestmentDto: CreateInvestmentDto, userId: number) {
    return this.workflows.run(async (session) => {
      const transaction = session.databaseTransaction;
      await this.assertInvestmentCrudRules(createInvestmentDto, userId, session);
      await this.assertTaxonomyOwnership(createInvestmentDto.assetTaxonomyId, userId);
      const created = await this.repository.create(createInvestmentDto, userId, transaction);

      // Seed opening events so totalInvested/currentValue are event-sourced from day one.
      // Recurring plans seed their own opening events via contribution-plan confirm, so skip here.
      if (String(createInvestmentDto.contributionMode || '').toUpperCase() === 'ONE_TIME') {
        const openingPrincipal = Number(createInvestmentDto.totalInvested || 0);
        const eventDate = createInvestmentDto.startDate;

        if (openingPrincipal > 0) {
          await this.investmentEventsService.create({
            investmentId: String(created.id),
            eventType: created.accountingTreatment === 'INVESTMENT'
              ? InvestmentEventType.OPENING_BALANCE : InvestmentEventType.PREMIUM,
            status: 'CONFIRMED',
            eventSource: 'MANUAL',
            eventDate,
            amount: openingPrincipal,
            netAmount: openingPrincipal,
          }, undefined, transaction);
        }

        if (createInvestmentDto.currentValue != null && created.accountingTreatment !== 'PROTECTION_EXPENSE') {
          await session.createOpeningValuation(created.id, userId, createInvestmentDto.currentValue,
            new Date(createInvestmentDto.lastValuationAt ?? new Date().toISOString()));
        }
      }

      for (const benefit of createInvestmentDto.expectedBenefits ?? []) {
        if (benefit.destinationAccountId != null) {
          const account = await session.findAccount(benefit.destinationAccountId, userId);
          if (!account || account.currency !== createInvestmentDto.currency) throw new BadRequestException('Benefit destination must be an owned account in the investment currency.');
        }
        await session.createExpectedBenefit(created.id, benefit);
      }

      if (createInvestmentDto.recurringPlan) {
        await this.contributionPlansService.confirmRecurringPlan(String(created.id), createInvestmentDto.recurringPlan, userId, transaction);
      }
      const saved = await session.findInvestment(created.id, userId);
      if (!saved) throw new BadRequestException('Created investment could not be loaded.');
      return saved;
    });
  }

  async getMetadata() {
    return {
      asset_configs: await this.getInvestmentAssetTypeConfigs(),
    };
  }

  private getCategoryKey(investment: InvestmentLike) {
    return String(
      investment?.assetType || investment?.assetCategory || 'OTHER',
    );
  }

  private parseDate(value: string | Date | null | undefined) {
    if (!value) return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    return parsed;
  }

  private normalizeContributionPlanStatus(status: string | null | undefined) {
    return String(status || 'active').trim().toLowerCase();
  }

  private selectDisplayContributionPlan<
    T extends ActivePlanLike & {
      updatedAt?: string | Date | null;
      createdAt?: string | Date | null;
    },
  >(plans: T[] = []): T | null {
    if (plans.length === 0) {
      return null;
    }

    const getPriority = (plan: T) => {
      const normalizedStatus = this.normalizeContributionPlanStatus(plan.status);
      if (normalizedStatus === 'active') return 0;
      if (normalizedStatus === 'paused') return 1;
      return 2;
    };

    const getSortTime = (plan: T) => {
      return (
        this.parseDate(plan.updatedAt)?.getTime() ??
        this.parseDate(plan.createdAt)?.getTime() ??
        this.parseDate(plan.nextDueDate)?.getTime() ??
        0
      );
    };

    return [...plans].sort((left, right) => {
      const priorityDifference = getPriority(left) - getPriority(right);
      if (priorityDifference !== 0) {
        return priorityDifference;
      }

      const timeDifference = getSortTime(right) - getSortTime(left);
      if (timeDifference !== 0) {
        return timeDifference;
      }

      return String(right.id).localeCompare(String(left.id), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
    })[0];
  }

  private startOfMonth(value: Date) {
    return new Date(value.getFullYear(), value.getMonth(), 1);
  }

  private endOfMonth(value: Date) {
    return new Date(value.getFullYear(), value.getMonth() + 1, 0, 23, 59, 59, 999);
  }

  private addMonths(value: Date, monthOffset: number) {
    return new Date(value.getFullYear(), value.getMonth() + monthOffset, 1);
  }

  private diffMonths(left: Date, right: Date) {
    return (left.getFullYear() - right.getFullYear()) * 12 + (left.getMonth() - right.getMonth());
  }

  private buildMonthlyTrendDates(startDate: Date) {
    const today = new Date();
    const startMonth = this.startOfMonth(startDate);
    const currentMonth = this.startOfMonth(today);
    const monthCount = Math.max(this.diffMonths(currentMonth, startMonth) + 1, 1);

    return Array.from({ length: monthCount }, (_, index) => {
      const monthEnd = this.endOfMonth(this.addMonths(startMonth, index));
      return monthEnd.getTime() > today.getTime() ? today : monthEnd;
    });
  }

  private buildSnapshotsByInvestment(snapshots: SnapshotLike[] = []) {
    const snapshotsByInvestmentId = new Map<string, SnapshotLike[]>();

    snapshots.forEach((snapshot) => {
      const key = String(snapshot?.investmentId ?? '');
      if (!key) return;

      const existing = snapshotsByInvestmentId.get(key) ?? [];
      existing.push(snapshot);
      snapshotsByInvestmentId.set(key, existing);
    });

    snapshotsByInvestmentId.forEach((items, key) => {
      snapshotsByInvestmentId.set(
        key,
        items
          .filter((item) => this.parseDate(item?.snapshotDate))
          .sort(
            (left, right) =>
              this.parseDate(left.snapshotDate)!.getTime() -
              this.parseDate(right.snapshotDate)!.getTime(),
          ),
      );
    });

    return snapshotsByInvestmentId;
  }

  private getTimelineStartDate(investment: SummaryInvestment, snapshots: SnapshotLike[] = []) {
    const today = this.startOfMonth(new Date());
    const rawCandidates = [
      investment?.startDate,
      investment?.createdAt,
      investment?.lastValuationAt,
      investment?.activeContributionPlan?.anchorDate,
      ...snapshots.map((snapshot) => snapshot?.snapshotDate),
    ];

    const validCandidates = rawCandidates
      .map((value) => this.parseDate(value))
      .filter((value): value is Date => Boolean(value))
      .map((value) => this.startOfMonth(value));

    if (validCandidates.length === 0) {
      return today;
    }

    const nonFutureCandidates = validCandidates.filter(
      (value) => value.getTime() <= today.getTime(),
    );

    if (nonFutureCandidates.length === 0) {
      return today;
    }

    return nonFutureCandidates.reduce((earliest, value) =>
      value.getTime() < earliest.getTime() ? value : earliest,
    );
  }

  private buildResolvedAnalyticsRecord(
    investment: SummaryInvestment,
    snapshots: SnapshotLike[] = [],
    events?: EventLike[],
  ): ResolvedAnalyticsRecord {
    const currentValue = investment.currentValue;
    const investedAmount = investment.totalContributed ?? Number(investment.totalInvested ?? 0);

    return {
      id: investment.id,
      investment,
      category: this.getCategoryKey(investment),
      accountingTreatment: investment.accountingTreatment ?? 'INVESTMENT',
      investedAmount,
      currentValue,
      returnAmount: investment.gainLossAmount ?? null,
      timelineStartDate: this.getTimelineStartDate(investment, snapshots),
      snapshots,
      events,
    };
  }

  private buildCategoryPerformanceRows(records: ResolvedAnalyticsRecord[], resolvePosition: InvestmentPositionResolver) {
    const categoryGroups = records.reduce<Record<string, ResolvedAnalyticsRecord[]>>((groups, record) => {
      if (!groups[record.category]) {
        groups[record.category] = [];
      }

      groups[record.category].push(record);
      return groups;
    }, {});

    return Object.entries(categoryGroups)
      .map(([key, items]) => {
        const earliestStart = items.reduce(
          (earliest, item) => item.timelineStartDate.getTime() < earliest.getTime()
            ? item.timelineStartDate
            : earliest,
          items[0].timelineStartDate,
        );
        const monthPoints = this.buildMonthlyTrendDates(earliestStart);
        const invested = items.reduce((sum, item) => sum + item.investedAmount, 0);
        const currentValue = items.reduce((sum, item) => sum + item.currentValue, 0);
        const returnAmount = items.reduce<number | null>((sum, item) =>
          sum == null || item.returnAmount == null ? null : sum + item.returnAmount, 0);
        const returnPercentage = returnAmount != null && invested > 0 ? (returnAmount / invested) * 100 : null;

        return {
          key,
          label: key,
          holdings: items.length,
          invested,
          currentValue,
          returnAmount,
          returnPercentage,
          investmentIds: items.map((item) => item.id),
          sparkline: monthPoints.map((pointDate) =>
            items.reduce<number | null>(
              (sum, item) => {
                if (sum == null) return null;
                if (item.timelineStartDate.getTime() > pointDate.getTime()) return sum;
                const position = resolvePosition(item.investment, item.snapshots, pointDate, item.events ?? []);
                if (position.valuation.value == null) {
                  return null;
                }
                return sum + position.valuation.value;
              },
              0,
            ),
          ),
        };
      })
      .sort((left, right) => right.currentValue - left.currentValue);
  }

  private getValueSourceKey(investment: InvestmentLike) {
    const source = String(investment?.currentValueSource || '').trim().toLowerCase();
    if (source === 'valuation_snapshot' || source === 'snapshot') {
      return 'snapshot';
    }
    if (source === 'manual' || source === 'estimated') {
      return 'estimated';
    }
    return 'invested';
  }

  private shouldProductHaveCurrentValue(investment: InvestmentLike): boolean {
    const treatment = investment?.accountingTreatment ?? 'INVESTMENT';

    // INVESTMENT products should have current value (flag as stale if missing)
    if (treatment === 'INVESTMENT') {
      return true;
    }

    // INSURANCE_SAVINGS products may or may not have current value (immature policies, awaiting surrender value)
    // Never flag as stale - lack of value is by design, not missing data
    if (treatment === 'INSURANCE_SAVINGS') {
      return false;
    }

    // PROTECTION_EXPENSE (pure insurance premiums) should NOT have current value
    if (treatment === 'PROTECTION_EXPENSE') {
      return false;
    }

    return true;
  }

  private isStaleValuation(investment: InvestmentLike) {
    // Insurance products without value are not stale - they lack value by design
    if (!this.shouldProductHaveCurrentValue(investment)) {
      return false;
    }

    if (!investment?.lastValuationAt) {
      return true;
    }

    const lastValuationTime = new Date(investment.lastValuationAt).getTime();
    if (Number.isNaN(lastValuationTime)) {
      return true;
    }

    const daysSinceLastValuation =
      (Date.now() - lastValuationTime) / (1000 * 60 * 60 * 24);

    return daysSinceLastValuation > 90;
  }

  private isWithinDays(value: string | Date | null | undefined, days: number) {
    if (!value) return false;

    const targetDate = new Date(value);
    targetDate.setHours(0, 0, 0, 0);
    const target = targetDate.getTime();
    if (Number.isNaN(target)) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = today.getTime();
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + days);
    const end = endDate.getTime();

    return target >= start && target <= end;
  }

  private toOptionalDateString(value: string | Date | null | undefined) {
    if (!value) {
      return null;
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    return value;
  }

  private normalizeInvestmentSummary(investment: SummaryInvestment): SummaryInvestment {
    return {
      ...investment,
      totalInvested: this.toFiniteNumber(investment.totalInvested),
      currentValue: this.toFiniteNumber(investment.currentValue),
      insuranceCover: this.toFiniteNumber(investment.insuranceCover),
      activeContributionPlan: investment.activeContributionPlan
        ? {
            ...investment.activeContributionPlan,
            amount: this.toFiniteNumber(investment.activeContributionPlan.amount),
          }
        : null,
    };
  }

  private toFiniteNumber(value: unknown): number {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : 0;
  }

  private mapActiveContributionPlan(
    activePlan: ActivePlanLike | null,
  ): InvestmentActiveContributionPlanResponseDto | null {
    if (!activePlan) {
      return null;
    }

    return {
      id: activePlan.id,
      amount: activePlan.amount,
      cadenceUnit: activePlan.cadenceUnit,
      cadenceInterval: activePlan.cadenceInterval,
      historicalImportMode: activePlan.historicalImportMode,
      anchorDate: this.toOptionalDateString(activePlan.anchorDate),
      nextDueDate: this.toOptionalDateString(activePlan.nextDueDate),
      endDate: this.toOptionalDateString(activePlan.endDate),
      status: activePlan.status,
    };
  }

  private mapLatestSnapshot(
    latestSnapshot: SnapshotLike | null,
  ): InvestmentLatestSnapshotResponseDto | null {
    if (!latestSnapshot) {
      return null;
    }

    const snapshotDate = this.toOptionalDateString(latestSnapshot.snapshotDate);
    if (!snapshotDate) {
      return null;
    }

    return {
      id: latestSnapshot.id,
      snapshotDate,
      marketValue: latestSnapshot.marketValue,
      units: latestSnapshot.units ?? null,
      price: latestSnapshot.price ?? null,
      source: latestSnapshot.source ?? null,
    };
  }

  private getLatestSnapshot(snapshots: SnapshotLike[] = []): SnapshotLike | null {
    return snapshots
      .filter((snapshot) => snapshot?.snapshotDate)
      .sort(
        (left, right) =>
          new Date(right.snapshotDate).getTime() -
          new Date(left.snapshotDate).getTime(),
      )[0] ?? null;
  }

  private normalizeEventStatus(value: unknown) {
    return String(value || '').trim().toUpperCase();
  }

  private buildValueSourceSummary(investments: SummaryInvestment[], includeInsuranceEstimates = false): InvestmentValueSourceSummaryDto {
    return investments.reduce<InvestmentValueSourceSummaryDto>(
      (summary, investment) => {
        const source = this.getValueSourceKey(investment);
        const currentValue = investment.currentValue;
        const treatment = investment?.accountingTreatment ?? 'INVESTMENT';

        if (treatment === 'PROTECTION_EXPENSE') return summary;
        if (treatment === 'INSURANCE_SAVINGS' && source !== 'snapshot' &&
          !(includeInsuranceEstimates && source === 'estimated')) {
          summary.insuranceSavingsWithoutValueCount += 1;
          summary.insuranceSavingsWithoutValueIds.push(investment.id);
          return summary;
        }

        // Group by value source: snapshot | estimated | invested
        if (source === 'snapshot') {
          summary.snapshotBackedValue += currentValue;
          summary.snapshotBackedCount += 1;
          summary.snapshotBackedIds.push(investment.id);
        } else if (source === 'estimated') {
          summary.estimatedValue += currentValue;
          summary.estimatedCount += 1;
          summary.estimatedIds.push(investment.id);
        } else {
          summary.investedOnlyValue += currentValue;
          summary.investedOnlyCount += 1;
          summary.investedOnlyIds.push(investment.id);
        }

        // Track INSURANCE_SAVINGS separately: with value vs without value
        if (treatment === 'INSURANCE_SAVINGS') {
          summary.insuranceSavingsWithValueCount += 1;
          summary.insuranceSavingsWithValueValue += currentValue;
          summary.insuranceSavingsWithValueIds.push(investment.id);
        }

        // Flag stale valuations (only for products that should have current value)
        if (investment.status === 'active' && this.isStaleValuation(investment)) {
          summary.staleValuationCount += 1;
          summary.staleValuationValue += currentValue;
          summary.staleValuationIds.push(investment.id);
        }

        return summary;
      },
      {
        snapshotBackedValue: 0,
        estimatedValue: 0,
        investedOnlyValue: 0,
        snapshotBackedCount: 0,
        estimatedCount: 0,
        investedOnlyCount: 0,
        staleValuationCount: 0,
        staleValuationValue: 0,
        insuranceSavingsWithValueCount: 0,
        insuranceSavingsWithValueValue: 0,
        insuranceSavingsWithoutValueCount: 0,
        snapshotBackedIds: [],
        estimatedIds: [],
        investedOnlyIds: [],
        staleValuationIds: [],
        insuranceSavingsWithValueIds: [],
        insuranceSavingsWithoutValueIds: [],
      },
    );
  }

  private buildCategorySubPerformanceRows(
    records: ResolvedAnalyticsRecord[],
    resolvePosition: InvestmentPositionResolver,
  ) {
    const categoryRecords = records.flatMap((record) => {
      const category = String(record.investment.assetCategory || '').trim().toUpperCase();
      return !category || category === record.category ? []
        : [{ ...record, category: `${record.category}::${category}` }];
    });
    return this.buildCategoryPerformanceRows(categoryRecords, resolvePosition).map((row) => {
      const [assetType, category] = row.key.split('::');
      return { ...row, key: category, label: category, assetType };
    });
  }

  private buildDashboardSummary(
    investments: SummaryInvestment[],
    records: ResolvedAnalyticsRecord[],
    benefits: InvestmentBenefitRecord[],
  ): InvestmentDashboardSummaryDto {
    // Only products participate in portfolio totals/gain-loss when their accounting treatment is INVESTMENT.
    const investmentRecords = records.filter((record) => record.accountingTreatment === 'INVESTMENT');
    const insuranceSavingsRows = investments.filter((investment) => investment.accountingTreatment === 'INSURANCE_SAVINGS');
    const protectionExpenseRows = investments.filter((investment) => investment.accountingTreatment === 'PROTECTION_EXPENSE');

    const totalInvested = investmentRecords.reduce(
      (sum, record) => sum + record.investedAmount,
      0,
    );
    const totalCurrentValue = investmentRecords.reduce(
      (sum, record) => sum + Number(record.currentValue || 0),
      0,
    );
    const totalReturn = investmentRecords.reduce<number | null>((sum, record) =>
      sum == null || record.returnAmount == null ? null : sum + record.returnAmount, 0);
    const returnPercentage =
      totalReturn != null && totalInvested > 0 ? (totalReturn / totalInvested) * 100 : null;

    let upcomingMaturity = 0;
    let upcomingMaturityFromInsuranceSavings = 0;
    let upcomingMaturityRecordedCount = 0;
    let upcomingMaturityUnrecordedCount = 0;
    for (const investment of investments) {
      if (!['active', 'matured'].includes(investment.status) ||
        investment.accountingTreatment === 'PROTECTION_EXPENSE') continue;
      const maturityBenefits = benefits.filter((benefit) =>
        benefit.investmentId === Number(investment.id) && benefit.benefitType === 'MATURITY',
      );
      for (const benefit of maturityBenefits) {
        if (benefit.status !== 'EXPECTED' || !this.isWithinDays(benefit.benefitDate, 90)) continue;
        upcomingMaturityRecordedCount += 1;
        if (investment.accountingTreatment === 'INSURANCE_SAVINGS') {
          upcomingMaturityFromInsuranceSavings += benefit.amount;
        } else {
          upcomingMaturity += benefit.amount;
        }
      }
      const maturityDate = investment.maturityDate;
      if (maturityDate && this.isWithinDays(maturityDate, 90) &&
        !maturityBenefits.some((benefit) =>
          new Date(benefit.benefitDate).toISOString().slice(0, 10) ===
          new Date(maturityDate).toISOString().slice(0, 10),
        )) {
        upcomingMaturityUnrecordedCount += 1;
      }
    }

    // KPI 4: Insurance Cover breakdown
    const insuranceCoverProtection = protectionExpenseRows
      .filter((investment) => investment.status === 'active')
      .reduce(
        (sum, investment) => sum + Number(investment.insuranceCover || 0),
        0,
      );

    const insuranceCoverSavings = insuranceSavingsRows
      .filter((investment) => investment.status === 'active')
      .reduce(
        (sum, investment) => sum + Number(investment.insuranceCover || 0),
        0,
      );

    const insuranceCover = insuranceCoverProtection + insuranceCoverSavings;

    // KPI 2: Total Contributions (INVESTMENT + INSURANCE_SAVINGS)
    const insuranceSavingsContribution = insuranceSavingsRows
      .filter((investment) => investment.status === 'active')
      .reduce((sum, investment) => sum + (investment.totalContributed ?? Number(investment.totalInvested ?? 0)), 0);

    const totalContributions = totalInvested + insuranceSavingsContribution;

    // KPI 2 Extended: Current value from INSURANCE_SAVINGS products
    const totalCurrentValueFromInsuranceSavings = insuranceSavingsRows
      .filter(
        (investment) =>
          investment.status === 'active' &&
          this.getValueSourceKey(investment) === 'snapshot' &&
          Number.isFinite(Number(investment.currentValue)),
      )
      .reduce((sum, investment) => sum + Number(investment.currentValue || 0), 0);

    // KPI 5: Protection Expense (PROTECTION_EXPENSE premiums)
    const protectionExpenseTotal = protectionExpenseRows
      .filter((investment) => investment.status === 'active')
      .reduce((sum, investment) => sum + Number(investment.totalInvested || 0), 0);

    return {
      totalInvestments: investments.length,
      totalContributions,
      totalInvested,
      totalCurrentValue,
      totalReturn,
      returnPercentage,
      totalCurrentValueFromInsuranceSavings,
      upcomingMaturity,
      upcomingMaturityFromInsuranceSavings,
      upcomingMaturityRecordedCount,
      upcomingMaturityUnrecordedCount,
      insuranceCover,
      insuranceCoverProtection,
      insuranceCoverSavings,
      insuranceSavingsContribution,
      protectionExpenseTotal,
      valueSourceSummary: this.buildValueSourceSummary(investments),
    };
  }

  private buildDetailShellResponse(
    investment: InvestmentLike,
    activePlan: ActivePlanLike | null,
    eventCount: number,
    snapshotCount: number,
    latestSnapshot: SnapshotLike | null,
    realizedMetrics?: {
      realizedAmount: number;
      realizedProfitLoss: number | null;
      realizedProfitLossPercentage: number | null;
    },
  ): InvestmentDetailResponseDto {
    return {
      id: investment.id,
      accountId: investment.accountId ?? null,
      assetTaxonomyId: investment.assetTaxonomyId ?? null,
      name: investment.name,
      assetType: investment.assetType ?? undefined,
      assetCategory: investment.assetCategory ?? undefined,
      institutionName: investment.institutionName ?? null,
      totalInvested: Number(investment.totalInvested || 0),
      currentValue: investment.currentValue ?? undefined,
      realizedAmount: realizedMetrics?.realizedAmount,
      realizedProfitLoss: realizedMetrics?.realizedProfitLoss,
      realizedProfitLossPercentage: realizedMetrics?.realizedProfitLossPercentage,
      startDate: this.toOptionalDateString(investment.startDate),
      status: investment.status,
      closedAt: this.toOptionalDateString(investment.closedAt),
      closingBenefitId: investment.closingBenefitId ?? null,
      maturityDate: this.toOptionalDateString(investment.maturityDate),
      currency: investment.currency ?? undefined,
      contributionMode: investment.contributionMode ?? undefined,
      currentValueSource: investment.currentValueSource ?? null,
      lastValuationAt: this.toOptionalDateString(investment.lastValuationAt),
      insuranceCover: investment.insuranceCover ?? undefined,
      referenceNumber: investment.referenceNumber ?? null,
      notes: investment.notes ?? null,
      activeContributionPlan: this.mapActiveContributionPlan(activePlan),
      eventCount,
      snapshotCount,
      latestSnapshot: this.mapLatestSnapshot(latestSnapshot),
      createdAt: this.toOptionalDateString(investment.createdAt) ?? undefined,
      updatedAt: this.toOptionalDateString(investment.updatedAt) ?? undefined,
    };
  }

  private async findAllWithInvestments(
    investments: InvestmentLike[],
    userId: number,
    plans: ActivePlanLike[],
  ): Promise<SummaryInvestment[]> {
    const plansByInvestmentId = new Map<string, ActivePlanLike[]>();
    const eventsByInvestmentId = new Map<string, EventLike[]>();
    const snapshotsByInvestmentId = new Map<string, SnapshotLike[]>();
    const benefitsByInvestmentId = new Map<string, InvestmentBenefitRecord[]>();
    if (investments.length > 0) {
      const eventGroups = await Promise.all(
        investments.map(async (investment) => {
          const investmentId = String(investment.id);
          const [events, snapshots, benefits] = await Promise.all([
            this.investmentEventsService.findAllByInvestment(investmentId),
            this.valuationSnapshotsService.findAllByInvestment(investmentId),
            this.investmentBenefitsService.findAllByInvestment(investmentId, userId),
          ]);
          return { investmentId, events, snapshots, benefits };
        }),
      );
      eventGroups.forEach(({ investmentId, events, snapshots, benefits }) => {
        eventsByInvestmentId.set(investmentId, events);
        snapshotsByInvestmentId.set(investmentId, snapshots);
        benefitsByInvestmentId.set(investmentId, benefits);
      });
    }

    plans.forEach((plan) => {
      const investmentId = String(plan.investmentId);
      const existingPlans = plansByInvestmentId.get(investmentId) ?? [];
      existingPlans.push(plan);
      plansByInvestmentId.set(investmentId, existingPlans);
    });

    const asOf = new Date();
    return investments.map((investment) => {
      const investmentEvents = (eventsByInvestmentId.get(String(investment.id)) ?? [])
        .filter((event) => event.eventDate && new Date(event.eventDate) <= asOf);
      const snapshots = snapshotsByInvestmentId.get(String(investment.id)) ?? [];
      return this.normalizeInvestmentSummary({
        ...this.resolvePortfolioInvestment(investment, investmentEvents, asOf,
          this.resolveCalculatedPosition(investment, snapshots, asOf, investmentEvents)),
        benefits: benefitsByInvestmentId.get(String(investment.id)) ?? [],
        activeContributionPlan: this.mapActiveContributionPlan(
          this.selectDisplayContributionPlan(plansByInvestmentId.get(String(investment.id)) ?? []),
        ),
      });
    });
  }

  async findPage(userId: number, query: InvestmentListQuery) {
    const result = await this.repository.findPage(userId, query);
    const investmentIds = result.items.map((investment) => investment.id);
    const plans = await this.contributionPlansService.findAllByInvestmentIds(investmentIds);
    const data = await this.findAllWithInvestments(result.items, userId, plans);

    return buildPage({ items: data, total: result.total }, query);
  }

  private isClosedInvestment(investment: InvestmentLike) {
    return String(investment?.status || '').trim().toLowerCase() === 'closed';
  }

  private resolvePortfolioInvestment(
    investment: SummaryInvestment,
    events: EventLike[],
    asOf: Date,
    position: InvestmentPosition,
  ) {
    const cashFlows = {
      totalContributed: position.flows.capital, totalReceived: position.flows.receipts,
      hasCapitalHistory: position.flows.hasCapitalHistory,
    };
    if (position.valuation.value == null) {
      throw new BadRequestException(`Investment ${investment.id}: valuation unavailable (${position.valuation.reasons.join(', ')}).`);
    }
    const valuation = {
      value: position.valuation.value,
      source: position.valuation.basis === 'SNAPSHOT' ? 'snapshot' as const : 'estimated' as const,
    };
    const profitLoss = position.profitLoss;
    const premiumsPaid = investment.accountingTreatment === 'INVESTMENT' ? undefined
      : investment.accountingTreatment === 'INSURANCE_SAVINGS' ? cashFlows.totalContributed
        : events.filter((event) => event.eventDate && new Date(event.eventDate) <= asOf && this.normalizeEventStatus(event.status) === 'CONFIRMED' &&
          (event.eventType === InvestmentEventType.PREMIUM || event.eventType === InvestmentEventType.CONTRIBUTION || event.eventType === InvestmentEventType.OPENING_BALANCE))
          .reduce((total, event) => total + Number(event.amount ?? 0), 0);
    return {
      ...investment,
      currentValue: valuation.value,
      currentValueSource: valuation.source,
      lastValuationAt: valuation.source === 'snapshot' ? position.valuation.snapshotDate ?? investment.lastValuationAt : null,
      totalContributed: cashFlows.totalContributed,
      totalReceived: cashFlows.totalReceived,
      gainLossAmount: profitLoss,
      gainLossPercentage: position.returnPercentage,
      premiumsPaid,
    };
  }

  private hasRecordedClosure(investment: InvestmentLike, events: EventLike[], asOf: Date) {
    const closedAt = investment.closedAt;
    if (!closedAt || closedAt > asOf || investment.closingBenefitId == null) return false;
    return events.some((event) =>
      event.linkedBenefitId === investment.closingBenefitId &&
      this.normalizeEventStatus(event.status) === 'CONFIRMED' &&
      event.eventDate && new Date(event.eventDate) <= closedAt &&
      (event.eventType === InvestmentEventType.BENEFIT_RECEIPT ||
        event.eventType === InvestmentEventType.WITHDRAWAL_PRINCIPAL),
    );
  }

  private getReportingMonthWindow(asOf: Date) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(asOf);
    const getPart = (type: Intl.DateTimeFormatPartTypes) => {
      const value = parts.find((part) => part.type === type)?.value;
      if (!value) throw new Error(`Unable to resolve reporting month ${type}`);
      return value;
    };
    const year = Number(getPart('year'));
    const month = Number(getPart('month'));
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;

    return {
      month: monthKey,
      startDate: new Date(Date.UTC(year, month - 1, 1)),
      endDate: new Date(Date.UTC(year, month, 0)),
    };
  }

  private toDateOnlyString(value: string | Date) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Recurring payment has an invalid due date');
    }
    return date.toISOString().slice(0, 10);
  }

  private async buildContributionScheduleProgress(
    investments: SummaryInvestment[],
    events: EventLike[],
    asOf: Date,
    plans?: Awaited<ReturnType<InvestmentContributionPlansService['findAllByUser']>>,
  ): Promise<InvestmentContributionScheduleProgress> {
    const window = this.getReportingMonthWindow(asOf);
    const nextMonthStart = new Date(Date.UTC(window.startDate.getUTCFullYear(), window.startDate.getUTCMonth() + 1, 1));
    const nextMonthEnd = new Date(Date.UTC(window.startDate.getUTCFullYear(), window.startDate.getUTCMonth() + 2, 0));
    const nextMonth = nextMonthStart.toISOString().slice(0, 7);
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(asOf);
    const activeInvestmentIds = investments
      .filter((investment) => String(investment.status).trim().toLowerCase() === 'active')
      .map((investment) => Number(investment.id));
    const scheduledOccurrences =
      await this.contributionPlansService.findScheduledOccurrencesByInvestmentIds(
        activeInvestmentIds,
        window.startDate,
        nextMonthEnd,
        plans,
      );
    const occurrenceKey = (planId: string | number, dueDate: string) =>
      `${String(planId)}:${dueDate}`;
    const occurrences = new Map<
      string,
      { investmentId?: string | number; planId?: string | number; dueDate: string; amount: number }
    >();

    for (const occurrence of scheduledOccurrences) {
      const amount = Number(occurrence.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new BadRequestException('Scheduled contribution amount must be a positive number');
      }
      occurrences.set(occurrenceKey(occurrence.planId, occurrence.dueDate), {
        investmentId: occurrence.investmentId,
        planId: occurrence.planId,
        dueDate: occurrence.dueDate,
        amount,
      });
    }

    const confirmedPayments = new Map<
      string,
      { investmentId?: string | number; planId: string | number; dueDate: string; amount: number; missingAmount: boolean }
    >();
    const skippedOccurrences = new Set<string>();

    for (const event of events) {
      if (
        event.recurringPlanId == null ||
        !event.dueDate ||
        (event.eventType !== InvestmentEventType.CONTRIBUTION &&
          event.eventType !== InvestmentEventType.PREMIUM)
      ) {
        continue;
      }

      const dueDate = this.toDateOnlyString(event.dueDate);
      if (dueDate > this.toDateOnlyString(nextMonthEnd)) {
        continue;
      }

      const key = occurrenceKey(event.recurringPlanId, dueDate);
      const status = this.normalizeEventStatus(event.status);
      if (status === 'CONFIRMED') {
        if (!event.eventDate || new Date(event.eventDate) > asOf) continue;
        const payment = confirmedPayments.get(key) ?? {
          investmentId: event.investmentId ?? undefined,
          planId: event.recurringPlanId,
          dueDate,
          amount: 0,
          missingAmount: false,
        };
        if (event.amount == null) {
          payment.missingAmount = true;
        } else {
          const amount = Number(event.amount);
          if (!Number.isFinite(amount) || amount < 0) {
            throw new BadRequestException('Recurring payment amount must be a non-negative number');
          }
          payment.amount += amount;
        }
        confirmedPayments.set(key, payment);
      } else if (status === 'SKIPPED' || status === 'CANCELLED') {
        skippedOccurrences.add(key);
      }
    }

    const nextMonthScheduledPayments: InvestmentContributionScheduleProgress['pendingPayments'] = [];
    let incompleteScheduledFunding = false;
    for (const [key, occurrence] of occurrences) {
      if (occurrence.dueDate < this.toDateOnlyString(nextMonthStart) || occurrence.dueDate > this.toDateOnlyString(nextMonthEnd)) continue;
      if (skippedOccurrences.has(key) && !confirmedPayments.has(key)) continue;
      if (occurrence.investmentId == null || occurrence.planId == null) {
        incompleteScheduledFunding = true;
        continue;
      }
      nextMonthScheduledPayments.push({
        investmentId: occurrence.investmentId,
        planId: occurrence.planId,
        dueDate: occurrence.dueDate,
        amount: occurrence.amount,
      });
    }
    const scheduledFunding = incompleteScheduledFunding ? null : nextMonthScheduledPayments.sort((left, right) => left.dueDate.localeCompare(right.dueDate));

    for (const [key, payment] of confirmedPayments) {
      if (!occurrences.has(key) && payment.dueDate >= this.toDateOnlyString(window.startDate)) {
        occurrences.set(key, {
          investmentId: payment.investmentId,
          planId: payment.planId,
          dueDate: payment.dueDate,
          amount: payment.amount,
        });
      }
    }

    let scheduled = 0;
    let paid = 0;
    let balance = 0;
    let arrears = 0;
    let overdue = 0;
    let upcoming = 0;
    let nextMonthCashNeeded = 0;
    let overpaid = 0;
    let hasMissingConfirmedAmount = false;
    let hasMissingNextMonthAmount = false;
    const pendingPayments: InvestmentContributionScheduleProgress['pendingPayments'] = [];
    const nextMonthPayments: InvestmentContributionScheduleProgress['nextMonthPayments'] = [];
    const currentPayments: InvestmentContributionScheduleProgress['currentPayments'] = [];
    for (const [key, occurrence] of occurrences) {
      const payment = confirmedPayments.get(key);
      if (skippedOccurrences.has(key) && !payment) continue;

      const remaining = Math.max(occurrence.amount - (payment?.amount ?? 0), 0);
      const missingAmount = payment?.missingAmount ?? false;
      if (occurrence.dueDate >= this.toDateOnlyString(nextMonthStart)) {
        hasMissingNextMonthAmount ||= missingAmount;
        nextMonthCashNeeded += remaining;
        if (remaining > 0 && !missingAmount && occurrence.investmentId != null && occurrence.planId != null) {
          nextMonthPayments.push({
            investmentId: occurrence.investmentId,
            planId: occurrence.planId,
            dueDate: occurrence.dueDate,
            amount: remaining,
          });
        }
      } else {
        if (occurrence.investmentId != null && occurrence.planId != null &&
          (occurrence.dueDate >= this.toDateOnlyString(window.startDate) || remaining > 0 || missingAmount)) {
          currentPayments.push({
            investmentId: occurrence.investmentId,
            planId: occurrence.planId,
            dueDate: occurrence.dueDate,
            amount: occurrence.amount,
            paidAmount: missingAmount ? null : payment?.amount ?? 0,
            remainingAmount: missingAmount ? null : remaining,
          });
        }
        if (remaining > 0 && !missingAmount && occurrence.investmentId != null && occurrence.planId != null) {
          pendingPayments.push({
            investmentId: occurrence.investmentId,
            planId: occurrence.planId,
            dueDate: occurrence.dueDate,
            amount: remaining,
          });
        }
        hasMissingConfirmedAmount ||= missingAmount;
        if (occurrence.dueDate < this.toDateOnlyString(window.startDate)) {
          arrears += remaining;
        } else {
          scheduled += occurrence.amount;
          paid += Math.min(payment?.amount ?? 0, occurrence.amount);
          overpaid += Math.max((payment?.amount ?? 0) - occurrence.amount, 0);
          balance += remaining;
          if (occurrence.dueDate < today) overdue += remaining;
          else upcoming += remaining;
        }
      }
    }

    if (hasMissingConfirmedAmount) {
      return {
        month: window.month,
        scheduled,
        paid: null,
        balance: null,
        overpaid: null,
        quality: 'incomplete',
        arrears: null,
        overdue: null,
        upcoming: null,
        cashNeeded: null,
        nextMonth,
        nextMonthCashNeeded: hasMissingNextMonthAmount ? null : nextMonthCashNeeded,
        nextMonthScheduledPayments: scheduledFunding,
        pendingPayments: [],
        currentPayments: currentPayments.sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
        nextMonthPayments: hasMissingNextMonthAmount ? [] : nextMonthPayments.sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
      };
    }

    return {
      month: window.month,
      scheduled,
      paid,
      balance,
      overpaid,
      quality: 'complete',
      arrears,
      overdue,
      upcoming,
      cashNeeded: balance + arrears,
      nextMonth,
      nextMonthCashNeeded: hasMissingNextMonthAmount ? null : nextMonthCashNeeded,
      nextMonthScheduledPayments: scheduledFunding,
      pendingPayments: pendingPayments.sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
      currentPayments: currentPayments.sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
      nextMonthPayments: hasMissingNextMonthAmount ? [] : nextMonthPayments.sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    };
  }

  async loadReportingFacts(userId: number, asOf = new Date(), resolvePosition = this.createPositionResolver(asOf)) {
    const [recordedInvestments, benefits, plans] = await Promise.all([
      this.repository.findAll(userId),
      this.investmentBenefitsService.findAll(userId),
      this.contributionPlansService.findAllByUser(userId),
    ]);
    const allFacts = await this.analyticsEngine.loadFacts(userId, recordedInvestments);
    const plansByInvestmentId = new Map<string, ActivePlanLike[]>();
    for (const plan of plans) {
      const key = String(plan.investmentId);
      const investmentPlans = plansByInvestmentId.get(key) ?? [];
      investmentPlans.push(plan);
      plansByInvestmentId.set(key, investmentPlans);
    }
    const allInvestments = recordedInvestments.map((investment) => {
      const events = allFacts.events.filter((event) => String(event.investmentId) === String(investment.id));
      const snapshots = allFacts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
      return {
        ...this.resolvePortfolioInvestment(investment, events, asOf,
          resolvePosition(investment, snapshots, asOf, events)),
        activeContributionPlan: this.mapActiveContributionPlan(
          this.selectDisplayContributionPlan(plansByInvestmentId.get(String(investment.id)) ?? []),
        ),
      };
    });
    return { recordedInvestments, benefits, plans, allFacts, allInvestments };
  }

  private resolveCalculatedPosition(
    investment: SummaryInvestment, snapshots: SnapshotLike[], date: Date, events: EventLike[],
  ): InvestmentPosition {
    return this.calculationEngine.resolvePosition({
        holding: {
          accountingTreatment: investment.accountingTreatment,
          status: investment.status,
          closedAt: investment.closedAt,
          settlementVerified: this.hasRecordedClosure(investment, events, date),
          legacyNetInvested: investment.startDate && new Date(investment.startDate) <= date
            ? Number(investment.totalInvested ?? 0) : 0,
        },
        snapshots, events,
      }, date);
  }

  createPositionResolver(asOf: Date): InvestmentPositionResolver {
    return (investment, snapshots, date, events) =>
      this.resolveCalculatedPosition(investment, snapshots, new Date(Math.min(date.getTime(), asOf.getTime())), events);
  }

  async getDashboardAnalytics(userId: number): Promise<unknown> {
    const asOf = new Date();
    const resolvePosition = this.createPositionResolver(asOf);
    const { benefits, plans, allFacts, allInvestments } = await this.loadReportingFacts(userId, asOf, resolvePosition);
    const investments = allInvestments.filter(
      (investment) => !this.isClosedInvestment(investment),
    );
    const currencies = new Set(allInvestments
      .filter((investment) => !this.isClosedInvestment(investment) || investment.accountingTreatment !== 'PROTECTION_EXPENSE')
      .map((investment) => investment.currency.toUpperCase()));
    if (currencies.size > 1) {
      throw new BadRequestException('Portfolio analytics cannot aggregate different currencies without an exchange-rate policy. Holdings remain available separately.');
    }
    const activeIds = new Set(investments.map((investment) => String(investment.id)));
    const facts = {
      investments,
      events: allFacts.events.filter((event) => activeIds.has(String(event.investmentId))),
      snapshots: allFacts.snapshots.filter((snapshot) => activeIds.has(String(snapshot.investmentId))),
    };
    const query = {
      range: 'ALL' as const,
      granularity: 'YEAR' as const,
      calendar: 'FISCAL' as const,
      fiscalYearStartMonth: 3,
    };
    const [points, monthlyPoints, contributionSchedule] = await Promise.all([
      this.analyticsEngine.calculate(query, facts, resolvePosition),
      this.analyticsEngine.calculate({ ...query, granularity: 'MONTH', includeCapitalAdditions: true }, facts, resolvePosition),
      this.buildContributionScheduleProgress(investments, facts.events, asOf, plans),
    ]);
    const snapshots = facts.snapshots;
    const snapshotsByInvestment = this.buildSnapshotsByInvestment(snapshots);
    const records = investments.map((investment) =>
      this.buildResolvedAnalyticsRecord(
        investment,
        snapshotsByInvestment.get(String(investment.id)) ?? [],
        facts.events.filter((event) => String(event.investmentId) === String(investment.id)),
      ),
    );
    const valuedRecords = records.filter((record) => record.accountingTreatment !== 'PROTECTION_EXPENSE');
    const categoryPerformance = this.buildCategoryPerformanceRows(valuedRecords, resolvePosition);
    const categorySubPerformance = this.buildCategorySubPerformanceRows(valuedRecords, resolvePosition);
    const lifetimePerformance = this.buildLifetimePerformance(allInvestments, allFacts.events, asOf);
    const benefitsByInvestmentId = new Map<string, InvestmentBenefitRecord[]>();
    for (const benefit of benefits) {
      const key = String(benefit.investmentId);
      const records = benefitsByInvestmentId.get(key) ?? [];
      records.push(benefit);
      benefitsByInvestmentId.set(key, records);
    }
    const widgetInvestments = investments.map((investment) => this.normalizeInvestmentSummary({
      ...investment,
      benefits: benefitsByInvestmentId.get(String(investment.id)) ?? [],
    }));
    const paymentInvestmentIds = new Set([
      ...contributionSchedule.pendingPayments,
      ...contributionSchedule.currentPayments,
      ...contributionSchedule.nextMonthPayments,
    ].map((payment) => String(payment.investmentId)));
    const byKey = points.reduce<Record<string, typeof points[number]>>((result, point) => {
      result[point.period.key] = point;
      return result;
    }, {});

    return {
      lifetimePerformance,
      responseContext: {
        generatedAt: new Date().toISOString(),
        calculationVersion: '2',
        currency: lifetimePerformance?.currency ?? investments[0]?.currency ?? 'INR',
        timezone: 'Asia/Kolkata',
        calendar: 'fiscal',
        fiscalYearStartMonth: 4,
        availableFrom: points[0]?.period.startDate.toISOString().slice(0, 10) ?? null,
        availableTo: new Date().toISOString().slice(0, 10),
      },
      widgets: {
        portfolioGrowth: {
          order: monthlyPoints.map((point) => point.period.key),
          byKey: Object.fromEntries(monthlyPoints.map(({ capitalAdditions, ...point }) => [point.period.key, point])),
        },
        wealthGrowthBreakdown: this.analyticsEngine.calculateWealthGrowth(allFacts, asOf, resolvePosition),
        capitalDeployment: {
          order: points.map((point) => point.period.key),
          byKey,
          monthlyByYear: Object.fromEntries(points.map((point) => [point.period.label, monthlyPoints.filter((month) => month.period.startDate >= point.period.startDate && month.period.startDate <= point.period.endDate)])),
        },
        assetTypePerformance: {
          rows: categoryPerformance,
          categoryRows: categorySubPerformance,
          holdings: widgetInvestments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE'),
        },
        insurancePosition: {
          policies: widgetInvestments.filter((investment) => investment.status === 'active' &&
            (investment.accountingTreatment === 'INSURANCE_SAVINGS' || investment.accountingTreatment === 'PROTECTION_EXPENSE' ||
              investment.assetType.toUpperCase() === 'INSURANCE')),
        },
        maturityBenefitOutlook: { investments: widgetInvestments },
        contributionSchedule: {
          ...contributionSchedule,
          investments: widgetInvestments.filter((investment) => paymentInvestmentIds.has(String(investment.id))),
        },
      },
    };
  }

  async calculateDashboardPosition(
    reporting: Awaited<ReturnType<InvestmentsService['loadReportingFacts']>>,
    asOf: Date,
  ) {
    const { allInvestments, allFacts, benefits } = reporting;
    const investments = allInvestments.filter((investment) => !this.isClosedInvestment(investment));
    const records = investments.map((investment) => this.buildResolvedAnalyticsRecord(
      investment,
      allFacts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id)),
      allFacts.events.filter((event) => String(event.investmentId) === String(investment.id)),
    ));
    const currencies = new Set(allInvestments.filter((investment) =>
      investment.accountingTreatment !== 'PROTECTION_EXPENSE').map((investment) => investment.currency.toUpperCase()));
    const compatibleCurrency = currencies.size <= 1;
    const scheduleCurrencies = new Set(investments.filter((investment) =>
      investment.status === 'active').map((investment) => investment.currency.toUpperCase()));
    return {
      compatibleCurrency,
      compatibleScheduleCurrency: scheduleCurrencies.size <= 1,
      scheduleCurrency: scheduleCurrencies.size === 1 ? [...scheduleCurrencies][0] : undefined,
      currency: currencies.size === 1 ? [...currencies][0] : undefined,
      lifetime: compatibleCurrency ? this.buildLifetimePerformance(allInvestments, allFacts.events, asOf) : null,
      estimatedCount: allInvestments.filter((investment) => !this.isClosedInvestment(investment) &&
        investment.accountingTreatment !== 'PROTECTION_EXPENSE' && investment.currentValueSource !== 'snapshot').length,
      retirementBucket: compatibleCurrency ? this.buildCategoryPerformanceRows(records.filter((record) =>
        record.accountingTreatment !== 'PROTECTION_EXPENSE'), this.createPositionResolver(asOf)).find((row) => row.key.toUpperCase() === 'RETIREMENT') : undefined,
      schedule: await this.buildContributionScheduleProgress(investments, allFacts.events, asOf, reporting.plans),
      maturity: compatibleCurrency ? this.buildDashboardSummary(investments, records, benefits) : null,
    };
  }

  private buildLifetimePerformance(
    investments: Array<SummaryInvestment & { totalContributed: number; totalReceived: number; gainLossAmount: number | null }>,
    events: EventLike[],
    asOf: Date,
  ) {
    const group = investments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    if (group.length === 0) return null;
    let totalContributed = 0;
    let totalReceived = 0;
    let currentValue = 0;
    const unresolvedInvestmentIds: number[] = [];
    for (const investment of group) {
      const investmentEvents = events.filter((event) => String(event.investmentId) === String(investment.id));
      if (investment.startDate && new Date(investment.startDate) > asOf && !investmentEvents.some((event) =>
        String(event.status).toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate) <= asOf)) continue;
      totalContributed += investment.totalContributed;
      totalReceived += investment.totalReceived;
      currentValue += investment.currentValue;
      if (investment.gainLossAmount == null) {
        unresolvedInvestmentIds.push(investment.id);
      }
    }
    const profitLoss = unresolvedInvestmentIds.length > 0 ? null
      : currentValue + totalReceived - totalContributed;
    return {
      currency: group[0].currency.toUpperCase(),
      scope: 'recorded_history' as const,
      historyQuality: 'partial' as const,
      investmentCount: group.length,
      closedInvestmentCount: group.filter((investment) => this.isClosedInvestment(investment)).length,
      totalContributed,
      totalReceived,
      currentValue,
      profitLoss,
      returnPercentage: profitLoss != null && totalContributed > 0 ? profitLoss / totalContributed * 100 : null,
      unresolvedInvestmentIds,
    };
  }

  async findDetailShell(id: number, userId: number, _portfolioValuation = false): Promise<InvestmentDetailResponseDto | null> {
    const investment = await this.repository.findOne(id, userId);
    if (!investment) return null;

    const [plans, investmentEvents, valuationSnapshots] = await Promise.all([
      this.contributionPlansService.findAllByInvestment(String(investment.id)),
      this.investmentEventsService.findAllByInvestment(String(investment.id)),
      this.valuationSnapshotsService.findAllByInvestment(String(investment.id)),
    ]);

    const activePlan = this.selectDisplayContributionPlan(plans);
    const latestSnapshot = this.getLatestSnapshot(valuationSnapshots);
    const asOf = new Date();
    const calculated = this.resolveCalculatedPosition(investment, valuationSnapshots, asOf, investmentEvents);
    const position = this.resolvePortfolioInvestment(investment, investmentEvents, asOf, calculated);
    const realizedMetrics = {
      realizedAmount: calculated.flows.receipts,
      realizedProfitLoss: calculated.profitLoss,
      realizedProfitLossPercentage: calculated.returnPercentage,
    };

    const detail = this.buildDetailShellResponse(
      position,
      activePlan,
      investmentEvents.length,
      valuationSnapshots.length,
      latestSnapshot,
      String(investment.status || '').trim().toLowerCase() === 'closed'
        ? realizedMetrics
        : undefined,
    );
    return {
      ...detail,
      currentValue: position.currentValue,
      currentValueSource: position.currentValueSource,
      lastValuationAt: this.toOptionalDateString(position.lastValuationAt),
      totalContributed: position.totalContributed,
      totalReceived: position.totalReceived,
      gainLossAmount: position.gainLossAmount,
      gainLossPercentage: position.gainLossPercentage,
      premiumsPaid: position.premiumsPaid,
    };
  }

  async getPerformance(id: number, userId: number, _portfolioValuation = false): Promise<InvestmentPerformanceResponseDto | null> {
    const investment = await this.repository.findOne(id, userId);
    if (!investment) return null;

    const investmentEvents = await this.investmentEventsService.findAllByInvestment(String(investment.id));
    const valuationSnapshots = await this.valuationSnapshotsService.findAllByInvestment(String(investment.id));

    if (investment.accountingTreatment === 'PROTECTION_EXPENSE') {
      return { investmentId: investment.id, performanceHistorySource: null, performanceHistory: [] };
    }
    const asOf = new Date();
    const dates = [...new Set([
      ...investmentEvents.filter((event) => this.normalizeEventStatus(event.status) === 'CONFIRMED' && event.eventDate && new Date(event.eventDate) <= asOf)
        .map((event) => new Date(event.eventDate).toISOString()),
      ...valuationSnapshots.filter((snapshot) => snapshot.snapshotDate && new Date(snapshot.snapshotDate) <= asOf &&
        snapshot.marketValue != null && Number.isFinite(Number(snapshot.marketValue)) && Number(snapshot.marketValue) >= 0)
        .map((snapshot) => new Date(snapshot.snapshotDate).toISOString()),
    ])].sort();
    const performanceHistory = dates.map((date) => {
      const pointDate = new Date(date);
      const position = this.resolveCalculatedPosition(investment, valuationSnapshots, pointDate, investmentEvents);
      if (position.valuation.value == null) {
        throw new BadRequestException(`Investment ${investment.id}: history valuation unavailable at ${date} (${position.valuation.reasons.join(', ')}).`);
      }
      return {
        date,
        currentValue: position.valuation.value,
        investedValue: position.flows.capital,
        gainLossValue: position.profitLoss,
        gainLossPercentage: position.returnPercentage,
        source: position.valuation.basis === 'SNAPSHOT' ? 'snapshot' : 'estimated',
        eventType: null,
      };
    });
    return { investmentId: investment.id, performanceHistorySource: dates.length ? 'investment_event' : null, performanceHistory };
  }

  async findOne(id: number, userId: number): Promise<InvestmentDetailResponseDto | null> {
    return this.findDetailShell(id, userId);
  }

  async update(id: number, updateInvestmentDto: UpdateInvestmentDto, userId: number) {
    return this.workflows.run(async (session) => {
      const transaction = session.databaseTransaction;
      const existingInvestment = await session.findInvestment(id, userId);
      if (!existingInvestment) {
        return null;
      }

      if (String(existingInvestment.status || '').trim().toLowerCase() === 'closed') {
        throw new BadRequestException('Closed investments cannot be modified.');
      }

      if (
        updateInvestmentDto.status?.toLowerCase() === 'closed' &&
        String(existingInvestment.status || '').toLowerCase() !== 'closed'
      ) {
        throw new BadRequestException(
          'Investments must be closed through benefit realization so settlement and cash movement are recorded.',
        );
      }

      await this.assertInvestmentCrudRules({
        ...existingInvestment,
        ...updateInvestmentDto,
      }, userId, session);

      await this.assertTaxonomyOwnership(
        updateInvestmentDto.assetTaxonomyId ?? existingInvestment.assetTaxonomyId,
        userId,
      );

      const financialFields = ['totalInvested', 'currentValue', 'currentValueSource', 'lastValuationAt', 'currency'] as const;
      if (financialFields.some((field) => updateInvestmentDto[field] !== undefined && updateInvestmentDto[field] !== existingInvestment[field])) {
        throw new BadRequestException('Change principal through investment activity and valuation through snapshots. Investment currency cannot be changed.');
      }
      if (updateInvestmentDto.expectedBenefits !== undefined) {
        throw new BadRequestException('Manage existing investment benefits through the benefits endpoints.');
      }
      const updated = await this.repository.update(id, updateInvestmentDto, userId, transaction);

      if (updateInvestmentDto.recurringPlanUpdate) {
        const plan = await session.findPlan(updateInvestmentDto.recurringPlanId ?? -1, id);
        if (!plan) throw new BadRequestException('Recurring plan does not belong to this investment.');
        if (updateInvestmentDto.recurringPlanUpdate.investmentId != null && Number(updateInvestmentDto.recurringPlanUpdate.investmentId) !== id) {
          throw new BadRequestException('Recurring plans cannot be reassigned through investment edits.');
        }
        await this.contributionPlansService.update(String(plan.id), updateInvestmentDto.recurringPlanUpdate, userId, transaction);
      } else if (updateInvestmentDto.recurringPlan) {
        await this.contributionPlansService.confirmRecurringPlan(String(id), updateInvestmentDto.recurringPlan, userId, transaction);
      }

      if (
        updateInvestmentDto.status &&
        updateInvestmentDto.status.toLowerCase() !== String(existingInvestment.status || '').toLowerCase() &&
        ['matured', 'closed'].includes(updateInvestmentDto.status.toLowerCase())
      ) {
        const activePlans = await this.contributionPlansService.findAllByInvestment(String(id));
        for (const plan of activePlans) {
          if (String(plan.status || '').toLowerCase() === 'active') {
            await this.contributionPlansService.update(
              String(plan.id),
              { status: 'paused' },
              userId,
              transaction,
            );
          }
        }
      }

      return updated;
    });
  }

  async remove(id: number, userId: number) {
    const existingInvestment = await this.repository.findOne(id, userId);
    if (!existingInvestment) {
      return null;
    }
    if (String(existingInvestment.status || '').trim().toLowerCase() === 'closed') {
      throw new BadRequestException('Closed investments cannot be modified.');
    }
    const events = await this.investmentEventsService.findAllByInvestment(String(id));
    if (events.some((event) => this.normalizeEventStatus(event.status) === 'CONFIRMED')) {
      throw new BadRequestException('Investments with confirmed financial activity cannot be deleted. Correct the activity through its workflow or close the investment after settlement.');
    }
    return this.repository.delete(id, userId);
  }
}