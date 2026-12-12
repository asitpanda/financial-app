import { Injectable } from '@nestjs/common';
import type { ValuationSnapshotRecord } from '../valuation-snapshot.types';
import { CreateValuationSnapshotDto } from '../dto/create-valuation-snapshot.dto';
import { UpdateValuationSnapshotDto } from '../dto/update-valuation-snapshot.dto';
import { IValuationSnapshotDataSourcePort } from './valuation-snapshot.datasource.port';
import {
  mockValuationSnapshotsStore as mockValuationSnapshots,
  withMockFinancialTransaction,
} from '../../mockdata/financial-state';
import { syncMockInvestmentDerivedValues } from '../../investments/repositories/investment-mock-valuation';

const nextSnapshotId = () =>
  mockValuationSnapshots.length
    ? Math.max(...mockValuationSnapshots.map((snapshot) => snapshot.id)) + 1
    : 1;
const normalizeNullableNumber = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? null : Number(value);

@Injectable()
export class ValuationSnapshotMockRepository implements IValuationSnapshotDataSourcePort {
  async findAll(userId: number): Promise<ValuationSnapshotRecord[]> {
    return mockValuationSnapshots
      .filter((snapshot) => snapshot.userId === userId)
      .sort(
        (left, right) =>
          new Date(right.snapshotDate).getTime() -
            new Date(left.snapshotDate).getTime() || right.id - left.id,
      );
  }

  async create(
    data: CreateValuationSnapshotDto,
  ): Promise<ValuationSnapshotRecord> {
    return withMockFinancialTransaction(() => {
      const timestamp = new Date();
      const newSnapshot: ValuationSnapshotRecord = {
        id: nextSnapshotId(),
        ...data,
        userId: Number(data.userId),
        investmentId: Number(data.investmentId),
        units: normalizeNullableNumber(data.units),
        price: normalizeNullableNumber(data.price),
        source: data.source ?? null,
        snapshotDate: new Date(data.snapshotDate),
        createdAt: timestamp,
      };

      mockValuationSnapshots.push(newSnapshot);
      syncMockInvestmentDerivedValues(newSnapshot.investmentId, false);
      return newSnapshot;
    });
  }

  async findAllByInvestment(
    investmentId: string,
  ): Promise<ValuationSnapshotRecord[]> {
    return mockValuationSnapshots
      .filter((snapshot) => snapshot.investmentId === Number(investmentId))
      .sort(
        (left, right) =>
          new Date(right.snapshotDate).getTime() -
            new Date(left.snapshotDate).getTime() || right.id - left.id,
      );
  }

  async findOne(id: string): Promise<ValuationSnapshotRecord | null> {
    return mockValuationSnapshots.find(
      (snapshot) => snapshot.id === Number(id),
    );
  }

  async update(
    id: string,
    data: UpdateValuationSnapshotDto,
  ): Promise<ValuationSnapshotRecord | null> {
    return withMockFinancialTransaction(() => {
      const index = mockValuationSnapshots.findIndex(
        (snapshot) => snapshot.id === Number(id),
      );
      if (index === -1) return null;
      const previousInvestmentId = mockValuationSnapshots[index].investmentId;

      mockValuationSnapshots[index] = {
        ...mockValuationSnapshots[index],
        ...data,
        userId:
          data.userId !== undefined
            ? Number(data.userId)
            : mockValuationSnapshots[index].userId,
        investmentId:
          data.investmentId !== undefined
            ? Number(data.investmentId)
            : mockValuationSnapshots[index].investmentId,
        units:
          data.units !== undefined
            ? normalizeNullableNumber(data.units)
            : mockValuationSnapshots[index].units,
        price:
          data.price !== undefined
            ? normalizeNullableNumber(data.price)
            : mockValuationSnapshots[index].price,
        source:
          data.source !== undefined
            ? data.source
            : mockValuationSnapshots[index].source,
        snapshotDate:
          data.snapshotDate !== undefined
            ? new Date(data.snapshotDate)
            : mockValuationSnapshots[index].snapshotDate,
      };

      for (const investmentId of new Set([
        previousInvestmentId,
        mockValuationSnapshots[index].investmentId,
      ])) {
        syncMockInvestmentDerivedValues(investmentId, false);
      }
      return mockValuationSnapshots[index];
    });
  }

  async delete(id: string): Promise<void> {
    withMockFinancialTransaction(() => {
      const index = mockValuationSnapshots.findIndex(
        (snapshot) => snapshot.id === Number(id),
      );
      if (index < 0) return;
      const [snapshot] = mockValuationSnapshots.splice(index, 1);
      syncMockInvestmentDerivedValues(snapshot.investmentId, false);
    });
  }
}
