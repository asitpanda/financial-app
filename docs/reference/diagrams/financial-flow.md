# Financial Flow

## Investment contribution

```mermaid
flowchart TD
    CP[Contribution Plan]
    EE[EXPECTED CONTRIBUTION]
    PAY[Payment occurs]
    T[Transaction]
    CE[CONFIRMED CONTRIBUTION]
    AT[Accounting Treatment = INVESTMENT]
    TI[Increase totalInvested]
    R[Portfolio / Reporting]

    CP --> EE --> PAY
    PAY --> T
    PAY --> CE
    T -. linked .-> CE
    CE --> AT --> TI --> R
```

## Protection insurance premium

```mermaid
flowchart TD
    CP[Contribution / Premium Plan]
    EE[EXPECTED PREMIUM]
    PAY[Premium paid]
    T[Transaction]
    CE[CONFIRMED PREMIUM]
    AT[Accounting Treatment = PROTECTION_EXPENSE]
    EX[Expense increases]
    TI[totalInvested unchanged]

    CP --> EE --> PAY
    PAY --> T
    PAY --> CE
    T -. linked .-> CE
    CE --> AT
    AT --> EX
    AT --> TI
```

## Insurance-savings premium

```mermaid
flowchart TD
    CP[Contribution / Premium Plan]
    EE[EXPECTED PREMIUM]
    PAY[Premium paid]
    CE[CONFIRMED PREMIUM]
    AT[Accounting Treatment = INSURANCE_SAVINGS]
    TI[Qualifying contribution increases]
    VAL[Valuation remains independent]

    CP --> EE --> PAY --> CE --> AT --> TI
    AT -. does not imply .-> VAL
```

## Contractual benefit

```mermaid
flowchart TD
    B[InvestmentBenefit<br/>Expected]
    E[InvestmentEvent<br/>Actual realization]
    T[Transaction<br/>Cash received]

    B -. realized by .-> E
    E -. linked when cash moves .-> T
```

Expected benefits are not cash or investment value. Actual realization accepts
`BENEFIT_RECEIPT`, `WITHDRAWAL_PRINCIPAL` or retained `INCOME_CREDIT`; actual dates
cannot be future. Optional external payouts use `INVESTMENT` transactions with
an owned, same-currency destination, no source debit and no goal linkage. Retained
income cannot also create a bank receipt.

## Atomic investment commands

```mermaid
flowchart TD
    S[Investment or transaction service]
    W[Provider-selected workflow session]
    DB[Serializable database transaction]
    M[Request-local staged mock stores]
    F[Holding / events / transactions / goals / plans / benefits / valuations]
    OK[Commit together]
    FAIL[Failure or conflicting mock edit]
    DISCARD[Rollback or discard staged writes]

    S --> W
    W -->|postgres or supabase| DB
    W -->|mock| M
    DB --> F
    M --> F
    F -->|success| OK
    F --> FAIL --> DISCARD
```

Investment setup, update and cash-entry commands reuse service validation and
provider-selected repositories; this boundary is not a new financial feature or
data synchronization job. Mock commits are process-local and non-durable.

## Corrections and scheduled reopening

Correct a linked payment through its investment event. Amount/date/notes changes
update the linked transaction, goal effect and derived investment values together,
without changing the recurring template. Deleting a confirmed scheduled payment
also reopens its original due occurrence when earlier than the current next due
date (or when none remains). Advancement skips later paid/skipped occurrences.
Plan status is preserved; an invalid historical due date after a schedule edit
cannot be reopened. Benefit-owned activity cannot be reversed this way.

## Observed value versus estimated remaining value

```mermaid
flowchart LR
    V[Latest eligible snapshot<br/>zero is valid]
    C[Later confirmed contributions / retained income]
    R[Later confirmed withdrawals / benefit receipts]
    E[Funding-adjusted ordinary investment estimate<br/>floored at zero]
    G[Aggregate P/L<br/>remaining value + receipts - gross capital]

    V --> E
    C -->|increase| E
    R -->|decrease| E
    E --> G
```

The stored observation is unchanged. Date-only observations include the full UTC
day; opening imports are not applied again as later cash. Future facts are
excluded. Premiums do not establish insurance policy value, and protection
products have no investment value.

## Settlement and closure

```mermaid
flowchart LR
    D[Maturity date / expected benefit]
    A[Actual receipt recorded separately]
    C[Explicit benefit-driven closure]
    E[closedAt + closingBenefitId<br/>zero value + paused active plans]

    D -. not automatic cash or closure .-> A
    A -->|when closing| C --> E
```

Closure evidence is written atomically, cannot be future-dated or precede
confirmed activity, and is not inferred for legacy records. Received-benefit
financial correction/reversal remains deferred.
