# System Context

```mermaid
flowchart TD
    U[User]

    U --> MM[Money Management]
    U --> WP[Wealth / Financial Products]
    U --> FG[Financial Goals]

    MM --> FA[Financial Accounts]
    MM --> T[Transactions]

    WP --> I[Investments / Policies]
    I --> E[Investment Events]
    I --> V[Valuation Snapshots]
    I --> P[Contribution / Premium Plans]
    I --> B[Investment Benefits]

    FG --> G[Goals]

    T --> ACCT[Accounting / Reporting]
    E --> ACCT
    V --> ACCT
    B --> ACCT

    ACCT --> CF[Cashflow]
    ACCT --> EX[Expenses]
    ACCT --> PF[Portfolio]
    ACCT --> NW[Net Worth]
    ACCT --> CV[Coverage]
```

Expected benefits and contribution plans supply reminders/commitments, not actual
cash or wealth. Current allocation excludes closed holdings; recorded lifetime
performance includes their cash history in separate currency groups with partial
coverage. Provider selection changes persistence, not these financial meanings;
mock data is not synchronized to a database.
