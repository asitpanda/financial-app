import { BadRequestException, Injectable } from '@nestjs/common';
import type { InvestmentListQuery, InvestmentRecord } from '../investment.types';
import { CreateInvestmentDto } from '../dto/create-investment.dto';
import { UpdateInvestmentDto } from '../dto/update-investment.dto';
import { IInvestmentDataSourcePort } from './investment.datasource.port';
import { getListOffset } from '../../common/listing/listing.utils';
import { mockInvestmentsStore as mockInvestments, mockInvestmentEventsStore, mockContributionPlansStore, mockBenefitsStore, mockValuationSnapshotsStore, withMockFinancialTransaction } from '../../mockdata/financial-state';
import { mockInvestmentMetadata } from '../../mockdata/investmentMetadata';

const normalizeDate = (value?: string | Date | null) => (value ? new Date(value) : null);
const nextInvestmentId = () => (mockInvestments.length ? Math.max(...mockInvestments.map((investment) => investment.id)) + 1 : 1);
const normalizeNullableNumber = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : Number(value);

const ASSET_TYPE_META_ID_BY_CODE = Object.fromEntries(mockInvestmentMetadata.map((type) => [type.code, type.id]));
const categories = mockInvestmentMetadata.flatMap((type) => type.categories);
const ASSET_CATEGORY_META_ID_BY_CODE = Object.fromEntries(categories.map((category) => [category.code, category.id]));
const resolveMockAccountingTreatment = (assetCategory: string) => {
  const treatment = categories.find((category) => category.code === assetCategory)?.accountingTreatment;
  return treatment === 'INSURANCE_SAVINGS' || treatment === 'PROTECTION_EXPENSE' ? treatment : 'INVESTMENT';
};

@Injectable()
export class InvestmentMockRepository implements IInvestmentDataSourcePort {
  async create(data: CreateInvestmentDto, userId: number): Promise<InvestmentRecord> {
    const timestamp = new Date();
    const assetTypeMetaId = ASSET_TYPE_META_ID_BY_CODE[data.assetType];
    const assetCategoryMetaId = ASSET_CATEGORY_META_ID_BY_CODE[data.assetCategory];
    const newInvestment: InvestmentRecord = {
      id: nextInvestmentId(),
      ...data,
      accountId: normalizeNullableNumber(data.accountId),
      assetTaxonomyId: normalizeNullableNumber(data.assetTaxonomyId),
      assetTypeMetaId,
      assetCategoryMetaId,
      accountingTreatment:
        (data as { accountingTreatmentOverride?: 'INVESTMENT' | 'INSURANCE_SAVINGS' | 'PROTECTION_EXPENSE' | null }).accountingTreatmentOverride ??
        resolveMockAccountingTreatment(data.assetCategory),
      accountingTreatmentOverride:
        (data as { accountingTreatmentOverride?: 'INVESTMENT' | 'INSURANCE_SAVINGS' | 'PROTECTION_EXPENSE' | null }).accountingTreatmentOverride ?? null,
      institutionName: data.institutionName ?? null,
      referenceNumber: data.referenceNumber ?? null,
      currentValue: data.currentValue ?? 0,
      currentValueSource: data.currentValueSource ?? null,
      insuranceCover: data.insuranceCover ?? null,
      contributionMode: data.contributionMode ?? 'ONE_TIME',
      notes: data.notes ?? null,
      startDate: normalizeDate(data.startDate),
      maturityDate: normalizeDate(data.maturityDate),
      lastValuationAt: normalizeDate(data.lastValuationAt),
      userId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockInvestments.unshift(newInvestment);
    return newInvestment;
  }

  async findAll(userId: number): Promise<InvestmentRecord[]> {
    return mockInvestments.filter((investment) => investment.userId === userId);
  }

  async findPage(userId: number, query: InvestmentListQuery) {
    const search = query.search?.trim().toLowerCase();
    const ownedInvestments = mockInvestments.filter((investment) => {
      const matchesIds = !query.ids?.length || query.ids.includes(investment.id);
      const matchesStatus = !query.status || investment.status === query.status;
      const matchesAssetType = !query.assetType || investment.assetType === query.assetType;
      const matchesTreatment =
        !query.accountingTreatment || investment.accountingTreatment === query.accountingTreatment;
      const matchesSearch =
        !search ||
        [investment.name, investment.assetType, investment.institutionName, investment.referenceNumber]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(search));

      return investment.userId === userId && matchesIds && matchesStatus && matchesAssetType && matchesTreatment && matchesSearch;
    });
    const sortField = query.sortBy ?? 'createdAt';
    const sortDirection = query.sortDirection === 'asc' ? 1 : -1;
    ownedInvestments.sort((left, right) => {
      const leftValue = left[sortField as keyof InvestmentRecord];
      const rightValue = right[sortField as keyof InvestmentRecord];
      if (leftValue == null) return rightValue == null ? left.id - right.id : 1;
      if (rightValue == null) return -1;
      const comparison = leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
      return comparison === 0 ? left.id - right.id : comparison * sortDirection;
    });
    const start = getListOffset(query);

    return {
      items: ownedInvestments.slice(start, start + query.limit),
      total: ownedInvestments.length,
    };
  }

  async findAllForPortfolio(userId: number): Promise<InvestmentRecord[]> {
    return mockInvestments.filter(
      (investment) =>
        investment.userId === userId &&
        String(investment.status || '').toLowerCase() !== 'closed',
    );
  }

  async findOne(id: number, userId: number): Promise<InvestmentRecord | null> {
    return mockInvestments.find((investment) => investment.id === id && investment.userId === userId) ?? null;
  }

  async findById(id: number): Promise<InvestmentRecord | null> {
    return mockInvestments.find((investment) => investment.id === id) ?? null;
  }

  async update(id: number, data: UpdateInvestmentDto, userId: number): Promise<InvestmentRecord | null> {
    const index = mockInvestments.findIndex((investment) => investment.id === id && investment.userId === userId);
    if (index === -1) return null;

    mockInvestments[index] = {
      ...mockInvestments[index],
      ...data,
      accountId: data.accountId !== undefined ? normalizeNullableNumber(data.accountId) : mockInvestments[index].accountId,
      assetTaxonomyId: data.assetTaxonomyId !== undefined ? normalizeNullableNumber(data.assetTaxonomyId) : mockInvestments[index].assetTaxonomyId,
      assetTypeMetaId:
        data.assetType !== undefined
          ? ASSET_TYPE_META_ID_BY_CODE[data.assetType]
          : mockInvestments[index].assetTypeMetaId,
      assetCategoryMetaId:
        data.assetCategory !== undefined
          ? ASSET_CATEGORY_META_ID_BY_CODE[data.assetCategory]
          : mockInvestments[index].assetCategoryMetaId,
      accountingTreatment:
        data.assetCategory !== undefined
          ? resolveMockAccountingTreatment(data.assetCategory)
          : mockInvestments[index].accountingTreatment,
      institutionName: data.institutionName !== undefined ? data.institutionName : mockInvestments[index].institutionName,
      referenceNumber: data.referenceNumber !== undefined ? data.referenceNumber : mockInvestments[index].referenceNumber,
      currentValue: data.currentValue !== undefined ? data.currentValue : mockInvestments[index].currentValue,
      currentValueSource:
        data.currentValueSource !== undefined ? data.currentValueSource : mockInvestments[index].currentValueSource,
      insuranceCover: data.insuranceCover !== undefined ? data.insuranceCover : mockInvestments[index].insuranceCover,
      contributionMode:
        data.contributionMode !== undefined
          ? data.contributionMode
          : mockInvestments[index].contributionMode ?? 'ONE_TIME',
      notes: data.notes !== undefined ? data.notes : mockInvestments[index].notes,
      startDate: data.startDate !== undefined ? normalizeDate(data.startDate) : mockInvestments[index].startDate,
      maturityDate: data.maturityDate !== undefined ? normalizeDate(data.maturityDate) : mockInvestments[index].maturityDate,
      lastValuationAt: data.lastValuationAt !== undefined ? normalizeDate(data.lastValuationAt) : mockInvestments[index].lastValuationAt,
      updatedAt: new Date(),
    };

    return mockInvestments[index];
  }

  async delete(id: number, userId: number): Promise<void> {
    withMockFinancialTransaction(() => {
      const investment = mockInvestments.find((item) => item.id === id && item.userId === userId);
      if (!investment) return;
      if (investment.status.toLowerCase() === 'closed' ||
        mockInvestmentEventsStore.some((event) => event.investmentId === id && event.status === 'CONFIRMED')) {
        throw new BadRequestException('Closed investments or investments with confirmed financial activity cannot be deleted.');
      }
      for (const store of [mockInvestmentEventsStore, mockContributionPlansStore, mockBenefitsStore, mockValuationSnapshotsStore]) {
        for (let index = store.length - 1; index >= 0; index -= 1) {
          if (store[index].investmentId === id) store.splice(index, 1);
        }
      }
      mockInvestments.splice(mockInvestments.indexOf(investment), 1);
    });
  }
}