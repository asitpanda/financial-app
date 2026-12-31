import type { TransactionType } from '@prisma/client';
import type { CreateTransactionDto } from './dto/create-transaction.dto';
import type { ListQuery, ListResult } from '../common/listing/listing.types';

export type TransactionPeriod = 'all' | 'custom' | 'last7' | 'last30' | 'lastMonth' |
  'thisMonth' | 'thisYear' | 'currentFinancialYear' | 'previousFinancialYear';

export interface TransactionScopeQuery {
  accountId?: number;
  period?: TransactionPeriod;
  fromDate?: string;
  toDate?: string;
}

export interface TransactionListQuery extends ListQuery, TransactionScopeQuery {
  search?: string;
  type?: TransactionType;
  categoryId?: number;
  sortBy?: 'date' | 'amount' | 'createdAt';
  sortDirection?: 'asc' | 'desc';
}

export type TransactionListRow = TransactionRecord & {
  debitAmount: number | null;
  creditAmount: number | null;
  balanceAfter: number | null;
  accountBalancesAfter: TransactionAccountBalanceAfter[];
  financialClassification: string;
  financialUnavailableReason: string | null;
};

export interface TransactionAccountBalance {
  accountId: number;
  accountName: string;
  currency: string | null;
  balance: number | null;
}

export interface TransactionAccountBalanceAfter extends TransactionAccountBalance {
  debitAmount: number | null;
  creditAmount: number | null;
}

export type TransactionListResult = ListResult<TransactionRecord>;

export type TransactionRecord = {
  id: number;
  userId: number;
  type: TransactionType;
  amount: number;
  categoryId: number | null;
  categoryLabelSnapshot: string | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  sourceAccountId: number | null;
  destinationAccountId: number | null;
  date: Date;
  notes: string | null;
  goalId: number | null;
  createdAt: Date;
  updatedAt: Date;
  investment?: {
    id: number;
    name: string;
    institutionName: string | null;
  } | null;
  investmentEventType?: string | null;
  investmentAccountingTreatment?: string | null;
};

export type TransactionGoalDeltaSource = {
  goalId?: number | string | null;
  type?: string;
  amount?: number | null;
};

export type TransactionReferenceCheckInput = Partial<TransactionPersistedWriteData> & {
  categoryId?: number | string | null;
  goalId?: number | string | null;
  sourceAccountId?: number | string | null;
  destinationAccountId?: number | string | null;
};

export type TransactionPersistedWriteData = {
  userId?: number;
  type?: TransactionType;
  amount?: number;
  categoryId?: number | null;
  categoryLabelSnapshot?: string | null;
  sourceAccountId?: number | null;
  destinationAccountId?: number | null;
  date?: Date;
  notes?: string | null;
  goalId?: number | null;
};

export type TransactionCreateData = TransactionPersistedWriteData & {
  userId: number;
  type: TransactionType;
  amount: number;
  categoryId?: number | null;
  categoryLabelSnapshot?: string | null;
  date: Date;
};

export type TransactionUpdateData = TransactionPersistedWriteData;
export type TransactionLike = TransactionRecord;
