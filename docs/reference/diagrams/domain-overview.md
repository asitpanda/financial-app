# Domain Overview

```mermaid
flowchart LR
    U[User]

    U --> FA[FinancialAccount]
    U --> I[Investment]
    U --> G[Goal]
    U --> C[Category]

    FA --> T[Transaction]

    I --> IE[InvestmentEvent]
    I --> CP[InvestmentContributionPlan]
    I --> VS[ValuationSnapshot]
    I --> IB[InvestmentBenefit]
    I --> TAX[User taxonomy bucket - optional organization]
    I --> META[Asset type and category metadata]

    META --> AT[Accounting Treatment]
    I -. optional per-holding override .-> AT
    AT --> AP[Accounting Policy]

    T -. optional link .-> IE
    T -. goal funding .-> G
    IB -. realized by .-> IE
    I -. optional final settlement evidence .-> IB

    AP --> PR[Portfolio / Expense / Net Worth / Cashflow]
```

## Responsibility summary

```text
FinancialAccount          = where money is held
Transaction               = cash movement
Investment                = financial-product ownership/lifecycle
InvestmentEvent           = product financial activity
ContributionPlan          = expected recurring activity
ValuationSnapshot         = observed value
InvestmentBenefit         = contractual future entitlement
Product Taxonomy          = optional user organizational bucket (not the source of behavior)
Asset type/category meta  = product classification and default accounting treatment
AccountingTreatment       = financial behavior policy (override, then category, then type)
Goal                      = financial objective
```

Benefits have expected/received/cancelled states; only actual realization events
contribute to cash history. `closedAt` and the optional unique `closingBenefitId`
record closure evidence separately from maturity and benefit ownership. Gross
contributions, receipts and lifetime P/L are derived reporting facts, not separate
holding balances. See the [ER diagram](../er-diagrams/INVESTMENT_ER_DIAGRAM.md)
for persisted relationships.
