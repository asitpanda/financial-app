import type { Prisma } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { InvestmentCalculationEngine } from '../calculation/investment-calculation.engine';

const calculationEngine = new InvestmentCalculationEngine();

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
  const [events, latestSnapshot] = await Promise.all([
    transaction.investmentEvent.findMany({
      where: { investmentId, status: 'CONFIRMED', eventDate: { lte: asOf } },
      orderBy: [{ eventDate: 'desc' }, { id: 'desc' }],
      select: { eventType: true, eventDate: true, status: true, amount: true },
    }),
    transaction.valuationSnapshot.findFirst({
      where: { investmentId, snapshotDate: { lte: asOf } },
      orderBy: [{ snapshotDate: 'desc' }, { id: 'desc' }],
    }),
  ]);

  const position = calculationEngine.resolvePosition({
    holding: {
      accountingTreatment: treatment,
      status: investment.status,
      legacyNetInvested: events.length === 0 && !ledgerChanged ? Number(investment.totalInvested ?? 0) : 0,
      capitalHistoryComplete: true,
    },
    events: events.map((event) => ({ ...event, amount: event.amount?.toNumber() ?? null })),
    snapshots: latestSnapshot ? [latestSnapshot] : [],
  }, asOf);
  if (position.valuation.value == null || position.flows.incompleteAmountCount > 0) {
    throw new BadRequestException(`Investment ${investmentId}: derived values cannot be synchronized from incomplete financial evidence.`);
  }
  const snapshotBacked = position.valuation.basis === 'SNAPSHOT' || position.valuation.basis === 'SNAPSHOT_ADJUSTED';

  await transaction.investment.update({
    where: { id: investmentId },
    data: {
      totalInvested: position.netInvested,
      currentValue: position.valuation.value,
      currentValueSource: snapshotBacked
        ? position.valuation.basis === 'SNAPSHOT_ADJUSTED' ? 'estimated' : 'valuation_snapshot'
        : events.length ? 'manual' : null,
      lastValuationAt: position.valuation.snapshotDate ?? events[0]?.eventDate ?? null,
    },
  });
}