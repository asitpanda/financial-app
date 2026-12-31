import { generatePeriods } from '../investments/analytics/period-generator';
import type { TransactionScopeQuery } from './transaction.types';

export const TRANSACTION_REPORTING_TIMEZONE = 'Asia/Kolkata';
const OFFSET = 330 * 60_000;
const DAY = 86_400_000;
const local = (date: Date) => new Date(date.getTime() + OFFSET);
const instant = (date: Date) => new Date(date.getTime() - OFFSET);
const startOfDay = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

export function resolveTransactionPeriod(query: TransactionScopeQuery, asOf: Date) {
  if (!Number.isFinite(asOf.getTime())) throw new RangeError('The reporting date is invalid.');
  if (query.period && query.period !== 'custom' && (query.fromDate || query.toDate)) {
    throw new RangeError('Use either a period shortcut or explicit date boundaries.');
  }
  if (query.period === 'custom' && (!query.fromDate || !query.toDate)) {
    throw new RangeError('A custom period requires both date boundaries.');
  }
  const parse = (value: string, end: boolean) => {
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const date = dateOnly
      ? new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}+05:30`)
      : new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}+05:30`);
    if (!Number.isFinite(date.getTime()) || (dateOnly && local(date).toISOString().slice(0, 10) !== value)) {
      throw new RangeError('The transaction date range is invalid.');
    }
    return date;
  };
  const now = local(asOf);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  let from = query.fromDate ? parse(query.fromDate, false) : null;
  let to = query.toDate ? parse(query.toDate, true) : asOf;
  switch (query.period) {
    case 'last7': from = instant(new Date(startOfDay(now).getTime() - 6 * DAY)); break;
    case 'last30': from = instant(new Date(startOfDay(now).getTime() - 29 * DAY)); break;
    case 'thisMonth': from = instant(new Date(Date.UTC(year, month, 1))); break;
    case 'lastMonth':
      from = instant(new Date(Date.UTC(year, month - 1, 1)));
      to = instant(new Date(Date.UTC(year, month, 1) - 1));
      break;
    case 'thisYear': from = instant(new Date(Date.UTC(year, 0, 1))); break;
    case 'currentFinancialYear':
    case 'previousFinancialYear': {
      const firstYear = year - (month < 3 ? 1 : 0) - (query.period === 'previousFinancialYear' ? 1 : 0);
      from = instant(new Date(Date.UTC(firstYear, 3, 1)));
      if (query.period === 'previousFinancialYear') to = instant(new Date(Date.UTC(firstYear + 1, 3, 1) - 1));
    }
  }
  if (from && from > to) throw new RangeError('The transaction date range is invalid.');
  if (to > asOf) to = asOf;
  if (from && from > to) throw new RangeError('The reporting period starts after the reporting date.');
  return { from, to, asOf };
}

export type TransactionReportingRange = ReturnType<typeof resolveTransactionPeriod>;

export function getTransactionReportingPeriods(from: Date, to: Date) {
  const days = (to.getTime() - from.getTime()) / DAY;
  const granularity = days <= 62 ? 'DAY' : days <= 3 * 366 ? 'MONTH' : 'YEAR';
  if (granularity === 'DAY') {
    const periods: Array<{ key: string; label: string; start: Date; end: Date }> = [];
    for (let day = startOfDay(local(from)); instant(day) <= to; day = new Date(day.getTime() + DAY)) {
      const key = day.toISOString().slice(0, 10);
      periods.push({ key, label: key, start: new Date(Math.max(from.getTime(), instant(day).getTime())),
        end: new Date(Math.min(to.getTime(), instant(day).getTime() + DAY - 1)) });
    }
    return { granularity, periods };
  }
  const periods = generatePeriods([], {
    range: 'ALL', calendar: 'FISCAL',
    from: local(from), to: local(to), granularity, fiscalYearStartMonth: 3,
  }, local(to)).map((period) => ({
    key: period.key, label: period.label,
    start: new Date(Math.max(from.getTime(), instant(period.startDate).getTime())),
    end: new Date(Math.min(to.getTime(), instant(period.endDate).getTime())),
  }));
  return { granularity, periods };
}
