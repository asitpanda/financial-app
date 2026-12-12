import { InvestmentEventType, type Prisma } from '@prisma/client';
import { adjustRecordedValue } from '../investment-cash-flow';

export async function syncInvestmentDerivedValues(
  transaction: Prisma.TransactionClient,
  investmentId: number,
  ledgerChanged = true,
) {
  const investment = await transaction.investment.findUnique({
    where: { id: investmentId },
    include: { assetTypeRef: true, assetCategoryRef: true },
  });
  if (!investment || investment.status.toLowerCase() === 'closed') return;

  const treatment = investment.accountingTreatmentOverride
    ?? investment.assetCategoryRef?.accountingTreatment
    ?? investment.assetTypeRef?.accountingTreatment
    ?? 'INVESTMENT';
  const asOf = new Date();
  const [contributions, withdrawals, income, benefits, latestEvent, latestSnapshot] = await Promise.all([
    transaction.investmentEvent.aggregate({
      where: {
        investmentId,
        status: 'CONFIRMED',
        eventDate: { lte: asOf },
        eventType: { in: treatment === 'INSURANCE_SAVINGS'
          ? [InvestmentEventType.CONTRIBUTION, InvestmentEventType.OPENING_BALANCE, InvestmentEventType.PREMIUM]
          : [InvestmentEventType.CONTRIBUTION, InvestmentEventType.OPENING_BALANCE] },
      },
      _sum: { amount: true },
    }),
    transaction.investmentEvent.aggregate({
      where: { investmentId, status: 'CONFIRMED', eventDate: { lte: asOf }, eventType: 'WITHDRAWAL_PRINCIPAL' },
      _sum: { amount: true },
    }),
    transaction.investmentEvent.aggregate({
      where: { investmentId, status: 'CONFIRMED', eventDate: { lte: asOf }, eventType: { in: ['INCOME_CREDIT', 'OPENING_INCOME_CREDIT'] } },
      _sum: { amount: true },
    }),
    transaction.investmentEvent.aggregate({
      where: { investmentId, status: 'CONFIRMED', eventDate: { lte: asOf }, eventType: 'BENEFIT_RECEIPT' },
      _sum: { amount: true },
    }),
    transaction.investmentEvent.findFirst({
      where: { investmentId, status: 'CONFIRMED', eventDate: { lte: asOf } },
      orderBy: [{ eventDate: 'desc' }, { id: 'desc' }],
    }),
    transaction.valuationSnapshot.findFirst({
      where: { investmentId, snapshotDate: { lte: asOf } },
      orderBy: [{ snapshotDate: 'desc' }, { id: 'desc' }],
    }),
  ]);

  const principalIn = contributions._sum.amount?.toNumber() ?? 0;
  const principalOut = withdrawals._sum.amount?.toNumber() ?? 0;
  const incomeAmount = income._sum.amount?.toNumber() ?? 0;
  const totalInvested = treatment === 'PROTECTION_EXPENSE' ? 0
    : !latestEvent && !ledgerChanged ? Number(investment.totalInvested ?? 0)
    : treatment === 'INSURANCE_SAVINGS' ? principalIn : principalIn - principalOut;
  const fallbackValue = treatment === 'INVESTMENT'
    ? Math.max(0, totalInvested + incomeAmount - (benefits._sum.amount?.toNumber() ?? 0))
    : 0;
  const subsequentEvents = latestSnapshot && treatment === 'INVESTMENT'
    ? await transaction.investmentEvent.findMany({
        where: {
          investmentId,
          status: 'CONFIRMED',
          eventDate: { gt: latestSnapshot.snapshotDate, lte: asOf },
        },
        select: { eventType: true, eventDate: true, status: true, amount: true },
      })
    : [];
  const snapshotValue = latestSnapshot
    ? adjustRecordedValue(
        latestSnapshot.marketValue,
        latestSnapshot.snapshotDate,
        asOf,
        subsequentEvents.map((event) => ({ ...event, amount: event.amount?.toNumber() ?? null })),
        treatment,
      )
    : null;

  await transaction.investment.update({
    where: { id: investmentId },
    data: {
      totalInvested,
      currentValue: treatment === 'PROTECTION_EXPENSE' ? 0 : snapshotValue?.value ?? fallbackValue,
      currentValueSource: latestSnapshot && treatment !== 'PROTECTION_EXPENSE'
        ? (snapshotValue?.adjusted ? 'estimated' : 'valuation_snapshot')
        : latestEvent ? 'manual' : null,
      lastValuationAt: latestSnapshot?.snapshotDate ?? latestEvent?.eventDate ?? null,
    },
  });
}