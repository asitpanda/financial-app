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
  TimeSeriesPoint,
  AccountingTreatment,
} from './investment.types';
import { UpdateInvestmentDto } from './dto/update-investment.dto';
import { InvestmentRepository } from './repositories/investment.repository';
import { AssetTaxonomyRepository } from '../investment-asset-taxonomy/repositories/asset-taxonomy.repository';
import { FinancialWorkflowRepository } from '../financial-workflows/financial-workflow.repository';
import type { FinancialWorkflowSession } from '../financial-workflows/financial-workflow.port';
import { AnalyticsEngineService } from './analytics/analytics-engine.service';
import { resolveInvestmentCashTotals, summarizeInvestmentCashFlows } from './investment-cash-flow';
import { buildPage } from '../common/listing/listing.utils';
import type { InvestmentListQuery } from './investment.types';
import { InvestmentBenefitsService } from '../investment-benefits/investment-benefits.service';
import type { InvestmentBenefitRecord } from '../investment-benefits/investment-benefit.types';
import { FinancialAccountsService } from '../financial-accounts/financial-accounts.service';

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
    private readonly financialAccountsService: FinancialAccountsService,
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

  private readonly monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  private readonly fiscalYearStartMonth = 3;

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

  private formatMonthYear(value: Date) {
    return `${this.monthNames[value.getMonth()]} ${value.getFullYear()}`;
  }

  private getFiscalYearLabel(value: Date) {
    const year = value.getFullYear();
    const fiscalStartYear = value.getMonth() >= this.fiscalYearStartMonth ? year : year - 1;
    return `FY ${fiscalStartYear}-${String(fiscalStartYear + 1).slice(-2)}`;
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

  private resolveInvestmentValueAtDate(
    investment: SummaryInvestment,
    snapshots: SnapshotLike[] = [],
    pointDate: Date,
    events: EventLike[] = [],
  ) {
    return this.analyticsEngine.resolveInvestmentValueAtDate(investment, snapshots, pointDate, events);
  }

  private buildResolvedAnalyticsRecord(
    investment: SummaryInvestment,
    snapshots: SnapshotLike[] = [],
    events?: EventLike[],
  ): ResolvedAnalyticsRecord {
    const currentValue = this.getEffectiveCurrentValue(investment);
    const investedAmount = investment.totalContributed ?? Number(investment.totalInvested ?? 0);

    return {
      id: investment.id,
      investment,
      category: this.getCategoryKey(investment),
      accountingTreatment: investment.accountingTreatment ?? 'INVESTMENT',
      investedAmount,
      currentValue,
      returnAmount: currentValue + (investment.totalReceived ?? 0) - investedAmount,
      timelineStartDate: this.getTimelineStartDate(investment, snapshots),
      snapshots,
      events,
    };
  }

  private buildPortfolioGrowthData(records: ResolvedAnalyticsRecord[]) {
    const datedRecords = records.filter((record) => record.timelineStartDate instanceof Date);

    if (datedRecords.length === 0) {
      return [];
    }

    const earliestStart = datedRecords.reduce(
      (earliest, entry) =>
        entry.timelineStartDate.getTime() < earliest.getTime()
          ? entry.timelineStartDate
          : earliest,
      datedRecords[0].timelineStartDate,
    );
    const today = new Date();
    const currentMonth = this.startOfMonth(today);
    const monthCount = this.diffMonths(currentMonth, earliestStart);

    return Array.from({ length: monthCount + 1 }, (_, monthOffset) => {
      const monthStart = this.addMonths(earliestStart, monthOffset);
      const monthEnd = this.endOfMonth(monthStart);
      const pointDate = monthEnd.getTime() > today.getTime() ? today : monthEnd;

      const point = datedRecords.reduce(
        (acc, entry) => {
          if (entry.timelineStartDate.getTime() > pointDate.getTime()) {
            return acc;
          }

          const resolvedValue = this.analyticsEngine.resolveInvestmentValueAtDate(
            entry.investment,
            entry.snapshots,
            pointDate,
          );

          acc.investedToDate += entry.investedAmount;
          acc.currentValueToDate += resolvedValue.value;

          if (resolvedValue.source === 'snapshot') {
            acc.snapshotBackedValue += resolvedValue.value;
          } else if (resolvedValue.source === 'estimated') {
            acc.estimatedValue += resolvedValue.value;
          } else {
            acc.investedOnlyValue += resolvedValue.value;
          }

          return acc;
        },
        {
          label: this.formatMonthYear(monthStart),
          investedToDate: 0,
          currentValueToDate: 0,
          returnToDate: 0,
          snapshotBackedValue: 0,
          estimatedValue: 0,
          investedOnlyValue: 0,
        },
      );

      point.returnToDate = point.currentValueToDate - point.investedToDate;
      return point;
    });
  }

  private buildYearlyTimeSeriesData(records: ResolvedAnalyticsRecord[]) {
    const yearGroups: Record<string, TimeSeriesPoint> = {};

    records.forEach((record) => {
      const startDate = record.timelineStartDate;
      if (!(startDate instanceof Date)) return;

      const fiscalYearLabel = this.getFiscalYearLabel(startDate);

      if (!yearGroups[fiscalYearLabel]) {
        yearGroups[fiscalYearLabel] = {
          label: fiscalYearLabel,
          invested: 0,
          return: 0,
          investedBreakdown: {},
          returnBreakdown: {},
        };
      }

      yearGroups[fiscalYearLabel].invested += record.investedAmount;
      yearGroups[fiscalYearLabel].return += record.returnAmount;
      yearGroups[fiscalYearLabel].investedBreakdown[record.category] =
        (yearGroups[fiscalYearLabel].investedBreakdown[record.category] || 0) +
        record.investedAmount;
      yearGroups[fiscalYearLabel].returnBreakdown[record.category] =
        (yearGroups[fiscalYearLabel].returnBreakdown[record.category] || 0) +
        record.returnAmount;
    });

    return Object.values(yearGroups).sort((left, right) => {
      const leftYear = Number(String(left.label).split(' ')[1]?.split('-')[0] || 0);
      const rightYear = Number(String(right.label).split(' ')[1]?.split('-')[0] || 0);
      return leftYear - rightYear;
    });
  }

  private buildMonthlyTimeSeriesData(records: ResolvedAnalyticsRecord[], selectedYearForDrill: string) {
    const yearMatch = selectedYearForDrill.match(/FY (\d+)-(\d+)/);
    if (!yearMatch) {
      return [];
    }

    const startYear = Number(yearMatch[1]);
    const monthGroups: Record<string, TimeSeriesPoint> = {};

    for (let index = 0; index < 12; index += 1) {
      const actualMonth = (this.fiscalYearStartMonth + index) % 12;
      const actualYear = startYear + Math.floor((this.fiscalYearStartMonth + index) / 12);
      const monthKey = `${this.monthNames[actualMonth]} ${actualYear}`;

      monthGroups[monthKey] = {
        label: monthKey,
        invested: 0,
        return: 0,
        investedBreakdown: {},
        returnBreakdown: {},
      };
    }

    records.forEach((record) => {
      const startDate = record.timelineStartDate;
      if (!(startDate instanceof Date)) return;

      const fiscalStartYear =
        startDate.getMonth() >= this.fiscalYearStartMonth
          ? startDate.getFullYear()
          : startDate.getFullYear() - 1;

      if (fiscalStartYear !== startYear) return;

      const monthKey = `${this.monthNames[startDate.getMonth()]} ${startDate.getFullYear()}`;
      if (!monthGroups[monthKey]) return;

      monthGroups[monthKey].invested += record.investedAmount;
      monthGroups[monthKey].return += record.returnAmount;
      monthGroups[monthKey].investedBreakdown[record.category] =
        (monthGroups[monthKey].investedBreakdown[record.category] || 0) +
        record.investedAmount;
      monthGroups[monthKey].returnBreakdown[record.category] =
        (monthGroups[monthKey].returnBreakdown[record.category] || 0) +
        record.returnAmount;
    });

    return Object.values(monthGroups).filter(
      (monthGroup) => monthGroup.invested > 0 || monthGroup.return !== 0,
    );
  }

  private buildCategoryPerformanceRows(records: ResolvedAnalyticsRecord[]) {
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
        const returnAmount = items.reduce((sum, item) => sum + item.returnAmount, 0);
        const returnPercentage = invested > 0 ? (returnAmount / invested) * 100 : 0;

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
            items.reduce(
              (sum, item) =>
                item.timelineStartDate.getTime() > pointDate.getTime()
                  ? sum
                  : sum + (item.events ? this.analyticsEngine.resolveInvestmentPortfolioValue(
                      item.investment, item.snapshots, pointDate, item.events,
                    ) : this.analyticsEngine.resolveInvestmentValueAtDate(
                      item.investment,
                      item.snapshots,
                      pointDate,
                    )).value,
              0,
            ),
          ),
        };
      })
      .sort((left, right) => right.currentValue - left.currentValue);
  }

  private getEffectiveCurrentValue(investment: InvestmentLike) {
    const currentValue = Number(investment?.currentValue ?? Number.NaN);
    if (Number.isFinite(currentValue)) {
      return currentValue;
    }

    // Only INVESTMENT-treatment products fall back to cost basis; insurance products must not get a manufactured value.
    if ((investment?.accountingTreatment ?? 'INVESTMENT') !== 'INVESTMENT') {
      return Number.isFinite(currentValue) ? currentValue : 0;
    }

    return Number(investment?.totalInvested || 0);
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

  private compareDescByDate(
    left: string | Date | null | undefined,
    right: string | Date | null | undefined,
  ) {
    return new Date(right || 0).getTime() - new Date(left || 0).getTime();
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

  private mapInvestmentSummaryItem(investment: InvestmentLike): SummaryInvestment {
    return {
      ...investment,
      currentValue: this.getEffectiveCurrentValue(investment),
      currentValueSource: this.getValueSourceKey(investment),
      categoryKey: this.getCategoryKey(investment),
    };
  }

  private normalizeDashboardInvestment(investment: SummaryInvestment): SummaryInvestment {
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

  private async getSummaryInvestments(userId: number): Promise<SummaryInvestment[]> {
    const investments = await this.repository.findAllForPortfolio(userId);
    const plans = await this.contributionPlansService.findAllByInvestmentIds(
      investments.map((investment) => investment.id),
    );
    return this.findAllWithInvestments(investments, userId, plans);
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

  private buildPerformanceHistoryFromSnapshots(
    investment: InvestmentLike,
    snapshots: SnapshotLike[] = [],
    events: EventLike[] = [],
  ) {
    if (!Array.isArray(snapshots) || snapshots.length === 0) {
      return [];
    }

    const asOf = new Date();
    const confirmedEvents = events
      .filter(
        (event) =>
          this.normalizeEventStatus(event?.status) === 'CONFIRMED' &&
          event.eventDate && new Date(event.eventDate) <= asOf,
      )
      .sort(
        (left, right) =>
          new Date(left.eventDate || left.dueDate || 0).getTime() -
          new Date(right.eventDate || right.dueDate || 0).getTime(),
      );
    let eventIndex = 0;
    const capitalTotals = resolveInvestmentCashTotals(
      confirmedEvents, investment.accountingTreatment, Number(investment.totalInvested ?? 0), asOf,
    );
    let investedValue = capitalTotals.hasCapitalHistory ? 0 : capitalTotals.totalContributed;
    let receivedValue = 0;

    return [...snapshots]
      .filter((snapshot) => snapshot.snapshotDate && new Date(snapshot.snapshotDate) <= asOf &&
        investment.accountingTreatment !== 'PROTECTION_EXPENSE')
      .sort(
        (left, right) =>
          new Date(left.snapshotDate).getTime() -
          new Date(right.snapshotDate).getTime(),
      )
      .reduce<InvestmentPerformanceResponseDto['performanceHistory']>((history, snapshot) => {
        const date = this.toOptionalDateString(snapshot.snapshotDate);
        if (!date) {
          return history;
        }

        const snapshotEnd = new Date(date);
        snapshotEnd.setUTCHours(23, 59, 59, 999);
        const snapshotTime = Math.min(snapshotEnd.getTime(), asOf.getTime());
        while (eventIndex < confirmedEvents.length) {
          const event = confirmedEvents[eventIndex];
          const eventTime = new Date(event.eventDate || event.dueDate || 0).getTime();
          if (!Number.isFinite(eventTime) || eventTime > snapshotTime) {
            break;
          }

          const cashFlows = summarizeInvestmentCashFlows([event], investment.accountingTreatment);
          investedValue += cashFlows.totalContributed;
          receivedValue += cashFlows.totalReceived;
          eventIndex += 1;
        }

        const currentValue = Number(snapshot.marketValue ?? 0);
        const gainLossValue = currentValue + receivedValue - investedValue;
        const gainLossPercentage =
          investedValue > 0 ? (gainLossValue / investedValue) * 100 : 0;

        history.push({
          date,
          currentValue,
          investedValue,
          gainLossValue,
          gainLossPercentage,
          source: 'valuation_snapshot',
        });

        return history;
      }, []);
  }

  private normalizeEventStatus(value: unknown) {
    return String(value || '').trim().toUpperCase();
  }

  private buildPerformanceHistoryFromEvents(investment: InvestmentLike, events: EventLike[] = []) {
    if (investment.accountingTreatment !== 'INVESTMENT') return [];
    const asOf = new Date();
    const confirmedEvents = events
      .filter(
        (event) => this.normalizeEventStatus(event?.status) === 'CONFIRMED' &&
          event.eventDate && new Date(event.eventDate) <= asOf,
      )
      .sort(
        (left, right) =>
          new Date(left.eventDate || left.dueDate || 0).getTime() -
          new Date(right.eventDate || right.dueDate || 0).getTime(),
      );

    if (confirmedEvents.length === 0) {
      return [];
    }

    const capitalTotals = resolveInvestmentCashTotals(
      confirmedEvents, investment.accountingTreatment, Number(investment.totalInvested ?? 0), asOf,
    );
    let investedValue = capitalTotals.hasCapitalHistory ? 0 : capitalTotals.totalContributed;
    let receivedValue = 0;
    let retainedIncome = 0;

    return confirmedEvents.reduce((history, event) => {
      const eventDate = event.eventDate;
      const eventDateString = this.toOptionalDateString(eventDate);

      if (!eventDateString) {
        return history;
      }

      const cashFlows = summarizeInvestmentCashFlows([event], investment.accountingTreatment);
      investedValue += cashFlows.totalContributed;
      receivedValue += cashFlows.totalReceived;
      retainedIncome += cashFlows.retainedIncome;
      const currentValue = Math.max(0, investedValue - receivedValue + retainedIncome);

      const gainLossValue = currentValue + receivedValue - investedValue;
      const gainLossPercentage =
        investedValue > 0 ? (gainLossValue / investedValue) * 100 : 0;

      history.push({
        date: eventDateString,
        currentValue,
        investedValue,
        gainLossValue,
        gainLossPercentage,
        source: 'investment_event',
        eventType: event?.eventType ?? null,
      });

      return history;
    }, [] as InvestmentPerformanceResponseDto['performanceHistory']);
  }

  private hydrateInvestmentWithDerivedEventValuation<T extends InvestmentLike>(
    investment: T,
    events: EventLike[] = [],
  ): T {
    if (String(investment?.status || '').trim().toLowerCase() === 'closed') {
      return {
        ...investment,
        currentValue: 0,
        currentValueSource: investment.currentValueSource ?? 'manual',
      };
    }

    const storedCurrentValue = Number(investment?.currentValue ?? Number.NaN);
    const derivedValuation = this.analyticsEngine.deriveEventValuation(events, investment?.accountingTreatment);
    const hasStoredCurrentValue = Number.isFinite(storedCurrentValue);
    const shouldKeepStoredValue = hasStoredCurrentValue;

    if (shouldKeepStoredValue || !derivedValuation) {
      return investment;
    }

    return {
      ...investment,
      totalInvested: derivedValuation.totalInvested,
      currentValue: derivedValuation.currentValue,
      currentValueSource:
        investment.currentValueSource ?? derivedValuation.currentValueSource,
      lastValuationAt:
        investment.lastValuationAt ?? derivedValuation.lastValuationAt,
    };
  }

  private buildValueSourceSummary(investments: SummaryInvestment[], includeInsuranceEstimates = false): InvestmentValueSourceSummaryDto {
    return investments.reduce<InvestmentValueSourceSummaryDto>(
      (summary, investment) => {
        const source = this.getValueSourceKey(investment);
        const currentValue = this.getEffectiveCurrentValue(investment);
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
    investments: SummaryInvestment[],
    snapshotsByInvestment: Map<string, SnapshotLike[]>,
    events?: EventLike[],
  ) {
    const groups: Record<string, { typeKey: string; catKey: string; records: ResolvedAnalyticsRecord[] }> = {};
    investments.forEach((investment) => {
      const typeKey = this.getCategoryKey(investment);
      const catKey = String(investment.assetCategory || '').trim().toUpperCase();
      if (!catKey || catKey === typeKey) return;
      const compositeKey = `${typeKey}::${catKey}`;
      if (!groups[compositeKey]) {
        groups[compositeKey] = { typeKey, catKey, records: [] };
      }
      groups[compositeKey].records.push(
        this.buildResolvedAnalyticsRecord(investment, snapshotsByInvestment.get(String(investment.id)) ?? [],
          events?.filter((event) => String(event.investmentId) === String(investment.id))),
      );
    });
    return Object.entries(groups)
      .map(([, { typeKey, catKey, records }]) => {
        const earliestStart = records.reduce(
          (earliest, record) => record.timelineStartDate.getTime() < earliest.getTime()
            ? record.timelineStartDate
            : earliest,
          records[0].timelineStartDate,
        );
        const monthPoints = this.buildMonthlyTrendDates(earliestStart);
        const invested = records.reduce((sum, r) => sum + r.investedAmount, 0);
        const currentValue = records.reduce((sum, r) => sum + r.currentValue, 0);
        const returnAmount = records.reduce((sum, record) => sum + record.returnAmount, 0);
        const returnPercentage = invested > 0 ? (returnAmount / invested) * 100 : 0;
        return {
          key: catKey,
          label: catKey,
          assetType: typeKey,
          holdings: records.length,
          invested,
          currentValue,
          returnAmount,
          returnPercentage,
          investmentIds: records.map((r) => r.id),
          sparkline: monthPoints.map((pointDate) =>
            records.reduce(
              (sum, item) =>
                item.timelineStartDate.getTime() > pointDate.getTime()
                  ? sum
                  : sum + (item.events ? this.analyticsEngine.resolveInvestmentPortfolioValue(item.investment, item.snapshots, pointDate, item.events)
                    : this.analyticsEngine.resolveInvestmentValueAtDate(item.investment, item.snapshots, pointDate)).value,
              0,
            ),
          ),
        };
      })
      .sort((a, b) => b.currentValue - a.currentValue);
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
    const totalReturn = investmentRecords.reduce((sum, record) => sum + record.returnAmount, 0);
    const returnPercentage =
      totalInvested > 0 ? (totalReturn / totalInvested) * 100 : 0;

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

  private buildRealizedInvestmentMetrics(
    investment: InvestmentLike,
    events: EventLike[] = [],
  ) {
    const cashFlows = resolveInvestmentCashTotals(
      events, investment.accountingTreatment, Number(investment.totalInvested ?? 0), new Date(),
    );
    const investedPrincipal = cashFlows.totalContributed;
    const realizedAmount = cashFlows.totalReceived;
    const realizedProfitLoss = investment.accountingTreatment !== 'PROTECTION_EXPENSE' &&
      cashFlows.hasCapitalHistory && this.hasRecordedClosure(investment, events, new Date())
      ? realizedAmount - investedPrincipal : null;

    return {
      realizedAmount,
      realizedProfitLoss,
      realizedProfitLossPercentage:
        realizedProfitLoss != null && investedPrincipal > 0 ? (realizedProfitLoss / investedPrincipal) * 100 : null,
    };
  }

  private buildPerformanceResponse(
    investment: InvestmentLike,
    valuationSnapshots: SnapshotLike[],
    investmentEvents: EventLike[],
  ): InvestmentPerformanceResponseDto {
    if (investment.accountingTreatment === 'PROTECTION_EXPENSE') {
      return { investmentId: investment.id, performanceHistorySource: null, performanceHistory: [] };
    }
    const asOf = new Date();
    const observedSnapshots = valuationSnapshots.filter((snapshot) =>
      snapshot.snapshotDate && new Date(snapshot.snapshotDate) <= asOf,
    );
    const latestSnapshot = this.getLatestSnapshot(observedSnapshots);

    if (latestSnapshot) {
      return {
        investmentId: investment.id,
        performanceHistorySource: 'valuation_snapshot',
        performanceHistory: this.buildPerformanceHistoryFromSnapshots(
          investment,
          observedSnapshots,
          investmentEvents,
        ),
      };
    }

    return {
      investmentId: investment.id,
      performanceHistorySource: investment.accountingTreatment === 'INVESTMENT' ? 'investment_event' : null,
      performanceHistory: this.buildPerformanceHistoryFromEvents(investment, investmentEvents),
    };
  }

  private async findAllWithInvestments(
    investments: InvestmentLike[],
    userId: number,
    suppliedPlans?: ActivePlanLike[],
  ): Promise<SummaryInvestment[]> {
    const plans = suppliedPlans ?? (await this.contributionPlansService.findAllByUser(userId));
    const plansByInvestmentId = new Map<string, ActivePlanLike[]>();
    const eventsByInvestmentId = new Map<string, EventLike[]>();
    if (investments.length > 0) {
      const eventGroups = await Promise.all(
        investments.map(async (investment) => ({
          investmentId: String(investment.id),
          events: await this.investmentEventsService.findAllByInvestment(String(investment.id)),
        })),
      );
      eventGroups.forEach(({ investmentId, events }) => {
        eventsByInvestmentId.set(investmentId, events);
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
      const cashFlows = resolveInvestmentCashTotals(
        investmentEvents, investment.accountingTreatment, Number(investment.totalInvested ?? 0), asOf,
      );
      const hydratedInvestment = this.hydrateInvestmentWithDerivedEventValuation(
        investment,
        investmentEvents,
      );
      const realizedMetrics = this.isClosedInvestment(investment)
        ? this.buildRealizedInvestmentMetrics(investment, investmentEvents)
        : null;
      const gainLossAmount = investment.accountingTreatment === 'PROTECTION_EXPENSE' ? null
        : realizedMetrics ? realizedMetrics.realizedProfitLoss
          : investment.accountingTreatment === 'INSURANCE_SAVINGS' &&
            (this.getValueSourceKey(hydratedInvestment) !== 'snapshot' || !cashFlows.hasCapitalHistory) ? null
          : Number(hydratedInvestment.currentValue ?? 0) + cashFlows.totalReceived - cashFlows.totalContributed;

      return {
        ...hydratedInvestment,
        totalContributed: cashFlows.totalContributed,
        totalReceived: cashFlows.totalReceived,
        gainLossAmount,
        gainLossPercentage: realizedMetrics ? realizedMetrics.realizedProfitLossPercentage : (
          gainLossAmount != null && cashFlows.totalContributed > 0
            ? (gainLossAmount / cashFlows.totalContributed) * 100
            : null
        ),
        activeContributionPlan: this.mapActiveContributionPlan(
          this.selectDisplayContributionPlan(
            plansByInvestmentId.get(String(investment.id)) ?? [],
          ),
        ),
      };
    });
  }

  async findAll(userId: number): Promise<SummaryInvestment[]> {
    return this.findAllWithInvestments(await this.repository.findAll(userId), userId);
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

  private async buildDashboardUpcoming(userId: number) {
    const investments = (await this.getSummaryInvestments(userId)).filter(
      (investment) => !this.isClosedInvestment(investment),
    );

    // The actionable list matches the displayed schedule month, plus arrears.
    const scheduleWindow = this.getReportingMonthWindow(new Date());
    const nextMonthStart = new Date(Date.UTC(
      scheduleWindow.startDate.getUTCFullYear(),
      scheduleWindow.startDate.getUTCMonth() + 1,
      1,
    ));

    const upcomingContributions = investments
      .filter(
        (investment) =>
          investment.status === 'active' &&
          investment.activeContributionPlan?.nextDueDate &&
          new Date(investment.activeContributionPlan.nextDueDate).getTime() <
            nextMonthStart.getTime(),
      )
      .sort((left, right) =>
        new Date(left.activeContributionPlan?.nextDueDate || 0).getTime() -
        new Date(right.activeContributionPlan?.nextDueDate || 0).getTime(),
      );

    const recentInvestments = [...investments]
      .sort((left, right) =>
        this.compareDescByDate(
          left.createdAt || left.startDate,
          right.createdAt || right.startDate,
        ),
      )
      .slice(0, 5);

    const topCurrentValueItems = investments
      .filter(
        (investment) =>
          investment.status === 'active' &&
          (investment.accountingTreatment ?? 'INVESTMENT') !== 'PROTECTION_EXPENSE' &&
          (investment.accountingTreatment !== 'INSURANCE_SAVINGS' || this.getValueSourceKey(investment) === 'snapshot') &&
          this.getEffectiveCurrentValue(investment) > 0,
      )
      .sort(
        (left, right) =>
          this.getEffectiveCurrentValue(right) - this.getEffectiveCurrentValue(left),
      )
      .slice(0, 5);

    const upcomingMaturities = investments
      .filter((investment) => investment.status === 'active' && investment.maturityDate)
      .sort(
        (left, right) =>
          new Date(left.maturityDate || 0).getTime() -
          new Date(right.maturityDate || 0).getTime(),
      )
      .slice(0, 5);

    return {
      upcomingContributions: upcomingContributions.map((investment) => this.normalizeDashboardInvestment(investment)),
      recentInvestments: recentInvestments.map((investment) => this.normalizeDashboardInvestment(investment)),
      topCurrentValueItems: topCurrentValueItems.map((investment) => this.normalizeDashboardInvestment(investment)),
      upcomingMaturities: upcomingMaturities.map((investment) => this.normalizeDashboardInvestment(investment)),
    };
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
      if (occurrence.dueDate >= this.toDateOnlyString(nextMonthStart)) {
        hasMissingNextMonthAmount ||= payment?.missingAmount ?? false;
        nextMonthCashNeeded += remaining;
        if (remaining > 0 && !payment?.missingAmount && occurrence.investmentId != null && occurrence.planId != null) {
          nextMonthPayments.push({
            investmentId: occurrence.investmentId,
            planId: occurrence.planId,
            dueDate: occurrence.dueDate,
            amount: remaining,
          });
        }
      } else {
        if (occurrence.investmentId != null && occurrence.planId != null &&
          (occurrence.dueDate >= this.toDateOnlyString(window.startDate) || remaining > 0 || payment?.missingAmount)) {
          currentPayments.push({
            investmentId: occurrence.investmentId,
            planId: occurrence.planId,
            dueDate: occurrence.dueDate,
            amount: occurrence.amount,
            paidAmount: payment?.missingAmount ? null : payment?.amount ?? 0,
            remainingAmount: payment?.missingAmount ? null : remaining,
          });
        }
        if (remaining > 0 && !payment?.missingAmount && occurrence.investmentId != null && occurrence.planId != null) {
          pendingPayments.push({
            investmentId: occurrence.investmentId,
            planId: occurrence.planId,
            dueDate: occurrence.dueDate,
            amount: remaining,
          });
        }
        hasMissingConfirmedAmount ||= payment?.missingAmount ?? false;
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

  async getDashboardAnalytics(userId: number): Promise<unknown> {
    const [recordedInvestments, upcoming, benefits] = await Promise.all([
      this.findAll(userId),
      this.buildDashboardUpcoming(userId),
      this.investmentBenefitsService.findAll(userId),
    ]);
    const allFacts = await this.analyticsEngine.loadFacts(userId, recordedInvestments);
    const asOf = new Date();
    const allInvestments = recordedInvestments.map((investment) => {
      const events = allFacts.events.filter((event) => String(event.investmentId) === String(investment.id));
      const snapshots = allFacts.snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id));
      const cashFlows = resolveInvestmentCashTotals(events, investment.accountingTreatment,
        investment.startDate && new Date(investment.startDate) <= asOf ? Number(investment.totalInvested ?? 0) : 0, asOf);
      const valuation = this.analyticsEngine.resolveInvestmentPortfolioValue(investment, snapshots, asOf, events);
      const profitLoss = investment.accountingTreatment === 'PROTECTION_EXPENSE' || !cashFlows.hasCapitalHistory ||
        (this.isClosedInvestment(investment) && !this.hasRecordedClosure(investment, events, asOf)) ? null
        : valuation.value + cashFlows.totalReceived - cashFlows.totalContributed;
      return {
        ...investment,
        currentValue: valuation.value,
        currentValueSource: valuation.source,
        lastValuationAt: valuation.source === 'snapshot' ? investment.lastValuationAt : null,
        totalContributed: cashFlows.totalContributed,
        totalReceived: cashFlows.totalReceived,
        gainLossAmount: profitLoss,
        gainLossPercentage: profitLoss != null && cashFlows.totalContributed > 0 ? profitLoss / cashFlows.totalContributed * 100 : null,
      };
    });
    const investments = allInvestments.filter(
      (investment) => !this.isClosedInvestment(investment),
    );
    const currencies = new Set(investments.map((investment) => investment.currency.toUpperCase()));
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
      this.analyticsEngine.calculate(query, facts),
      this.analyticsEngine.calculate({ ...query, granularity: 'MONTH', includeCapitalAdditions: true }, facts),
      this.buildContributionScheduleProgress(investments, facts.events, asOf),
    ]);
    const snapshots = facts.snapshots;
    const treatmentByInvestmentId = new Map(
      investments.map((investment) => [String(investment.id), investment.accountingTreatment ?? 'INVESTMENT']),
    );
    const confirmedEvents = facts.events.filter((event) => this.normalizeEventStatus(event.status) === 'CONFIRMED');
    const eventAmount = (event: EventLike) => Number(event.amount ?? 0);
    const eventTotal = (predicate: (event: EventLike) => boolean, treatment?: AccountingTreatment) =>
      confirmedEvents
        .filter((event) => predicate(event) && (!treatment || treatmentByInvestmentId.get(String(event.investmentId)) === treatment))
        .reduce((sum, event) => sum + eventAmount(event), 0);
    const investmentContributions = investments
      .filter((investment) => investment.accountingTreatment === 'INVESTMENT')
      .reduce((sum, investment) => sum + (investment.totalContributed ?? 0), 0);
    const isPremiumHistory = (event: EventLike) => event.eventType === InvestmentEventType.PREMIUM || event.eventType === InvestmentEventType.CONTRIBUTION || event.eventType === InvestmentEventType.OPENING_BALANCE;
    const insuranceSavingsPremiums = investments
      .filter((investment) => investment.accountingTreatment === 'INSURANCE_SAVINGS')
      .reduce((sum, investment) => sum + (investment.totalContributed ?? 0), 0);
    const protectionPremiums = eventTotal(isPremiumHistory, 'PROTECTION_EXPENSE');
    const eventBasedContributions = investmentContributions + insuranceSavingsPremiums;
    const snapshotsByInvestment = this.buildSnapshotsByInvestment(snapshots);
    const records = investments.map((investment) =>
      this.buildResolvedAnalyticsRecord(
        investment,
        snapshotsByInvestment.get(String(investment.id)) ?? [],
        facts.events.filter((event) => String(event.investmentId) === String(investment.id)),
      ),
    );
    const valuedRecords = records.filter((record) => record.accountingTreatment !== 'PROTECTION_EXPENSE');
    const portfolioInvestments = investments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    const summary = this.buildDashboardSummary(investments, records, benefits);
    const categoryPerformance = this.buildCategoryPerformanceRows(valuedRecords);
    const categorySubPerformance = this.buildCategorySubPerformanceRows(portfolioInvestments, snapshotsByInvestment, facts.events);
    const lifetimePerformance = this.buildLifetimePerformance(allInvestments, allFacts.events, allFacts.snapshots);
    const insuranceValue = investments.filter((investment) => investment.accountingTreatment === 'INSURANCE_SAVINGS')
      .reduce((total, investment) => total + investment.currentValue, 0);
    const portfolioSummary = lifetimePerformance.length === 1 ? lifetimePerformance[0] : null;
    const eligibleHistoryInvestments = recordedInvestments.filter((investment) => investment.accountingTreatment !== 'PROTECTION_EXPENSE');
    const historyDates = eligibleHistoryInvestments.flatMap((investment) => [investment.createdAt, investment.closedAt]
      .filter((date) => date != null)
      .map((date) => {
        const reportingDate = new Date(date as Date);
        reportingDate.setUTCHours(23, 59, 59, 999);
        return new Date(Math.min(reportingDate.getTime(), asOf.getTime()));
      }));
    const cashHistory = await this.financialAccountsService.getRecordedBalanceHistory(userId, historyDates, asOf);
    const historyCurrencies = new Set(eligibleHistoryInvestments.map((investment) => investment.currency.toUpperCase()));
    if (cashHistory.currency) historyCurrencies.add(cashHistory.currency);
    const historyCurrency = historyCurrencies.size === 1 ? [...historyCurrencies][0] : cashHistory.currency ?? 'INR';
    const incompatibleHistory = historyCurrencies.size > 1;
    const investmentHistory = this.analyticsEngine.calculateRecordedWealthHistory({ ...allFacts, investments: recordedInvestments }, cashHistory.points.map((point) => new Date(point.date)), asOf);
    const financialWealthProgression = {
      currency: historyCurrency,
      historyQuality: 'partial',
      from: cashHistory.from,
      to: asOf.toISOString(),
      unavailableReasons: [...cashHistory.unavailableReasons, ...(incompatibleHistory ? ['Recorded wealth currencies cannot be combined without conversion.'] : [])],
      points: cashHistory.points.map((point, index) => {
        const investment = investmentHistory[index];
        const cashBalance = incompatibleHistory ? null : point.cashBalance;
        const investmentWealth = incompatibleHistory ? null : investment.investmentWealth;
        return {
          date: point.date,
          cashBalance,
          investmentWealth,
          overallWealth: cashBalance == null || investmentWealth == null ? null : cashBalance + investmentWealth,
          estimated: investment.estimated,
          onboardingCount: investment.onboardingCount,
          unavailableReasons: investment.unavailableReasons,
        };
      }),
    };
    const byKey = points.reduce<Record<string, typeof points[number]>>((result, point) => {
      result[point.period.key] = point;
      return result;
    }, {});

    return {
      lifetimePerformance,
      responseContext: {
        generatedAt: new Date().toISOString(),
        calculationVersion: '1',
        currency: investments[0]?.currency ?? 'INR',
        timezone: 'Asia/Kolkata',
        calendar: 'fiscal',
        fiscalYearStartMonth: 4,
        availableFrom: points[0]?.period.startDate.toISOString().slice(0, 10) ?? null,
        availableTo: new Date().toISOString().slice(0, 10),
      },
      widgets: {
        kpis: {
          totalContributions: {
            value: portfolioSummary?.totalContributed ?? eventBasedContributions,
            investments: allInvestments.filter((investment) => investment.accountingTreatment === 'INVESTMENT').reduce((total, investment) => total + investment.totalContributed, 0),
            insuranceSavings: allInvestments.filter((investment) => investment.accountingTreatment === 'INSURANCE_SAVINGS').reduce((total, investment) => total + investment.totalContributed, 0),
          },
          currentPortfolioValue: {
            value: summary.totalCurrentValue + insuranceValue,
            investments: summary.totalCurrentValue,
            insuranceSavings: insuranceValue,
            returnAmount: portfolioSummary?.profitLoss ?? null,
            returnPercentage: portfolioSummary?.returnPercentage ?? null,
          },
          upcomingMaturity: {
            value: summary.upcomingMaturity + summary.upcomingMaturityFromInsuranceSavings,
            investments: summary.upcomingMaturity,
            insuranceSavings: summary.upcomingMaturityFromInsuranceSavings,
            recordedCount: summary.upcomingMaturityRecordedCount,
            unrecordedCount: summary.upcomingMaturityUnrecordedCount,
          },
          insuranceCover: {
            value: summary.insuranceCover,
            protection: summary.insuranceCoverProtection,
            savingsLinked: summary.insuranceCoverSavings,
          },
          insurancePremiumsPaid: {
            value: insuranceSavingsPremiums + protectionPremiums,
            savingsLinked: insuranceSavingsPremiums,
            protection: protectionPremiums,
          },
        },
        portfolioGrowth: {
          order: monthlyPoints.map((point) => point.period.key),
          byKey: Object.fromEntries(monthlyPoints.map(({ capitalAdditions, ...point }) => [point.period.key, point])),
        },
        wealthGrowthBreakdown: this.analyticsEngine.calculateWealthGrowth(allFacts, asOf),
        financialWealthProgression,
        capitalDeployment: {
          order: points.map((point) => point.period.key),
          byKey,
          monthlyByYear: Object.fromEntries(points.map((point) => [point.period.label, monthlyPoints.filter((month) => month.period.startDate >= point.period.startDate && month.period.startDate <= point.period.endDate)])),
        },
        sourceOfValue: this.buildValueSourceSummary(investments, true),
        assetTypePerformance: { rows: categoryPerformance },
        assets: investments.map((investment) => ({
          ...this.normalizeDashboardInvestment(investment),
          premiumsPaid: investment.accountingTreatment === 'INVESTMENT' ? undefined
            : investment.accountingTreatment === 'INSURANCE_SAVINGS'
              ? investment.totalContributed
              : eventTotal((event) => String(event.investmentId) === String(investment.id) && isPremiumHistory(event)),
        })),
        insurancePosition: {
          cover: summary.insuranceCover,
          premiumsPaid: insuranceSavingsPremiums + protectionPremiums,
        },
        upcomingMaturities: upcoming.upcomingMaturities,
        allocationMix: { rows: categorySubPerformance },
        upcomingContributions: upcoming.upcomingContributions,
        contributionSchedule,
        topHoldings: portfolioInvestments.filter((investment) => investment.status === 'active' && investment.currentValue > 0)
          .sort((left, right) => right.currentValue - left.currentValue).slice(0, 5),
        recentlyAdded: upcoming.recentInvestments,
      },
    };
  }

  private buildLifetimePerformance(investments: SummaryInvestment[], events: EventLike[], snapshots: SnapshotLike[] = []) {
    const byCurrency = new Map<string, SummaryInvestment[]>();
    for (const investment of investments) {
      if (investment.accountingTreatment === 'PROTECTION_EXPENSE') continue;
      const currency = investment.currency.toUpperCase();
      const group = byCurrency.get(currency) ?? [];
      group.push(investment);
      byCurrency.set(currency, group);
    }
    const asOf = new Date();
    return [...byCurrency].map(([currency, group]) => {
      let totalContributed = 0;
      let totalReceived = 0;
      let currentValue = 0;
      const unresolvedInvestmentIds: number[] = [];
      for (const investment of group) {
        const investmentEvents = events.filter((event) => String(event.investmentId) === String(investment.id));
        if (investment.startDate && new Date(investment.startDate) > asOf && !investmentEvents.some((event) =>
          String(event.status).toUpperCase() === 'CONFIRMED' && event.eventDate && new Date(event.eventDate) <= asOf)) continue;
        const cashFlows = resolveInvestmentCashTotals(
          investmentEvents, investment.accountingTreatment, Number(investment.totalInvested ?? 0), asOf,
        );
        totalContributed += cashFlows.totalContributed;
        totalReceived += cashFlows.totalReceived;
        const closed = this.isClosedInvestment(investment);
        if (!closed) currentValue += this.analyticsEngine.resolveInvestmentPortfolioValue(
          investment, snapshots.filter((snapshot) => String(snapshot.investmentId) === String(investment.id)), asOf, investmentEvents,
        ).value;
        const settlementRecorded = !closed || this.hasRecordedClosure(investment, investmentEvents, asOf);
        if (!cashFlows.hasCapitalHistory || !settlementRecorded) {
          unresolvedInvestmentIds.push(investment.id);
        }
      }
      const profitLoss = unresolvedInvestmentIds.length > 0 ? null
        : currentValue + totalReceived - totalContributed;
      return {
        currency,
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
    });
  }

  async findDetailShell(id: number, userId: number): Promise<InvestmentDetailResponseDto | null> {
    const investment = await this.repository.findOne(id, userId);
    if (!investment) return null;

    const [plans, investmentEvents, valuationSnapshots] = await Promise.all([
      this.contributionPlansService.findAllByInvestment(String(investment.id)),
      this.investmentEventsService.findAllByInvestment(String(investment.id)),
      this.valuationSnapshotsService.findAllByInvestment(String(investment.id)),
    ]);

    const activePlan = this.selectDisplayContributionPlan(plans);
    const latestSnapshot = this.getLatestSnapshot(valuationSnapshots);
    const hydratedInvestment = this.hydrateInvestmentWithDerivedEventValuation(
      investment,
      investmentEvents,
    );
    const realizedMetrics = this.buildRealizedInvestmentMetrics(investment, investmentEvents);

    return this.buildDetailShellResponse(
      hydratedInvestment,
      activePlan,
      investmentEvents.length,
      valuationSnapshots.length,
      latestSnapshot,
      String(investment.status || '').trim().toLowerCase() === 'closed'
        ? realizedMetrics
        : undefined,
    );
  }

  async getPerformance(id: number, userId: number, portfolioValuation = false): Promise<InvestmentPerformanceResponseDto | null> {
    const investment = await this.repository.findOne(id, userId);
    if (!investment) return null;

    const investmentEvents = await this.investmentEventsService.findAllByInvestment(String(investment.id));
    const valuationSnapshots = await this.valuationSnapshotsService.findAllByInvestment(String(investment.id));

    if (portfolioValuation) {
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
        const cashFlows = resolveInvestmentCashTotals(investmentEvents, investment.accountingTreatment,
          investment.startDate && new Date(investment.startDate) <= pointDate ? Number(investment.totalInvested ?? 0) : 0, pointDate);
        const valuation = this.analyticsEngine.resolveInvestmentPortfolioValue(investment, valuationSnapshots, pointDate, investmentEvents);
        return {
          date,
          currentValue: valuation.value,
          investedValue: cashFlows.totalContributed,
          gainLossValue: valuation.value + cashFlows.totalReceived - cashFlows.totalContributed,
          gainLossPercentage: cashFlows.totalContributed > 0 ? (valuation.value + cashFlows.totalReceived - cashFlows.totalContributed) / cashFlows.totalContributed * 100 : 0,
          source: valuation.source,
          eventType: null,
        };
      });
      return { investmentId: investment.id, performanceHistorySource: dates.length ? 'investment_event' : null, performanceHistory };
    }

    return this.buildPerformanceResponse(
      investment,
      valuationSnapshots,
      investmentEvents,
    );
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