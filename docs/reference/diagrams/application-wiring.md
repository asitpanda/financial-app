# Application Wiring

This diagram shows how a client component is wired through the frontend and backend layers to persistence. It describes implementation boundaries, not product requirements or visual design.

```mermaid
flowchart LR
    subgraph Client[React client]
        UI[Page or component]
        FORM[Form and Zod schema]
        HOOK[React Query hook]
        SERVICE[Feature service<br/>optional workflow]
        API[Feature API module]
        AXIOS[Axios client]
        CACHE[React Query cache]
        SELECTOR[Pure selector]
    end

    subgraph Server[NestJS server]
        CONTROLLER[Controller and DTO]
        GUARD[Auth guard]
        SERVER_SERVICE[Feature service]
        REPOSITORY[Stable repository]
        PORT[Datasource port]
        BINDING[Provider binding]
        PRISMA[Prisma adapter]
        MOCK[Mock adapter]
        WORKFLOW[FinancialWorkflowRepository<br/>internal unit of work]
        SESSION[Provider-selected workflow session]
    end

    subgraph Storage[Persistence]
        DATABASE[(PostgreSQL)]
        FIXTURES[(Shared process-local mock stores)]
    end

    UI --> FORM
    UI --> HOOK
    FORM --> HOOK
    HOOK --> SERVICE
    HOOK --> API
    SERVICE --> API
    API --> AXIOS
    AXIOS --> CONTROLLER
    CONTROLLER --> GUARD
    GUARD --> SERVER_SERVICE
    SERVER_SERVICE --> REPOSITORY
    REPOSITORY --> PORT
    PORT --> BINDING
    BINDING --> PRISMA
    BINDING --> MOCK
    PRISMA --> DATABASE
    MOCK --> FIXTURES
    SERVER_SERVICE --> WORKFLOW
    WORKFLOW --> SESSION
    SESSION -->|serializable transaction| PRISMA
    SESSION -->|staged writes and conflict checks| MOCK

    DATABASE --> CONTROLLER
    FIXTURES --> CONTROLLER
    CONTROLLER --> API
    API --> CACHE
    CACHE --> SELECTOR
    SELECTOR --> UI
```

## Boundary rules

- Components do not call Axios or implement persistence workflows.
- Hooks own React Query state and cache invalidation.
- API modules own HTTP communication only.
- Server services do not know whether the adapter is Prisma or mock.
- Provider selection happens in module dependency injection.
- Stable repositories depend on datasource ports, not concrete adapters.
- Prisma is the persistence source of truth for database-backed modes, with SQL-only constraints noted in [DATA_MODEL_AND_SCHEMA.md](../../DATA_MODEL_AND_SCHEMA.md#source-of-truth-order).
- Investment creation/update and contribution/withdrawal commands use the workflow session for coordinated lookups and writes, while retaining existing feature repositories and service rules.
- The optional database transaction handle is passed through to existing repository writes. Mock adapters see staged stores during the workflow and committed stores otherwise.
- Mock success publishes staged records together; failures discard them. No database connection, durable storage or cross-provider data copying is implied.
- This diagram shows the mandatory flow. Existing deviations and violations (for example the Auth, taxonomy and plan services) are listed in [ARCHITECTURE.md](../../ARCHITECTURE.md#existing-deviations-and-violations) and are not drawn here.

## Transactions server reads and writes

```mermaid
flowchart TB
    CLIENT[Existing authentication / validation / exception handling]
    CLIENT --> CTRL[TransactionsController]
    CTRL --> REPORT[GET /api/transactions/reporting<br/>Account + Period]
    CTRL --> GRID[GET /api/transactions<br/>Scope + grid filters / sorting / pagination]
    REPORT --> SVC[TransactionsService]
    GRID --> SVC
    SVC --> CALC[Pure TransactionCalculationEngine<br/>Loaded facts + explicit reporting dates]
    CALC --> HELPERS[Shared financial-movement rules<br/>Decimal cash sums / classification / debit-credit]
    CALC --> PERIOD[Existing period generator<br/>Explicit clock + IST boundaries]
    SVC --> REPO[Existing stable repositories]
    REPO --> PORT[Datasource ports]
    PORT --> DI[Existing provider-backed DI]
    DI --> PRISMA[Prisma adapter]
    DI --> MOCK[Mock adapter]
    PRISMA --> DB[(PostgreSQL)]
    MOCK --> STORES[(Shared mock stores)]
    DASH[DashboardService] --> SVC
    DASH --> ACC[FinancialAccountsService<br/>Explicit as-of balances / recorded cash history]
    ACC --> CALC
    ACC --> REPO
    SVC -->|financial commands only| WF[Existing FinancialWorkflowRepository]
    WF --> SESSION[Existing provider-selected atomic workflow]
    SESSION --> PRISMA
    SESSION --> MOCK
    PRISMA -->|existing derived investment synchronization| INV[InvestmentCalculationEngine]
    MOCK -->|existing derived investment synchronization| INV
```

Reporting is read-only. Grid reads calculate row balances but never call reporting aggregation. The investment analytics service remains investment-specific; cash reporting reuses its applicable period generator, not its fact-loading orchestration. No new reporting module, repository, table or provider conditional is introduced. The client consumes both endpoints independently (see [Transactions screen](../../DATA_VISUALIZATION_STANDARDS.md#transactions-screen)).