import type { InvestmentMetadataAssetTypeDto } from '../investments/dto/investment-metadata-response.dto';

export const mockInvestmentMetadata: InvestmentMetadataAssetTypeDto[] = [
  {
    id: 1,
    code: 'DEPOSIT',
    label: 'Deposit',
    accountingTreatment: 'INVESTMENT',
    categories: [
      {
        id: 9,
        code: 'BANK_DEPOSIT',
        label: 'Bank Deposit',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 10,
        code: 'FIXED_DEPOSIT',
        label: 'Fixed Deposit',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 11,
        code: 'RECURRING_DEPOSIT',
        label: 'Recurring Deposit',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
  {
    id: 2,
    code: 'EQUITY',
    label: 'Equity',
    accountingTreatment: 'INVESTMENT',
    categories: [
      {
        id: 12,
        code: 'STOCK',
        label: 'Stock',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 13,
        code: 'MUTUAL_FUND',
        label: 'Mutual Fund',
        accountingTreatment: 'INVESTMENT',
      },
      { id: 14, code: 'ETF', label: 'ETF', accountingTreatment: 'INVESTMENT' },
      {
        id: 15,
        code: 'INDEX_FUND',
        label: 'Index Fund',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
  {
    id: 3,
    code: 'DEBT',
    label: 'Debt',
    accountingTreatment: 'INVESTMENT',
    categories: [
      {
        id: 16,
        code: 'BOND',
        label: 'Bond',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 17,
        code: 'DEBT_MUTUAL_FUND',
        label: 'Debt Mutual Fund',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 18,
        code: 'GOVERNMENT_SECURITY',
        label: 'Government Security',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
  {
    id: 4,
    code: 'RETIREMENT',
    label: 'Retirement',
    accountingTreatment: 'INVESTMENT',
    categories: [
      { id: 19, code: 'PPF', label: 'PPF', accountingTreatment: 'INVESTMENT' },
      { id: 20, code: 'NPS', label: 'NPS', accountingTreatment: 'INVESTMENT' },
      { id: 21, code: 'EPF', label: 'EPF', accountingTreatment: 'INVESTMENT' },
      {
        id: 22,
        code: 'PENSION_PLAN',
        label: 'Pension Plan',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 40,
        code: 'SSY',
        label: 'Sukanya Samriddhi (SSY)',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
  {
    id: 5,
    code: 'INSURANCE',
    label: 'Insurance',
    accountingTreatment: null,
    categories: [
      {
        id: 23,
        code: 'LIFE_INSURANCE',
        label: 'Life Insurance',
        accountingTreatment: 'INSURANCE_SAVINGS',
      },
      {
        id: 24,
        code: 'ULIP',
        label: 'ULIP',
        accountingTreatment: 'INSURANCE_SAVINGS',
      },
      {
        id: 25,
        code: 'HEALTH_INSURANCE',
        label: 'Health Insurance',
        accountingTreatment: 'PROTECTION_EXPENSE',
      },
      {
        id: 36,
        code: 'LIC_MONEY_BACK',
        label: 'LIC Money Back',
        accountingTreatment: 'INSURANCE_SAVINGS',
      },
      {
        id: 37,
        code: 'ENDOWMENT',
        label: 'Endowment',
        accountingTreatment: 'INSURANCE_SAVINGS',
      },
      {
        id: 38,
        code: 'TERM_INSURANCE',
        label: 'Term Insurance',
        accountingTreatment: 'PROTECTION_EXPENSE',
      },
      {
        id: 39,
        code: 'RETURN_OF_PREMIUM_TERM',
        label: 'Return of Premium Term Insurance',
        accountingTreatment: 'INSURANCE_SAVINGS',
      },
    ],
  },
  {
    id: 6,
    code: 'COMMODITY',
    label: 'Commodity',
    accountingTreatment: 'INVESTMENT',
    categories: [
      {
        id: 26,
        code: 'GOLD',
        label: 'Gold',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 27,
        code: 'SILVER',
        label: 'Silver',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 28,
        code: 'COMMODITY_FUND',
        label: 'Commodity Fund',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
  {
    id: 7,
    code: 'REAL_ESTATE',
    label: 'Real Estate',
    accountingTreatment: 'INVESTMENT',
    categories: [
      {
        id: 29,
        code: 'PROPERTY',
        label: 'Property',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 30,
        code: 'REIT',
        label: 'REIT',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 31,
        code: 'LAND',
        label: 'Land',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
  {
    id: 8,
    code: 'ALTERNATIVE',
    label: 'Alternative',
    accountingTreatment: 'INVESTMENT',
    categories: [
      {
        id: 32,
        code: 'CRYPTO',
        label: 'Crypto',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 33,
        code: 'PRIVATE_EQUITY',
        label: 'Private Equity',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 34,
        code: 'COLLECTIBLE',
        label: 'Collectible',
        accountingTreatment: 'INVESTMENT',
      },
      {
        id: 35,
        code: 'OTHER_ALTERNATIVE',
        label: 'Other Alternative',
        accountingTreatment: 'INVESTMENT',
      },
    ],
  },
];
