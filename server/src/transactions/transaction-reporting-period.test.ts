import { describe, expect, it } from 'vitest';
import { getTransactionReportingPeriods, resolveTransactionPeriod } from './transaction-reporting-period';
import type { TransactionPeriod } from './transaction.types';

describe('transaction-reporting-period', () => {
  const asOf = new Date('2026-12-29T12:00:00Z');
  describe('resolveTransactionPeriod', () => {
    it.each<[TransactionPeriod, string, string]>([
      ['last7', '2026-12-22T18:30:00.000Z', asOf.toISOString()],
      ['last30', '2026-11-29T18:30:00.000Z', asOf.toISOString()],
      ['thisMonth', '2026-11-30T18:30:00.000Z', asOf.toISOString()],
      ['lastMonth', '2026-10-31T18:30:00.000Z', '2026-11-30T18:29:59.999Z'],
      ['thisYear', '2025-12-31T18:30:00.000Z', asOf.toISOString()],
      ['currentFinancialYear', '2026-03-31T18:30:00.000Z', asOf.toISOString()],
      ['previousFinancialYear', '2025-03-31T18:30:00.000Z', '2026-03-31T18:29:59.999Z'],
    ])('resolves %s in the reporting timezone', (period, from, to) => {
      const result = resolveTransactionPeriod({ period }, asOf);
      expect(result.from?.toISOString()).toBe(from);
      expect(result.to.toISOString()).toBe(to);
    });

    it('rolls fiscal years at April 1 in IST rather than UTC or the process timezone', () => {
      expect(resolveTransactionPeriod({ period: 'currentFinancialYear' }, new Date('2026-03-31T18:29:59Z')).from?.toISOString())
        .toBe('2025-03-31T18:30:00.000Z');
      expect(resolveTransactionPeriod({ period: 'currentFinancialYear' }, new Date('2026-03-31T18:30:00Z')).from?.toISOString())
        .toBe('2026-03-31T18:30:00.000Z');
    });

    it('accepts explicit instants and date-only custom ranges while clipping future endpoints to as-of', () => {
      const custom = resolveTransactionPeriod({ period: 'custom', fromDate: '2026-12-01', toDate: '2026-12-31' }, asOf);
      expect(custom.from?.toISOString()).toBe('2026-11-30T18:30:00.000Z');
      expect(custom.to).toBe(asOf);
      expect(resolveTransactionPeriod({ toDate: '2026-12-02' }, asOf).to.toISOString()).toBe('2026-12-02T18:29:59.999Z');
      expect(resolveTransactionPeriod({ fromDate: '2026-12-01T10:00:00Z' }, asOf).from?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
      expect(resolveTransactionPeriod({ fromDate: '2026-12-01T10:00:00' }, asOf).from?.toISOString()).toBe('2026-12-01T04:30:00.000Z');
      expect(resolveTransactionPeriod({ period: 'all' }, asOf).from).toBeNull();
    });

    it.each([
      { period: 'thisMonth' as const, fromDate: '2026-12-01' },
      { period: 'custom' as const },
      { fromDate: 'invalid' },
      { fromDate: '2026-02-30' },
      { fromDate: '2026-12-02', toDate: '2026-12-01' },
      { fromDate: '2027-01-01' },
      { fromDate: '2027-01-01', toDate: '2027-01-02' },
    ])('rejects conflicting, invalid or unsupported future periods: %j', (query) => {
      expect(() => resolveTransactionPeriod(query, asOf)).toThrow(RangeError);
    });

    it('requires an explicitly valid reporting clock', () => {
      expect(() => resolveTransactionPeriod({}, new Date('invalid'))).toThrow(/reporting date/);
    });
  });

  describe('getTransactionReportingPeriods', () => {
    it('partitions daily periods across leap day without gaps or double-counted endpoints', () => {
      const from = new Date('2024-02-28T12:00:00Z');
      const to = new Date('2024-03-01T12:00:00Z');
      const result = getTransactionReportingPeriods(from, to);
      expect(result.granularity).toBe('DAY');
      expect(result.periods.map((period) => period.key)).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
      expect(result.periods[0].start).toEqual(from);
      expect(result.periods.at(-1)?.end).toEqual(to);
      expect(result.periods[1].start.getTime() - result.periods[0].end.getTime()).toBe(1);
    });

    it('reuses calendar generation for monthly and fiscal-year buckets with clipped boundaries', () => {
      for (const [from, expected] of [['2026-01-15', 'MONTH'], ['2020-01-15', 'YEAR']]) {
        const start = new Date(from);
        const { granularity, periods } = getTransactionReportingPeriods(start, asOf);
        expect(granularity).toBe(expected);
        expect(periods[0].start).toEqual(start);
        expect(periods.at(-1)?.end).toEqual(asOf);
        periods.slice(1).forEach((period, index) => expect(period.start.getTime() - periods[index].end.getTime()).toBe(1));
      }
    });
  });
});
