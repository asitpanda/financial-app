# Technical Architecture

> **Scope:** Technical understanding of the client, server, persistence, runtime flows, and extension boundaries.

**Prefer diagrams?** Start with [Architecture and Business at a Glance](./reference/diagrams/README.md) for the visual overview and links to detailed business flows, application wiring and entity relationships.

This document describes how the application is structured and how its parts interact. It does not define product requirements, UX specifications or financial formulas. Product scope is in [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md), financial rules and calculation ownership are in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md), display behavior is in [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md), and persistence contracts are in [DATA_MODEL_AND_SCHEMA.md](./DATA_MODEL_AND_SCHEMA.md).

## Architecture contract

Read this section before adding or moving server or client code. Every statement carries one of six classifications, which are never mixed:

| Classification | Meaning |
|---|---|
| **Mandatory rule** | A rule every change must follow. Approved by [DEC-001](./DECISIONS.md#dec-001-docs-first-knowledge-architecture) and [DEC-003](./DECISIONS.md#dec-003-reuse-first-governance-and-approval-boundary), or established by the standing repository instructions. |
| **Verified current implementation** | How the code works today, confirmed in source at revision `7208db5ee84ef48360a46ac98209140e85055936`. Not runtime-tested. |
| **Deviation** | A structural difference from a mandatory rule that has not been shown to cause incorrect behavior. It needs a classification decision; it is not automatically a defect. |
| **Evidence-supported violation** | A source-proven breach of a mandatory rule with a boundary or correctness consequence. |
| **Approved exception** | A deviation explicitly approved in [DECISIONS.md](./DECISIONS.md). **None exists.** |
| **Proposed change** | A change that is not approved and not implemented. |

### Mandatory rules

1. **Class and dependency flow.** `Controller → Service → Stable Repository → Datasource Port → Prisma/Mock Adapter`. The Prisma adapter serves the `postgres` and `supabase` providers. Services depend on stable repositories, never directly on Prisma or a mock adapter.
2. **Responsibilities.** Controllers own HTTP concerns (routes, guards, DTO binding, response mapping). Services own application workflows: they retrieve financial facts through repositories, orchestrate cross-feature work and call calculation components. Calculation components own authoritative financial calculations. Repositories and ports own persistence abstraction. Adapters own persistence mapping and no business semantics.
3. **Single ownership of financial calculations.** Each financial rule has exactly one authoritative owner, recorded in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md). Other code calls that owner. Do not add parallel or duplicate calculations in controllers, adapters, other services or presentation components.
4. **Calculation purity.** A calculation component receives facts and an explicit `asOf` and has no persistence, ambient clock or randomness. Services load facts and pass the cutoff in.
5. **Reuse first, minimum necessary code.** Before creating a class, method, service, repository, helper or API, verify that no existing responsibility satisfies the need, and extend the authoritative owner where appropriate. Do not add speculative abstractions, unnecessary wrappers, unrelated refactoring or duplicate business logic. Explicit approval is required for material changes to architecture, financial rules, persistence contracts or public API behavior; routine implementation inside an established contract needs none.
6. **Provider independence and parity.** Provider selection happens once, in module dependency injection. Services contain no provider conditionals. Mock and Prisma adapters preserve one feature-facing shape and behavior contract; report provider limitations rather than returning misleading success.
7. **Atomic financial workflows.** Related financial writes (transactions, events, goal effects, balances, derived values) commit together, through the `FinancialWorkflowRepository` session or an adapter-level transaction. Retryable operations are idempotent where practical.
8. **Derived-value synchronization.** Persisted derived investment values are synchronized on financial writes by the shared synchronization functions, which call the calculation engine. Adapters persist the output; they do not hold a separate valuation formula.
9. **Frontend consumes results.** Components use hooks and selectors, never Axios or feature API modules directly. Selectors derive display data. Components do not implement independent financial formulas.
10. **Ownership and scoping.** Every user-scoped identifier is checked against the authenticated user on the server.

### Verified current implementation

- **Provider binding:** `server/src/database/db-provider.ts` (`resolveDbProvider`, `createProviderBackedBinding`) selects the Prisma or mock adapter for each feature datasource token in module DI. `server/src/app.module.ts` registers feature modules.
- **Fact retrieval and calculation:** services load facts through repositories and feature services, then call a calculation owner. Examples: `InvestmentsService` loads holdings, events, snapshots and benefits and calls `InvestmentCalculationEngine`; `AnalyticsEngineService.loadFacts` loads events and snapshots for period analytics; `TransactionsService` loads the full ledger and accounts and calls `TransactionCalculationEngine`; `DashboardService` composes `InvestmentsService`, `FinancialAccountsService`, `TransactionsService` and `GoalsService` and never reads their adapters.
- **Write coordination:** `FinancialWorkflowRepository` (`read`, `run`) provides a provider-selected session. The Prisma implementation runs a serializable transaction; the mock implementation stages request-local stores and publishes on success. Event correction, benefit realization and valuation writes use adapter-level transactions, and mock adapters use a separate synchronous rollback helper. Both mock mechanisms exist. See [P-07](./FINANCIAL_RULES.md#p-07-atomic-workflows-replay-and-provider-parity).
- **Derived-value synchronization:** `syncInvestmentDerivedValues` (Prisma) and `syncMockInvestmentDerivedValues` (mock) call the engine and persist its output inside the caller's transaction ([C33](./FINANCIAL_RULES.md#c33-derived-value-synchronization)).
- **Stable repositories** are mostly forwarding facades over the datasource port. That is the intended shape, not a deviation.

### Existing deviations and violations

No entry below is an approved exception. Classification of the deviations is pending [DEC-015](./DECISIONS.md#dec-015-classification-of-existing-architectural-deviations). Details and evidence are in [KNOWN_GAPS.md](./KNOWN_GAPS.md).

| Boundary | Evidence | Classification | Finding |
|---|---|---|---|
| Service branches on provider and uses Prisma directly | `server/src/auth/auth.service.ts` | Evidence-supported violation (rules 1, 6) | F04 |
| Service queries metadata through Prisma, also in mock mode | `server/src/investment-asset-taxonomy/investment-asset-taxonomy.service.ts` | Evidence-supported violation (rules 1, 6) | F04 |
| Service queries a Prisma transaction handle | `server/src/investment-contribution-plans/investment-contribution-plans.service.ts#assertOwnedInvestment` | Evidence-supported violation (rule 1; contradicts the stated service-never-queries-the-handle behavior) | F04 |
| Preferences service injects the datasource with no stable repository | `server/src/user-preferences/user-preferences.service.ts` | Deviation (structural; no incorrect behavior shown) | F04 |
| Workflow session forwards an optional Prisma transaction handle into repository and service signatures | `server/src/financial-workflows/financial-workflow.port.ts` | Deviation (documented compatibility; pending classification) | F04 |
| Affordability balance is read outside the write's unit of work | `server/src/transactions/transactions.service.ts#validateSourceAccountBalance` | Deviation (relates to rule 7; whether it breaks atomicity under concurrency is Unverified) | F03 |
| Mock standalone event creation lacks Prisma's occurrence handling and rollback | `server/src/investment-events/repositories/event.mock.repository.ts` | Evidence-supported violation (rules 6, 7) | F02 |
| Account balance computed by parallel formulas | `server/src/financial-accounts/financial-accounts.service.ts` versus `server/src/transactions/transaction-calculation.engine.ts` | Evidence-supported violation (rule 3) | D01 |
| Cadence arithmetic copied into adapters | `server/src/investment-contribution-plans/repositories/contribution-plan.prisma.repository.ts`, `server/src/investment-contribution-plans/repositories/contribution-plan.mock.repository.ts` | Evidence-supported violation (rule 3) | D02 |
| `AnalyticsEngineService` mixes fact loading, calculation and a clock read | `server/src/investments/analytics/analytics-engine.service.ts` | Deviation from rule 4 (the per-holding engine itself complies) | F13 |
| Client components call API modules directly | `client/src/features/transactions/components/TransactionCreateDrawer.tsx`, `client/src/features/accounts/components/FinancialAccountFormDrawer.tsx` | Evidence-supported violation (rule 9) | F07 |
| Client selectors own financial aggregation (insurance, expected receipts) | `client/src/features/investments/investments.selectors.ts` | Deviation (rules 3, 9; pending classification) | C29, C30 |
| Alternate client performance formulas | `client/src/features/investments/investments.selectors.ts` | Deviation (reachability Unverified) | D04 |
| Two mock atomicity mechanisms | `server/src/mockdata/mock-unit-of-work.ts`, `server/src/mockdata/financial-state.ts` | Deviation (both documented; no defect shown) | F02 |

### Proposed future changes

None are approved. Candidate changes arise only through findings in [KNOWN_GAPS.md](./KNOWN_GAPS.md) and decisions in [DECISIONS.md](./DECISIONS.md).

### Extension points

The major reusable architectural components. Use these before creating new ones. This is not a catalog of every class.

| Component | Source | Responsibility | Public entry points |
|---|---|---|---|
| `InvestmentCalculationEngine` | `server/src/investments/calculation/investment-calculation.engine.ts` | Per-holding flows, valuation, position and series | `classifyFlows`, `resolveValuation`, `resolvePosition`, `resolveSeries` |
| `AnalyticsEngineService` | `server/src/investments/analytics/analytics-engine.service.ts` | Period analytics, wealth bridge, recorded wealth | `loadFacts`, `calculate`, `calculateWealthGrowth`, `calculateRecordedWealthHistory` |
| Wealth reconciliation | `server/src/investments/analytics/analytics.types.ts` | Bridge identities and attribution | `reconcileWealthGrowth` |
| Period generator | `server/src/investments/analytics/period-generator.ts` | UTC month and fiscal periods | `generatePeriods`, `getFiscalYearStart` |
| `TransactionCalculationEngine` | `server/src/transactions/transaction-calculation.engine.ts` | Ledger balances, row projection, cash reporting | `balancesAt`, `resolveRow`, `report` |
| Financial movement helpers | `server/src/transactions/financial-movement.ts` | Cash legs, classification, Dashboard movement | `getAccountCashMovement`, `classifyFinancialMovement`, `calculateFinancialMovement`, `sumCashAmounts` |
| Reporting periods | `server/src/transactions/transaction-reporting-period.ts` | IST periods and bucket choice | `resolveTransactionPeriod`, `getTransactionReportingPeriods` |
| `RecurringScheduleCalculator` | `server/src/investment-contribution-plans/recurring-schedule-calculator.service.ts` | Due-date arithmetic | `calculateDueDates`, `firstDueDateOnOrAfter`, `firstUnsettledDueDate` |
| Goal progress helper | `server/src/goals/goal-progress.ts` | Linked transaction effect on goal progress | `resolveGoalTransactionDelta` |
| Reporting orchestration | `server/src/investments/investments.service.ts` | Fact loading and shared resolver for Dashboard and Investments | `loadReportingFacts`, `createPositionResolver`, `calculateDashboardPosition` |
| `FinancialWorkflowRepository` | `server/src/financial-workflows/financial-workflow.repository.ts` | Provider-selected unit of work | `read`, `run` (port in `financial-workflow.port.ts`) |
| Mock unit of work | `server/src/mockdata/mock-unit-of-work.ts`, `server/src/mockdata/financial-state.ts` | Staged stores; synchronous rollback helper | `runMockUnitOfWork`, `withMockFinancialTransaction` |
| Provider binding | `server/src/database/db-provider.ts` | Adapter selection | `resolveDbProvider`, `createProviderBackedBinding` |
| Derived-value synchronization | `server/src/investments/repositories/investment-valuation.ts`, `server/src/investments/repositories/investment-mock-valuation.ts` | Persist engine output on writes | `syncInvestmentDerivedValues`, `syncMockInvestmentDerivedValues` |
| Benefit workflow | `server/src/investment-benefits/investment-benefits.service.ts` | Realization and closure | `realize`, `quickRealize` |
| Shared UI | `client/src/components/common/` (`SectionCard`, `CardInfoButton`, `KpiCard`, `DataTable`, `FilterBar`), `client/src/components/drawers/AppDrawer.tsx` | Cards, KPIs, grids, drawers | See [visualization standards](./DATA_VISUALIZATION_STANDARDS.md#implemented-screen-specifications) |
| Theme and colors | `client/src/colors.ts`, `client/src/theme/createAppTheme.ts` | All UI and chart colors | `CHART_TOOLTIP_COLORS`, `getStableSeriesColorMap` |
| Formatters | `client/src/utils/currency.ts`, `client/src/utils/date.ts` | Currency and date display preferences | `formatCurrency`, `useCurrencyFormatter`, `formatDate`, `useDateFormatter` |

### API contract locations

Transport shapes are owned by controllers, DTOs and client types; Swagger is served at `/api/docs`. This document owns the non-obvious semantics: [transaction collection](#transaction-collection-contract), [transaction reporting](#transaction-reporting-contract), [investment API contract](#investment-api-contract-changes) and [main Dashboard analytics](#main-dashboard-analytics).

## 1. System shape

My Financial is a React client backed by a NestJS API and PostgreSQL persistence. The same server feature contracts support deterministic mock adapters for local development and tests.

```text
User
  -> React client
    -> Axios API client
      -> NestJS controller
        -> NestJS service
          -> stable repository
            -> datasource port
              -> Prisma adapter or mock adapter
                -> PostgreSQL or fixture state
```

The main technical boundaries are:

- **Client:** feature UI, forms, query cache, selectors, and HTTP integration.
- **Server:** authentication, DTO validation, application workflows, provider-independent repositories, and error normalization.
- **Persistence:** Prisma schema, SQL scripts, migrations, and provider adapters.
- **Reference data:** metadata and taxonomy used to classify financial products without embedding classification rules in UI code.

UI shell, shared card, KPI, grid and taxonomy-entry behavior is specified in [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md#application-shell-and-shared-components).

Multi-step investment writes use `FinancialWorkflowRepository` and a provider-selected session for transactional lookups and repository writes. Services retain the application rules; database adapters bind writes to a serializable Prisma transaction. Mock adapters use request-local staged financial stores, publish changes only on success, and reject conflicting edits without exposing partial writes. Mock classification metadata mirrors the SQL seed categories and is shared by validation and mock investment persistence.

This is an internal unit-of-work boundary used by Investments and Transactions, not a new product module, HTTP API or background synchronization job. Its session forwards an optional Prisma transaction handle to existing repositories and services for compatibility; services are intended not to query that handle (one known exception, see [existing deviations](#existing-deviations-and-violations)). Mock stores are shared across adapters in one process, not durable or copied to/from a database.

See [system context](./reference/diagrams/system-context.md), [domain overview](./reference/diagrams/domain-overview.md), [financial flow](./reference/diagrams/financial-flow.md), and [application wiring](./reference/diagrams/application-wiring.md).

## 2. Technology stack

### Client

- React 19
- TypeScript
- TanStack React Query
- React Hook Form
- Zod
- Zustand
- Axios
- MUI and Tailwind

### Server

- NestJS
- TypeScript
- Prisma
- PostgreSQL
- JWT authentication
- Swagger/OpenAPI

## 3. Backend architecture

### Standard feature layering

```text
Controller
  -> Service
    -> Stable Repository (<feature>.repository.ts)
      -> DataSource Port (<feature>.datasource.port.ts)
        -> Prisma Adapter (<feature>.prisma.repository.ts)
        -> Mock Adapter (<feature>.mock.repository.ts)
```

Responsibilities:

- **Controller:** route mapping, authentication guards, DTO binding, and HTTP responses.
- **Service:** application rules, workflow orchestration, and cross-feature operations.
- **Stable repository:** service-facing persistence entry point; contains no provider conditionals.
- **Datasource port:** contract shared by persistence implementations.
- **Prisma adapter:** database-backed persistence for `postgres` and `supabase`.
- **Mock adapter:** deterministic fixture-backed behavior for `mock`.

### Provider selection

`DB_PROVIDER` supports:

- `mock`: resolves mock datasource adapters.
- `postgres`: resolves Prisma-backed adapters.
- `supabase`: follows the same Prisma-backed path as `postgres`.

Provider normalization and binding are centralized in `server/src/database/db-provider.ts`. Services must not branch on the provider. Module dependency injection selects the adapter once.

```text
ConfigService(DB_PROVIDER)
  -> resolveDbProvider
    -> createProviderBackedBinding
      -> feature datasource token
        -> stable repository
          -> service
            -> controller
```

Datasource tokens use uppercase snake case, for example `TRANSACTION_DATA_SOURCE` and `INVESTMENT_DATA_SOURCE`.

### Backend feature structure

```text
<feature>/
  <feature>.controller.ts
  <feature>.service.ts
  <feature>.module.ts
  dto/
  repositories/
    <feature>.repository.ts
    <feature>.datasource.port.ts
    <feature>.prisma.repository.ts
    <feature>.mock.repository.ts
```

Feature folders use kebab-case for multi-word names. The active modules are registered from `server/src/app.module.ts`.

### Folder ownership agreement

- A server feature owns its NestJS module, controller, service, DTOs, repositories, datasource port, adapters, and persistence-facing types.
- A client feature owns its page, components, API module, hooks, schemas, selectors, mappers, services, and feature types.
- Shared code belongs in shared `common`, `components`, `utils`, or `types` areas only when it is genuinely used by multiple features.
- A server service depends on a stable repository, never directly on Prisma or a mock adapter.
- A client component depends on hooks and selectors, never directly on Axios or a feature API module.
- Cross-feature work is coordinated through service/module dependencies on the server and API/hooks on the client.
- Provider-specific behavior stays in dependency-injection bindings and adapters.
- Database-backed and mock adapters must preserve the same feature-facing record shape and behavior contract.

### Feature example: transactions

The transactions feature demonstrates the agreed structure on both sides of the application.

Server:

```text
server/src/transactions/
  transactions.module.ts
  transactions.controller.ts
  transactions.service.ts
  transaction.types.ts
  dto/
    create-transaction.dto.ts
    update-transaction.dto.ts
    record-contribution.dto.ts
    record-withdrawal.dto.ts
  repositories/
    transaction.repository.ts
    transaction.datasource.port.ts
    transaction.prisma.repository.ts
    transaction.mock.repository.ts
```

The server wiring is:

```text
TransactionsController
  -> TransactionsService
    -> TransactionRepository
      -> TRANSACTION_DATA_SOURCE
        -> TransactionPrismaRepository -> PrismaService -> PostgreSQL
        -> TransactionMockRepository -> mock data
```

`TransactionsModule` registers the controller, service, repository implementations, related feature modules, and the provider-backed datasource binding. The controller maps HTTP routes and DTOs; the service coordinates workflows such as recording a contribution; the repository hides the selected persistence adapter.

Client:

```text
client/src/features/transactions/
  Transactions.tsx
  components/
    TransactionViewDrawer.tsx
    TransactionsAddEditDrawer.tsx
  transaction.types.ts
  transactions.api.ts
  transactions.schema.ts
  transactions.selectors.ts
  transactions.service.ts
  useTransactions.ts
```

The client wiring is:

```text
Transactions.tsx / feature components
  -> useTransactions.ts
    -> transactions.service.ts (only for workflow orchestration)
    -> transactions.api.ts
      -> api/client.ts
        -> /api/transactions
          -> server TransactionsController
```

`useTransactions.ts` owns React Query keys, mutations, loading/error state, and invalidation. `transactions.api.ts` owns HTTP calls. `transactions.schema.ts` owns form validation. Selectors derive display data without making API calls. The feature service is used only where save behavior needs orchestration.

### Transaction collection contract

`GET /api/transactions` is exclusively paginated, like the Investments collection. The former `/api/transactions/list` route and unpaginated collection response are removed without a compatibility alias. `TransactionListQueryDto` provides `page=1`, `limit=25` by default (limit 1–100), with `search`, `accountId`, `type`, `categoryId`, `period`, `fromDate`, `toDate`, `sortBy` (`date`, `amount`, `createdAt`) and `sortDirection` (`asc`, `desc`). Default ordering is recorded date descending with descending ID as a tie-breaker. Invalid query values are rejected; reads remain authenticated and user-scoped.

The response is `{ data, pagination }`, with no `summary`. Pagination contains `page`, `limit`, `total`, `totalPages`, `hasNextPage`; each row retains transaction fields and nullable `debitAmount`, `creditAmount`, `balanceAfter`. Rows add `accountBalancesAfter: [{ accountId, accountName, currency, balance, debitAmount, creditAmount }]`, `financialClassification` and nullable `financialUnavailableReason`. Full-ledger balances use date ascending, then ID ascending, independent of search, category, type, display sort or pagination. All Accounts transfers have zero external row-level debit/credit and both affected balance entries; their scalar `balanceAfter` is null. Each balance entry includes that account's actual nullable debit/credit movement, resolved by the existing account cash-movement helper, so the grid can display both transfer legs without inventing directions or treating transfers as external cash flows. An account-filtered row contains only that account's balance and applicable transfer debit/credit. Amount is unchanged. Unknown balances are null, not zero; a missing historical balance does not hide an otherwise verifiable movement. Paginated rows also project nullable `categoryName`, `categoryIcon`, `categoryColor` from the owner's existing category; these are current presentation fields, not historical snapshots. The original `categoryLabelSnapshot` is unchanged and remains the first-choice label. Legacy rows without a linked category retain case-insensitive snapshot-name enrichment; Prisma limits that fallback read to unresolved labels in the returned page, not the entire category collection. Missing categories use the existing transaction-type icon and theme-primary color fallback. Prisma selects the linked category with each page; the mock adapter shares the live category store with Category CRUD. Server-internal full-ledger reads remain available for reporting and do not become paginated Dashboard calculations; the separate date-range and individual CRUD contracts are unchanged. Consumers needing complete recorded activity use the bounded-page history helper described in the [visualization standards](./DATA_VISUALIZATION_STANDARDS.md#transactions-screen).

### Transaction reporting contract

`GET /api/transactions/reporting` is an independent, authenticated read under the existing controller. It accepts only `accountId`, `period`, `fromDate` and `toDate`; grid filters, sort and pagination are rejected. Omitted account means all owned accounts, including inactive accounts. Both endpoints resolve the same period rules:

- `all` (default), `last7`, `last30`, `lastMonth`, `thisMonth`, `thisYear`, `currentFinancialYear`, `previousFinancialYear`, and `custom`.
- Financial years start April 1 in `Asia/Kolkata`. Shortcuts cannot accompany explicit boundaries; `custom` requires both boundaries. Explicit open-ended boundaries remain supported without a shortcut.
- Date-only boundaries include the complete IST day; ISO timestamps retain their supplied offset, or use IST when no offset is supplied. Invalid calendar dates are rejected rather than normalized into another month. Actual reporting and grid reads end no later than their service-supplied reporting time. A future-only or inverted range is rejected.

| Response node | Contract |
|---|---|
| `context` | `accountId`, `accountIds`, nullable `currency`, `multiCurrency`, effective `from`/`to`, `asOf`, `timezone`, `fiscalYearStartMonth`, `granularity`, nullable `availableFrom`, `historyQuality: partial`, `unavailableReasons` |
| `kpis` | Nullable `openingBalance`, `moneyIn`, `moneyOut`, `closingBalance` |
| `netCashMovement` | Nullable Money In minus Money Out |
| `cashBalanceTrend` | `{ date, balance, position }[]`; opening point is before the inclusive start and period closing points are as-of values. `position` distinguishes opening from closing, including identical endpoint timestamps |
| `cashFlowTrend` | `{ key, label, from, to, moneyIn, moneyOut }[]`; non-overlapping inclusive buckets |
| `financialMovementBreakdown` | `moneyIn` and `moneyOut` arrays of `{ key, label, amount, percentage }`; percentages are null for zero or unavailable totals |

Ranges up to 62 days use daily buckets; up to 3 x 366 days use monthly buckets; longer ranges use fiscal-year buckets. Monthly/yearly generation reuses the existing investment period generator with an explicit clock and shifted IST calendar boundaries. Every bucket is clipped to the actual reporting range.

`TransactionsService` loads owned facts through existing repositories and delegates to a pure, input-driven `TransactionCalculationEngine`. It reuses financial-movement classification, account debit/credit rules and decimal cash summation. The engine has no database access, implicit clock or persistence effects. Linked investment-event type and resolved accounting treatment distinguish premiums and benefits from ordinary income/expenses; events are evidence, not additional cash rows. Opening imports and retained income are non-cash. Internal transfers cancel in consolidated reporting; selected-account breakdowns include incoming/outgoing transfers.

Reporting totals, charts and breakdowns share those facts and rules. Grid requests resolve only row financial columns, never reporting datasets. Historical corrections automatically affect subsequent calculated balances on the next read; no stored running balances or reporting tables are introduced. A requested opening predating account onboarding remains null even if the closing balance and period flows are known. Missing/deleted links, invalid facts or unconverted currencies expose unavailable values and reasons rather than partial successful totals. Facts are current mutable records, not an immutable audit trail.

Main Dashboard passes an explicit `asOf` into account balance reads, sharing the transaction cash engine with recorded account history. Legacy current-balance reads used by existing write validation retain their existing behavior. Dashboard cash still uses the active-account cohort; Transactions All Accounts includes inactive accounts, so reconciliation requires equivalent cohorts and timestamps. Investment valuation remains exclusively with `InvestmentCalculationEngine`; the investment-specific `AnalyticsEngineService` is not invoked merely to build cash reports. Existing provider DI, repositories, atomic workflows and derived-value synchronization are unchanged.


When a transaction mutation changes dashboard-visible data, the mutation invalidates the feature query (`["transactions"]`), Dashboard data (`["dashboard"]`) and grouped Investment analytics (`["investments", "dashboard"]`), as well as affected goal list/detail queries. The grouped response includes recorded cash history, so ordinary transaction edits can affect it. This is part of the feature integration contract, not component-level reload logic.

## 4. Code organization and naming agreement

This section defines where code belongs and how files are named. It is a technical ownership guide, not a replacement for automated formatting, linting, or TypeScript compiler rules.

### General rules

- Keep code close to the feature that owns the behavior.
- Use one primary responsibility per file.
- Use explicit names that describe the feature and layer.
- Do not create a wrapper file that only forwards a call without adding responsibility.
- Keep dependency direction moving from outer layers toward inner contracts.
- Do not make UI components, controllers, or adapters own rules belonging to another layer.
- Use feature-owned types at feature boundaries; use shared types only for genuinely shared contracts.

### Server file responsibilities

| File pattern | Responsibility | Must not contain |
|---|---|---|
| `<feature>.module.ts` | NestJS registration, imports, providers, and datasource binding | Business workflows |
| `<feature>.controller.ts` | Routes, HTTP parameters, guards, DTO binding, response mapping | Persistence queries or accounting rules |
| `<feature>.service.ts` | Use cases, validation orchestration, workflows, and cross-feature coordination | Provider-specific branches or raw Prisma access |
| `dto/*.dto.ts` | Request shape, transport validation, and Swagger metadata | Persistence models or database queries |
| `<feature>.repository.ts` | Stable service-facing persistence API | Provider selection |
| `<feature>.datasource.port.ts` | Provider-neutral persistence contract | Prisma or mock implementation details |
| `<feature>.prisma.repository.ts` | Prisma queries and database mapping | HTTP concerns or UI behavior |
| `<feature>.mock.repository.ts` | Mock/fixture implementation matching the datasource port | Different business semantics from the Prisma adapter |
| `<feature>.types.ts` | Feature-owned persistence and boundary record types | Unrelated feature records |
| `src/database/*` | Prisma lifecycle and provider binding utilities | Feature-specific workflows |
| `src/common/*` | Cross-feature infrastructure such as errors and date utilities | Feature-specific domain behavior |

Server naming patterns:

```text
transactions.controller.ts
transactions.service.ts
transactions.module.ts
transaction.types.ts
create-transaction.dto.ts
transaction.repository.ts
transaction.datasource.port.ts
transaction.prisma.repository.ts
transaction.mock.repository.ts
```

Use kebab-case for multi-word folders and files. Use PascalCase for classes, interfaces, and DTO types; use camelCase for methods and variables; use uppercase snake case for dependency-injection tokens.

### Client file responsibilities

| File pattern | Responsibility | Must not contain |
|---|---|---|
| `<Feature>.tsx` | Feature page composition and screen-level UI state | Direct Axios calls or persistence workflows |
| `components/*.tsx` | Reusable feature UI and event presentation | API calls or cache invalidation rules |
| `use<Feature>.ts` | React Query queries, mutations, loading/error state, and cache invalidation | JSX or HTTP implementation details |
| `<feature>.api.ts` | HTTP methods and response/request transport types | React state, React Query, notifications, or business workflows |
| `<feature>.service.ts` | Multi-step client workflows and mapping orchestration | Pass-through API wrappers |
| `<feature>.schema.ts` | Zod schemas and form validation rules | API calls or persistence decisions |
| `<feature>.selectors.ts` | Pure filtering, sorting, grouping, and view-model derivation | Side effects, API calls, or state mutation |
| `<feature>.mapper.ts` | Translation between form, API, and application models | React state, network calls, or validation |
| `<feature>.types.ts` | Feature-owned DTO, record, form, and view types | Unrelated feature types |

Client naming patterns:

```text
Transactions.tsx
components/TransactionViewDrawer.tsx
components/TransactionsAddEditDrawer.tsx
transaction.types.ts
transactions.api.ts
transactions.schema.ts
transactions.selectors.ts
transactions.service.ts
useTransactions.ts
```

Use PascalCase for React component files and component names. Use camelCase or lowercase kebab-style names for non-component feature modules, following the existing feature convention. Hooks start with `use`; selectors describe the derived result; API modules use the plural feature name.

### Dependency direction

```text
Client component
  -> client hook
    -> client service (optional)
      -> client API
        -> Axios client
          -> server controller
            -> server service
              -> stable repository
                -> datasource port
                  -> adapter
```

Rules:

- Components may use hooks, selectors, schemas, and local components.
- Hooks may use API modules, client services, and the query client.
- API modules may use the shared Axios client and feature types.
- Server controllers may use services and DTOs.
- Server services may use repositories and explicitly registered collaborating services.
- Repositories may use datasource ports; concrete adapters implement ports.
- Lower layers must not import UI components, controllers, or higher-level workflows.

### Where new code goes

Before adding a file, identify the owner:

1. UI rendering or interaction: feature `components/` or feature page.
2. Client server-state behavior: feature hook.
3. HTTP transport: feature API module.
4. Multi-call client workflow: feature service.
5. Server HTTP boundary: controller or DTO.
6. Server use case: service.
7. Persistence contract: datasource port and stable repository.
8. Provider implementation: Prisma or mock repository.
9. Pure derived data: selector.
10. Cross-feature infrastructure: `server/src/common`, `server/src/database`, or an existing shared client area.

If the code does not have a clear owner, do not create a generic `utils`, `helpers`, or `common` file as a first response. Re-check the feature boundary and place the code with the behavior it owns.

### Adding a persisted server feature

1. Add or update the Prisma model and SQL representation.
2. Add the feature-owned record and input types.
3. Add DTOs and server-side validation.
4. Add the datasource port, Prisma adapter, mock adapter, and provider binding.
5. Add the stable repository.
6. Implement service workflows and controller routes.
7. Update client API modules, hooks, cache invalidation, and UI only where needed.
8. Update schema, diagrams, and this architecture document when the technical boundary changes.

## 5. Frontend architecture

The client is feature-first. A feature may contain:

```text
features/<feature>/
  components/
  types/
  <feature>.api.ts
  <feature>.service.ts        optional
  <feature>.selectors.ts
  <feature>.schema.ts
  <feature>.mapper.ts         only when models differ
  use<Feature>.ts
  <Feature>.tsx
```

### Read flow

```text
Component
  -> React Query hook
    -> feature API
      -> Axios client
        -> backend
```

The response returns through the API module into the React Query cache, then through selectors into components.

### Write flow

Simple CRUD uses `Component -> Hook -> API -> backend`.

Complex workflows may use `Component -> Hook -> Service -> API -> backend`.

Services are introduced only when a workflow has real orchestration, such as multiple API calls, create/update decisions, mapping, or business-rule coordination. Pass-through wrappers should not be added.

### Layer responsibilities

- **Component:** renders UI, handles local UI state, calls hooks and selectors. It does not call Axios or implement persistence workflows.
- **Hook:** owns React Query reads, mutations, loading/error state, retries, and cache invalidation.
- **API:** owns HTTP calls only. It does not contain React Query, UI behavior, or notifications.
- **Service:** owns client-side workflow orchestration when needed.
- **Schema:** owns runtime form validation and React Hook Form integration.
- **Mapper:** translates between form, API, and application models only when shapes differ.
- **Selector:** computes pure derived views, filtering, sorting, grouping, and aggregates.

## 6. Domain and data boundaries

The application keeps these technical concepts separate:

| Concept | Technical responsibility |
|---|---|
| `User` | Ownership and authorization boundary |
| `FinancialAccount` | Where money is held or moved |
| `Transaction` | Actual account/cash movement |
| `Investment` | Common financial-product aggregate and lifecycle |
| `InvestmentEvent` | Financial activity associated with an investment |
| `InvestmentContributionPlan` | Expected recurring activity and event generation |
| `ValuationSnapshot` | Observed value at a point in time |
| `InvestmentBenefit` | Expected or contractual future entitlement |
| Product metadata/taxonomy | Product classification and display dimensions |
| Accounting treatment | Centralized interpretation of financial behavior |
| `Goal` | Financial objective, separate from product ownership |
| `Category` | User-facing transaction classification |

### Common financial-product aggregate

`Investment` is reused for multiple long-term financial products so lifecycle, ownership, scheduling, events, valuation, and reporting infrastructure are not duplicated. The existence of an investment row does not mean every payment is invested capital; accounting treatment determines behavior.

### Cash movement, activity, and valuation

```text
Transaction       = actual cash/account movement
InvestmentEvent   = product financial activity
ValuationSnapshot = observed product value
```

A real-world operation may create a transaction and an investment event linked together. A valuation change does not automatically create an event or transaction.

### Configuration-driven accounting

Product identity and financial behavior are separate. Accounting treatment is resolved centrally rather than inferred from product names or display taxonomy.

Initial treatments are:

- `INVESTMENT`
- `INSURANCE_SAVINGS`
- `PROTECTION_EXPENSE`

This keeps reporting, contribution totals, expenses, portfolio inclusion, and valuation eligibility consistent across modules.

### Recurring plans and benefits

`InvestmentContributionPlan` is reused for investment contributions and insurance premiums because both require amount, cadence, dates, reminders, status, and event generation. The generated event type distinguishes `CONTRIBUTION` from `PREMIUM`.

`InvestmentBenefit` represents an expected entitlement. It is not cash history or a valuation. When realized, it can produce an investment event and a linked transaction where money moves.

### Investment write boundaries

Write coordination and atomicity are architectural contracts (mandatory rules 7 and 8 above). The financial behavior of those writes (request replay, linked-activity correction and deletion, creation atomicity, closure, maturity and currency association) is owned by [P-07](./FINANCIAL_RULES.md#p-07-atomic-workflows-replay-and-provider-parity), [P-09](./FINANCIAL_RULES.md#p-09-closure-and-settlement), [C23](./FINANCIAL_RULES.md#c23-schedule-progress-and-arrears), [C24](./FINANCIAL_RULES.md#c24-historical-plan-onboarding) and [C32](./FINANCIAL_RULES.md#c32-benefit-realization). `InvestmentSaveDrawer` behavior is in the [visualization standards](./DATA_VISUALIZATION_STANDARDS.md#investments-workspace).

### Investment valuation and analytics ownership

Valuation, position, period analytics, wealth bridge, lifetime and group performance rules are owned by [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) capabilities [C01–C15](./FINANCIAL_RULES.md#capability-lookup) and C33. Architecturally: every production caller of period analytics, wealth growth and recorded wealth history supplies the shared engine position resolver (`InvestmentPositionResolver`); synchronization and reporting both call `InvestmentCalculationEngine`; services load dated facts and an explicit reporting cutoff and keep aggregation and widget shaping; reads never persist estimates; widget `responseContext.calculationVersion` is `2` for the Investments dashboard and `GET /api/dashboard`; incomplete current valuation evidence is an explicit request error and unsupported history stays a gap. The endpoint and widget response shapes are in [Investment API contract changes](#investment-api-contract-changes) and [Main Dashboard analytics](#main-dashboard-analytics).

### Investment API contract changes

- Investments `widgets.assetTypePerformance.rows` and `categoryRows`, and main Dashboard `widgets.retirementWealth.bucket`, expose nullable `returnAmount` and `returnPercentage`. Each holding's P/L comes from the engine-mapped `gainLossAmount`; a group with any unavailable holding P/L returns null rather than a partial or fabricated total. Known zero P/L remains zero, but zero gross capital has no return percentage. Current values, invested capital and existing trend-gap behavior are unchanged. Client category and holding drill-down rows preserve nulls; Retirement Wealth and the category table use unavailable labels and neutral styling rather than treating null as zero. The internal legacy dashboard summary also preserves null aggregate P/L/return; main Dashboard continues to consume only its maturity fields.

Routes are unchanged. Swagger is served at `/api/docs`; feature DTOs and client types own the transport shapes.

| API / field | Implemented contract |
|---|---|
| Valuation `marketValue` | Nonnegative; zero is a valid observation, not missing data |
| Investment summary | `totalContributed` and `totalReceived` are gross cash totals; legacy `totalInvested` keeps its existing meaning. Paginated and detail reads use the calculation engine; the unused default unpaginated service path has been removed. P/L is nullable for insufficient capital/closure evidence; protection has no investment P/L |
| Investment detail | Nullable `closedAt`/`closingBenefitId`; closed `realizedProfitLoss`/`realizedProfitLossPercentage` can be null. These are aggregate recorded cash results, not trade-level realized gains |
| `GET /api/investments/dashboard` | One `lifetimePerformance` object provides the four portfolio KPIs; null means no non-protection holdings. `widgets` contains exactly `portfolioGrowth`, `contributionSchedule`, `assetTypePerformance`, `insurancePosition`, `capitalDeployment`, `wealthGrowthBreakdown` and `maturityBenefitOutlook`, each consumed by its matching Investments widget. No generic `assets`, `benefits` or `allocationMix` node, grid payload, `kpis`, `sourceOfValue` or `financialWealthProgression` is returned |
| Dashboard period activity/state | `openingCapital`, `openingIncomeCredit` and `newBenefitReceipt` are separate activity fields; `cumulativeReceived` includes withdrawals and benefits, while `cumulativeWithdrawn` remains withdrawals only. Savings capital and receipts remain included without a valuation. `portfolioValue`, `returnAmount` and affected `breakdown.returns` entries are nullable, never zero-filled. Cash-flow quality is `partial` or `unknown` |
| `widgets.capitalDeployment.monthlyByYear` | Monthly points add `capitalAdditions`: event ID, investment ID/name, ISO event date, normalized `CONTRIBUTION`/`PREMIUM` type and amount. Rows reconcile to `newContribution + newPremium` in the same open-holding, currency and period scope. An empty array means no recorded additions; absent details are unavailable, not an empty ledger |
| `widgets.wealthGrowthBreakdown` | Array containing only the Since Onboarding bridge, with ISO endpoints, currency, nullable wealth/funding/receipts/P/L/growth and attribution percentages, Source of Value amounts/counts, estimated flag, partial history and unavailable reasons. Protection is excluded; multiple currencies or no eligible history produce an empty array. No new endpoint, persisted values or schema changes |
| `GET /api/dashboard` | Top-level `financialPosition` is one object supplying all four main Dashboard KPI cards, with nullable current cash, portfolio value, overall wealth, lifetime P/L and simple return, currency compatibility, estimated holding count and unavailable reasons. `responseContext` supplies reporting metadata. `widgets` contains exactly `financialWealthProgression`, `cashAvailabilityOutlook`, `retirementWealth`, `financialMovementSummary`, `accountOverview` and `goalsOverview`, without aliases; CRUD prerequisites, Recent Transactions and Quick Actions remain on their existing page-data query |
| Main Dashboard `widgets.financialWealthProgression` | Recorded-history object: currency, `historyQuality: partial`, nullable `from`, `to`, unavailable reasons and dated points with nullable `cashBalance`, `investmentWealth`, `overallWealth`, estimated flag, onboarding count and point reasons. Account reads follow Service -> Stable Repository -> Datasource Port -> Prisma/Mock, scoped to the user and active account cohort. Start is the latest eligible-account onboarding closing day; monthly, onboarding, settlement and current dates use the shared Investment wealth resolver. Transfers cancel within the cash cohort. Shared transaction-engine as-of cash calculations exclude future activity from both recorded history and Dashboard cash position. Cross-currency or missing evidence is never zero-filled. This does not create an immutable audit history or persisted values |
| Event correction/deletion | Use `/api/investments/:investmentId/events/:eventId`; linked cash updates/reversals are coordinated, not independent transaction edits |
| Benefit realization | Only `BENEFIT_RECEIPT`, `WITHDRAWAL_PRINCIPAL`, `INCOME_CREDIT`; actual dates cannot be future. Optional payout transactions must be `INVESTMENT`, cannot specify a source account or goal, and are forbidden for retained income |

Linked benefit payouts resolve destination from component transaction, submitted/stored benefit, then investment account; the effective account must be owned and currency-compatible. Transaction-free manual realization remains supported. Full receipt safeguards are owned by [C32](./FINANCIAL_RULES.md#c32-benefit-realization) and known deferrals by [KNOWN_GAPS.md](./KNOWN_GAPS.md#deferred-work-and-deployment-boundaries). The dashboard's Swagger operation describes these additions; a complete typed OpenAPI schema for its entire widget response is not currently defined.

Widget payloads reuse the existing shared client selectors and financial resolver:

The request loads holdings, benefits and analytics facts once, resolves current holding values once, and normalizes benefit-enriched widget records once before scoping them to each widget. Asset-type and category rows reuse the same resolved records and aggregation helper. Annual/monthly analytics and the since-onboarding bridge remain distinct calculations because their periods and cohorts differ; overlapping widget holdings are intentional payload scope, not separate financial workflows.

| Investments UI widget | Response node and scope |
|---|---|
| Four KPI cards | Top-level `lifetimePerformance`, not a duplicate summary widget |
| Portfolio Growth | `widgets.portfolioGrowth` |
| Upcoming Contributions & Premiums | `widgets.contributionSchedule`, including `investments` for current and next-month payment rows and actions |
| Asset Type Performance | `widgets.assetTypePerformance`: type `rows`, category `categoryRows` and non-protection `holdings` for holding-level drill-downs |
| Insurance Position | `widgets.insurancePosition.policies`: eligible active insurance holdings with their own benefits |
| Capital Deployment | `widgets.capitalDeployment`, retaining monthly drill-down and capital details |
| Wealth Growth Breakdown | `widgets.wealthGrowthBreakdown` |
| Maturity & Benefit Outlook | `widgets.maturityBenefitOutlook.investments`: non-closed holdings with their own benefits, including protection-policy outlook records |
| Investment Assets grid | Separate paginated `/api/investments`; not an Investments dashboard widget node |

Benefit records are scoped to the authenticated user and associated by investment ID before being included in widget payloads. Expected receipts remain outlook data, not actual wealth. `GET /api/investment-benefits` remains removed; investment-scoped reads and mutations remain unchanged. Benefit mutations invalidate investment queries, refreshing widgets and page rows. Empty schedules retain explicit empty investment lists; no widget uses grid-page records as a substitute for full-scope data.

### Main Dashboard analytics

`DashboardController -> DashboardService -> InvestmentsService / FinancialAccountsService / TransactionsService / GoalsService -> stable repositories` composes the authenticated read-only endpoint. The Investments feature's narrowly reusable `loadReportingFacts` loads holdings, benefits, plans, events and snapshots once and resolves holding totals once. Its `calculateDashboardPosition` reuses existing lifetime, asset-type, maturity and schedule calculations without invoking the complete Investments dashboard endpoint. Canonical schedule expansion accepts the already loaded plans; the resulting schedule is reused for current cash projection and next-month retirement funding. FinancialAccountsService loads current account totals once and accepts that same cohort for recorded balance history, financial movement currency evidence and Account Overview. The Dashboard module restores wealth-history orchestration with `getRecordedBalanceHistory` and `calculateRecordedWealthHistory`. Transactions and Goals services are exported through module DI; Dashboard never reads their adapters directly.

| Main Dashboard UI | Response node |
|---|---|
| Overall Financial Wealth, Available Cash, Portfolio Value, Investment P/L | One top-level `financialPosition` object |
| Financial Wealth Progression | `widgets.financialWealthProgression` |
| Cash Availability Outlook | `widgets.cashAvailabilityOutlook` |
| Retirement Wealth | `widgets.retirementWealth` |
| Financial Movement Summary | `widgets.financialMovementSummary` |
| Account Overview | `widgets.accountOverview` |
| Goals Overview | `widgets.goalsOverview` |

Dashboard calculation rules are owned by [C25](./FINANCIAL_RULES.md#c25-cash-after-commitments), [C26](./FINANCIAL_RULES.md#c26-retirement-bucket), [C20](./FINANCIAL_RULES.md#c20-dashboard-movement-summary) and [C09](./FINANCIAL_RULES.md#c09-lifetime-portfolio-performance). Contract-level behavior: source failures propagate as errors, never as fabricated successful empty financial results; mixed-currency sums are unavailable with no conversion; no non-protection holdings gives a known zero current portfolio value but unavailable lifetime performance; no provider conditional, persisted projection or persistence entity is introduced.

The parent uses one `['dashboard', 'analytics']` query; `useDashboard` page-data owns only the bounded recent transaction page, so initial loading makes exactly two API requests (`GET /api/dashboard` and `GET /api/transactions?page=1&limit=10&sortBy=date&sortDirection=desc`). Recent rows are ordered by recorded `date`, not `createdAt` (both adapters use descending ID as a tie-breaker), and only the response `data` rows are consumed; page summaries are not Dashboard financial metrics. Existing mutation invalidations of `['dashboard']` refresh both reads. The Investments endpoint retains its top-level `lifetimePerformance` object/null and exactly seven widgets and does not load main Dashboard account history. Form-resource deferral, retry behavior and navigation callbacks are specified in the [visualization standards](./DATA_VISUALIZATION_STANDARDS.md#dashboard). No schema or default investment detail valuation change is involved.

Financial Movement Summary is a map of `thisMonth`, `lastMonth`, `all`, each containing nullable `income`, `expense`, `investmentContributions`, `investmentReceipts`, `internalTransfers`, `netCashMovement`, `currency`, plus `count`, `month`, `from`, `to` and `unavailableReason`. `from` is null for all recorded activity; monthly boundaries are inclusive Asia/Kolkata calendar months, with this month and all capped at the common response reporting instant. TransactionsService reads the user-scoped full ledger once, not page data or ordinary-income/expense type totals. Its financial-movement helper shares account debit/credit classification with the account-ledger path. Investment funding and receipts remain distinct, transfers cancel from net, and future activity is excluded. Invalid dates conservatively invalidate every period because their period cannot be established. Invalid amounts/links affect their recorded period, and all totals become null when currency evidence is missing or incompatible. The widget's selector only chooses a server period; View Transactions navigates with ordinary paginated loading and no imposed period filter, independent of Recent Transactions' ten rows.

Account Overview is `{ rows }` of active account IDs, names, currencies, nullable balances and nullable same-currency `percentage`. Balance resolution matches financial position (`currentBalance ?? openingBalance`); missing/negative balances suppress all bars in their currency group, while negative values stay visible. Known balances sort descending, missing last; equal values retain account-read order. Unrendered transaction-count processing is removed intentionally. Goals Overview is `{ totalCount, activeCount, rows }`, with at most three rows containing `id`, `name`, `icon`, `deadline`, nullable `current`, `target` and bounded rounded `progress`. GoalsService's persisted `currentAmount` remains authoritative, never reconstructed from transactions. Existing ratio ordering and active-count rules are preserved; unknown amounts do not become zero progress. Full account/goal details are fetched by ID through existing feature APIs before edit drawers open. Create/add/view-all actions and existing mutation refreshes remain available. Quick Actions receives callbacks and pending state only, not unused financial collections.

## 7. Cross-cutting runtime contracts

### Contextual transaction entry

- Goals and Transactions reuse `TransactionCreateDrawer` for creation. It owns
  reference-data loading, save orchestration, pending/error handling, and notifications;
  `TransactionsAddEditDrawer` owns the common form and validation.
- Goal-originated creation stays on Goals and receives an explicit goal prop. The
  drawer state's `entityId` is unset during creation and never doubles as a goal ID.
  Save or cancel restores the originating goal view.
- Purchase goals default to Expense; Savings goals default to Transfer. Goal and
  category are prefilled, the form defaults to today, and account and amount remain
  user choices. Refunds and withdrawals use the form's explicit transaction type.
- Transaction mutations invalidate transaction, goal list/detail, and Dashboard
  queries. Save awaits refresh before returning to the goal. Screens do not add a
  second manual reload for transaction creation.

### Request logging

The server generates or propagates `x-request-id`, returns it in the response, and includes it in request/response logs. Sensitive keys are sanitized. `LOG_FORMAT=json` enables machine-readable logs.

### Validation

Global validation uses `whitelist`, `transform`, and `forbidNonWhitelisted`. Validation errors are normalized with `message`, optional `field`, and `details` entries. API date fields accept ISO datetimes or `YYYY-MM-DD`; adapters normalize valid values before persistence.

### Error contract

The global exception filter normalizes HTTP, Prisma, and unknown errors into a payload containing:

```json
{
  "requestId": "...",
  "timestamp": "...",
  "path": "...",
  "method": "GET",
  "statusCode": 400,
  "code": "...",
  "message": "...",
  "field": "...",
  "details": []
}
```

Known Prisma mappings include `P2002` to `CONFLICT`, `P2003` to `INVALID_REFERENCE`, and `P2025` to `NOT_FOUND`.

### Ownership and data integrity

Every user-scoped identifier must be checked against the authenticated user. Client input does not determine authoritative accounting treatment, ownership, historical interpretation, or portfolio behavior.

Financial operations that can retry must be idempotent where practical. Multi-record financial actions should persist atomically. Derived totals and caches must be reconstructable from authoritative records.

## 8. Technical constraints

- Keep provider selection in module DI bindings only.
- Do not inject Prisma adapters directly into services (known deviations are listed under [existing deviations](#existing-deviations-and-violations)).
- Keep mock and database-backed adapter shapes compatible.
- Keep repository naming and layering consistent across features.
- Keep `Transaction`, `InvestmentEvent`, and `ValuationSnapshot` semantically separate.
- Do not infer accounting behavior from product names or UI categories.
- Preserve historical interpretation when configuration changes.
- Treat expected events as non-realized until confirmed.
- Keep user ownership checks on the server.
- Update technical diagrams and schema documentation when boundaries or data relationships change.
