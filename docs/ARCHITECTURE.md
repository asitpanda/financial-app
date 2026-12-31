# Technical Architecture

> **Scope:** Technical understanding of the client, server, persistence, runtime flows, and extension boundaries.

This document describes how the application is structured and how its parts interact. It does not define product requirements or UX specifications.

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

The authenticated application shell is a viewport-height flex row: the permanent sidebar reserves its full expanded/collapsed width, and the remaining column contains the header followed by one scrolling `main`. Sidebar sets the visible drawer panel width through MUI 9's `slotProps.paper`, matching the reserved 240px expanded / 60px collapsed width; the removed `PaperProps` API must not be used, since ignored panel styles leave a blank strip before the content. `AppLayout` owns a shared theme-spacing `p: 2` route wrapper inside that scroller, placing equal gutters between screen content and the viewport/scrollbar edges. The header stays outside the scroller and uses its own matching horizontal inset without negative margins. A stable scrollbar gutter prevents horizontal shifts between short and long screens. Route components render ordinary containers inside this shared area; they do not add another main landmark or page-edge padding. Card, form and feature-internal spacing remains feature-owned.

Investment workspace cards use the shared `SectionCard` title and `info` explanation, displayed as an adjacent accessible info button rather than a header subtitle. `CardInfoButton` is also reused by the investment summary KPIs. All new or updated `SectionCard` usages must provide explanatory text through `info`, not `subtitle` or subtitle-like in-content captions. Existing card actions and meaningful in-content data/status labels remain visible; legacy subtitles elsewhere have not been migrated globally.

<a id="shared-card-sizing"></a>

`SectionCard` uses a single optional `height` prop, defaulting to 480px, with a non-shrinking header and internally scrolling content. Consumers can override it with a number, CSS string, or responsive MUI value. `height="auto"` preserves the previous natural layout without adding internal scrolling. The component does not expose a root `ref`, add a fixed-height flag, or perform height measurement. Only the Investments workspace widgets currently use the 480px default: Growth, Upcoming, Asset Type Performance, Insurance Position, Capital Deployment, Wealth Growth Breakdown, Maturity & Benefit Outlook, and holdings, including their empty/loading/error variants. Compact KPI cards retain their own sizing. Existing SectionCard consumers elsewhere, including investment forms and drawers, explicitly use `height="auto"` to preserve their layout during this scoped rollout. Keep the default value in SectionCard rather than duplicating it in feature components. The height type uses MUI's `ResponsiveStyleValue<number | string>`; the installed MUI `BoxProps` does not expose a `height` property.

Investment Assets groups its title, borderless embedded filter toolbar and grid in one SectionCard. Filters remain fixed above the grid and available when no investments match; narrower layouts wrap the filter controls. The grid fills the remaining content height instead of using DataTable's larger responsive default height. This card disables its own content scrolling so the grid owns row scrolling, keeping column headers and pagination visible. The original seven-column layout retains investment identity, value, P/L, status, allocation, next activity and CRUD actions, and wraps long cell text. Narrow viewports may still need the grid's horizontal scrollbar; the application shell retains page scrolling for the surrounding dashboard. Other FilterBar consumers retain their existing outlined layout.

Shared card info tooltips use an opaque `background.paper` surface with `text.primary` body text, theme spacing, a divider border and elevation. Their width is viewport-constrained and text wraps, keeping explanations readable without underlying card content showing through in either theme mode.

Portfolio Growth retains SectionCard's default height but uses a non-scrolling flex content area. Its legend and monthly back control remain visible while the plot fills the remaining height. A plot-local ResizeObserver sizes the SVG viewBox to the available space, rather than deriving chart height from card width; X-axis label skipping adapts to plot width without removing points. Other cards' scrolling and heights are unchanged.

Investment taxonomy management is entered from Choose Bucket -> Select Taxonomy Bucket -> Manage Taxonomy, not a standalone workspace toolbar. The shared `InvestmentSaveDrawer` owns the existing taxonomy manager and mutation hooks for both Investments and Dashboard create/edit entry points. It temporarily hides the bucket picker while managing taxonomy, then returns to that picker with refreshed reference data while keeping the investment draft mounted. Empty taxonomies still allow entry into this workflow.

The shared `KpiCard` owns KPI presentation, not business icon selection. Dashboard and Investments pass an MDI `iconPath`, formatted values and, for P/L, numeric `performanceValue` and `returnPercentage`; they do not construct or style KPI icons or performance text. Consumers choose consistent portfolio icons and gain/loss-aware performance paths, using a neutral path for missing or zero performance. The base component renders supplied paths at 30px in centered 40px containers and owns theme spacing, typography, gain/loss colors and bold inline return percentages. Unavailable performance does not show a return percentage. Existing decorative `leadingIcon`, trailing `icon` and `delta` slots remain compatible for other callers. Title-adjacent `info` explanations describe scope, exclusions and calculation basis, with dynamic recorded-history warnings, unavailable reasons, unresolved holding counts and simple return details where applicable. Unavailable monetary values remain visibly labelled rather than replaced with zero. Screen layouts own grid placement, not card styling.

Multi-step investment writes use `FinancialWorkflowRepository` and a provider-selected session for transactional lookups and repository writes. Services retain the application rules; database adapters bind writes to a serializable Prisma transaction. Mock adapters use request-local staged financial stores, publish changes only on success, and reject conflicting edits without exposing partial writes. Mock classification metadata mirrors the SQL seed categories and is shared by validation and mock investment persistence.

This is an internal unit-of-work boundary used by Investments and Transactions, not a new product module, HTTP API or background synchronization job. Its session forwards an optional Prisma transaction handle to existing repositories/services for compatibility; application services do not query that handle. Mock stores are shared across adapters in one process, not durable or copied to/from a database.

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

The response is `{ data, pagination }`, with no `summary`. Pagination contains `page`, `limit`, `total`, `totalPages`, `hasNextPage`; each row retains transaction fields and nullable `debitAmount`, `creditAmount`, `balanceAfter`. Rows add `accountBalancesAfter: [{ accountId, accountName, currency, balance, debitAmount, creditAmount }]`, `financialClassification` and nullable `financialUnavailableReason`. Full-ledger balances use date ascending, then ID ascending, independent of search, category, type, display sort or pagination. All Accounts transfers have zero external row-level debit/credit and both affected balance entries; their scalar `balanceAfter` is null. Each balance entry includes that account's actual nullable debit/credit movement, resolved by the existing account cash-movement helper, so the grid can display both transfer legs without inventing directions or treating transfers as external cash flows. An account-filtered row contains only that account's balance and applicable transfer debit/credit. Amount is unchanged. Unknown balances are null, not zero; a missing historical balance does not hide an otherwise verifiable movement. Paginated rows also project nullable `categoryName`, `categoryIcon`, `categoryColor` from the owner's existing category; these are current presentation fields, not historical snapshots. The original `categoryLabelSnapshot` is unchanged and remains the first-choice label. Legacy rows without a linked category retain case-insensitive snapshot-name enrichment; Prisma limits that fallback read to unresolved labels in the returned page, not the entire category collection. Missing categories use the existing transaction-type icon and theme-primary color fallback. Prisma selects the linked category with each page; the mock adapter shares the live category store with Category CRUD.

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

The Transactions client grid now consumes `{ data, pagination }` without a list `summary`. Account and Period control the server-paginated read; shortcuts, including current/previous financial year, resolve on the server and custom ranges use date-only boundaries. Incomplete or inverted custom ranges do not issue grid reads. Search, Category, Type, sorting and pagination are grid-only; resetting grid filters preserves Account and Period. Column choices are retained separately for All Accounts and individual-account modes. The combined Balance After column is visible by default in both modes: the neutral primary value is the balance, with a smaller signed credit (`+`) or debit (`-`) beneath it. Standalone Amount, Debit and Credit grid columns have been removed by the subsequent UX decision; the original amount remains in transaction details and the API, and transport debit/credit fields remain available for other consumers. Signed sublabels reuse the existing theme income/expense colors: `success.main` for credits and `error.main` for debits, with signs and accessible labels identifying cash direction rather than P/L. No additional text-color helper or palette is introduced. Consolidated transfer cells pair each named account with its balance and its own signed movement; only those rows grow to fit both account blocks. Verified zero movement is labeled explicitly and missing movement is unavailable. Raw prefetched transaction arrays no longer seed authoritative grid financial values or pagination.

The grid Type chip displays the original transaction type as Income, Expense, Transfer or Investment, not `financialClassification`. Classification remains available for reporting and existing currency resolution. The Transaction Details drawer displays its readable label and shows a warning containing `financialUnavailableReason` only when present. Both come from the selected server-projected grid record, without an additional read or client-side financial calculation. The grid retains unavailable balance/movement labels, while the detailed reason has moved from its balance tooltip to the drawer. Neither field adds a grid column.

The client layout has eight widget containers: four cash KPI cards (3:3:3:3), Cash Balance Trend and Cash Flow Trend (6:6), Transaction Records (12), then Financial Movement Breakdown (12) with Money In/Out sections. The shared responsive 12-column layout stacks on narrow screens. The four KPIs and three reporting widgets consume one independent `["transactions", "reporting", scope]` query through `useTransactionReporting` and `transactionApi.getReporting`. The shared scope contains only Account, Period and custom date boundaries, and both reads start independently; grid-only controls do not change the reporting query. Incomplete/inverted custom ranges disable both reads.

The client renders server cash balance points as a date-positioned line, period inflows/outflows as grouped bars and server-provided movement percentages as compact horizontal bars. Net Cash Movement is displayed inside Cash Flow Trend, never recalculated from rows. Null balances remain line gaps, zero is preserved, and all monetary reporting requires the server's verified currency; incompatible currencies display an explicit account-selection message. Calendar labels respect the reporting timezone and saved date preferences. Loading, retryable failures, empty scopes and history limitations remain explicit. Shared mode-aware cash series colors and chart-tooltip tokens preserve series identity, opaque tooltips, exact values and focus/touch access. No reporting totals, financial classification or financial aggregation are calculated in the client.

Existing transaction mutation invalidations refresh both reporting and grid keys. Account saves now invalidate the current Transactions root instead of the obsolete `page-data` key; investment workspace mutations also invalidate that root because linked cash movements or classifications can change. Reporting wiring requires no persistence changes; the combined grid cell adds only the read-only per-account movement fields described above. Production build and editor diagnostics were checked without executing tests. Authenticated light-mode charts were inspected; complete desktop/mobile, dark-mode, keyboard/touch and financial reconciliation acceptance remain separate from this static/manual check.

Ordinary Transactions loads 25-row pages and Dashboard loads only ten recent rows through `transactionApi.getPage`. Categories insights and Goals contribution history require complete recorded activity, so their page-data hooks explicitly use `transactionApi.getHistory`, collecting bounded 100-row pages until `hasNextPage` is false. Investment linking options use the same helper through `useTransactionHistory`, enabled only while selecting an existing transaction and filtered to the linked account; older options are not truncated at the first 100 rows. Malformed pages or any page failure reject the history read instead of returning partial financial data. The obsolete client `getTransactions`/`getAll`, `getByType` and unused array collection/type hooks are removed. Server-internal full-ledger reads remain available for reporting and do not become paginated Dashboard calculations. The separate date-range and individual CRUD contracts are unchanged.

When a transaction mutation changes dashboard-visible data, the mutation invalidates the feature query (`["transactions"]`), Dashboard data (`["dashboard"]`) and grouped Investment analytics (`["investments", "dashboard"]`), as well as affected goal list/detail queries. The grouped response includes recorded cash history, so ordinary transaction edits can affect it. This is part of the feature integration contract, not component-level reload logic.

The Dashboard's Phase 3 presentation consumes the shared main Dashboard analytics query. Cash Availability Outlook projects current active-account cash minus the reconciled current-month `cashNeeded`, which already includes prior arrears. The headline explicitly identifies a projection; the info tooltip states that all outstanding scheduled payments are assumed to use current cash, not future income. Zero and negative projected balances are preserved, while missing cash, incomplete schedules and incompatible currencies remain unavailable. Expected maturity receipts and next-month needs stay separate from this calculation; the schedule's missing funding-source contract does not block an explicitly assumed projection or create verified account-specific funding allocations. Financial Movement Summary consumes server-classified recorded account-linked cash movements, using a local period control and reporting-timezone boundaries; its bottom-right View Transactions action reuses the Dashboard's existing navigation callback without prefetched rows, including empty/error states. Investment funding and receipts are distinct from ordinary income/expenses, and internal transfers cancel from net movement. Goals Overview consumes persisted goal amounts and server progress only; retirement wealth remains separate, not a goal allocation or retirement projection. The three third-row cards receive a fixed 380px height from `DASHBOARD_SUMMARY_ROW_HEIGHT`; SectionCard provides the fixed header and internal content scrolling without feature-local scroll implementations. Resource failures remain explicit rather than success-shaped empty data. The existing `GET /api/dashboard` endpoint supplies these widgets; no provider conditional, persisted projection or persistence entity is introduced.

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

- Contribution and withdrawal commands share a provider-selected unit of work across cash, event, principal synchronization, and recurring schedule writes: a serializable transaction in database modes, or staged stores in mock mode. An expected scheduled event is confirmed in place rather than duplicated.
- Dashboard `widgets.contributionSchedule` generates active-plan dues from the stored `nextDueDate`, or the reporting start when absent. Explicit next-due dates are retained within anchor/end/cutoff bounds even if shifted from the anchor day. For monthly-or-longer cadences, the explicit due replaces that month's anchor installment rather than adding a duplicate. Earlier generated unpaid dues remain arrears; current-month dates determine overdue/upcoming labels. Confirmed occurrence-linked payments and explicit skips/cancellations reconcile dues. Automatic event generation is not required.
- Historical obligations before the stored next due are not reconstructed using today's plan amount. Legacy contributions without occurrence links do not imply missing amounts or invalidate schedule totals. Full historical arrears reconstruction remains unsupported without reliable historical schedule amounts and settlement links; reporting does not rewrite financial records.
- Contributions and withdrawals accept an optional UUID `requestId`. Retries must reuse the same ID and payload; confirmed events retain the ID in metadata. The activity form preserves it after a failed request and clears it after success. This does not provide replay protection for holding creation or quick benefit creation.
- Investment creation saves the holding, opening activity, initial valuation, expected benefits, and optional reviewed recurring plan together. `recurringPlan` carries a new reviewed plan; updates use `recurringPlanId` plus `recurringPlanUpdate` for an existing plan. The client does not compensate for a failed plan save by deleting the holding.
- Dashboard and Investments open the shared `InvestmentSaveDrawer` in place, without creation-time navigation. It owns the form, recurring review, and save mutation; successful saves invalidate Dashboard and investment queries. Open edit drafts are initialized once per entity/open cycle, after required event data loads, and do not reset on background query refreshes.
- Linked transactions cannot be edited independently. Correcting a cash-linked investment event synchronizes its transaction, goal effect and derived values atomically, without changing the recurring template. Deleting a confirmed scheduled contribution/premium reverses its cash/goal effect and reopens its original due occurrence when appropriate; advancement skips other settled occurrences. Benefit-linked events remain owned by realization, and received-benefit financial correction/reversal is not implemented.
- Metadata updates cannot change ledger-owned principal, snapshot-owned valuation, or investment currency. Expected benefits are seeded only on creation; later changes use the benefit endpoints. Realization, not a status-only edit, records receipt; received financial fields are immutable, while notes remain editable on open investments.
- Maturity, actual receipt and closure are separate facts. New benefit-driven closures save `closedAt` and `closingBenefitId`, set remaining value to zero and pause active plans atomically. Closure cannot be future-dated or precede confirmed activity. Legacy closure dates are not inferred. Confirmed activity prevents investment deletion; matured investments cannot activate contribution plans.
- Account associations are user-owned and use the investment currency. Contributions, withdrawals, and benefit cash movements do not implicitly convert currencies.

### Investment valuation and analytics ownership

- Period analytics, wealth growth and recorded wealth history require an `InvestmentPositionResolver`; every production caller supplies the shared engine resolver. Resolver-missing fallback branches have been removed without changing active outputs. Category-level dashboard sparklines also pass that resolver to the same builder used by asset-type and retirement trends: opening retained income, zero snapshots and subsequent adjustments follow the engine. Sparkline entries are nullable: a missing historical valuation leaves a gap for that month, not a partial category total or a failed Dashboard request. Current valuation failures remain explicit errors. The uncalled legacy portfolio/date/event valuation helpers and separate cash-flow module have been removed, along with their obsolete tests and mock stubs.

- Prisma-backed `syncInvestmentDerivedValues` and mock `syncMockInvestmentDerivedValues` load the holding, its full confirmed as-of event ledger and latest eligible snapshot within the caller's existing transaction, pass plain facts to `InvestmentCalculationEngine`, and persist the engine's `netInvested` and current value. Mock records already carry the resolved default accounting treatment; per-holding overrides win in both providers. Ordinary stored principal retains its legacy net-capital meaning; savings-insurance principal remains gross premiums, while its no-snapshot stored value now matches the reporting funding estimate. A complete empty ledger yields zero; a non-ledger valuation write preserves legacy capital when no events exist. Missing amounts fail before the derived-value write, allowing the surrounding transaction to roll back. Closed/missing holdings remain untouched. Sources retain persistence-compatible names, and original snapshot dates are preserved. Mock synchronization stays synchronous within existing staged/rollback-protected workflows. No schema, snapshot rewriting or bulk correction is performed.

- Investment detail and performance history now use `InvestmentCalculationEngine` with or without `valuationMode=portfolio`; the parameter remains accepted for compatibility but no longer selects another formula. History resolves each confirmed-event or valid-snapshot date using the same mapper as detail. Future/unconfirmed facts are excluded. Current value remains numeric; missing valuation evidence produces an explicit request error. P/L and simple-return fields are nullable for insufficient capital/settlement evidence or a zero denominator. Default history now uses gross contributed capital, including after withdrawals, and the dated event/snapshot series. Detail consumers display server-provided P/L and gross capital rather than recomputing them from legacy stored net capital.

- `/api/investments/dashboard` uses `InvestmentCalculationEngine` for per-holding positions, period valuations/P/L and wealth-growth endpoints. Paginated `/api/investments`, default/portfolio detail/history and `/api/dashboard` use the same engine and fact mapper, preserving user scoping and response shapes. Paginated reads still load events, snapshots and benefits only for page holdings, with unchanged filtering and pagination and no persistence writes. The engine receives dated facts and an explicit reporting cutoff; services retain aggregation and widget shaping. Ordinary no-snapshot estimates include opening and subsequent retained income, without classifying either as capital or external receipts. Snapshot values include only eligible subsequent activity. Widget `responseContext.calculationVersion` is `2`. Incomplete current valuation evidence produces an explicit request error; unsupported wealth-bridge endpoints remain gaps. Savings-insurance reporting policy is unchanged. Both Prisma-backed and mock synchronization use the same engine.

- The event ledger owns principal. The latest eligible valuation snapshot (date, then ID), including zero, owns observed value. Later confirmed ordinary-investment contributions and retained income increase the funding-adjusted estimate; withdrawals and external benefit receipts reduce it. The original observation and `lastValuationAt` are preserved. Date-only observations cover the full UTC day; opening imports are not applied again after an observation.
- Main Dashboard financial analytics now use the same `InvestmentCalculationEngine` position resolver as Investments. `loadReportingFacts` defaults to the shared resolver; recorded wealth history receives it explicitly, and retirement/category trends resolve dated positions with it. `/api/dashboard` calculation version is `2`. Cash, account movements, schedule assumptions, cohort evidence and currency restrictions are unchanged. Estimates are not market or guaranteed surrender values. Reporting reads do not persist them; Prisma-backed and mock synchronization maintain derived current fields during writes using the engine. Snapshot mutation and persistence synchronization still commit together.
- An explicitly entered one-time current value, including zero, creates an initial valuation snapshot, not a retained-income event. A blank value does not create a snapshot. Explicit historical income imports remain supported separately.
- New insurance payments are `PREMIUM` events. Premium reports also recognize legacy insurance `CONTRIBUTION` and `OPENING_BALANCE` history without rewriting it. Protection products are excluded from portfolio capital/value/receipts/performance. Savings-linked capital and actual receipts remain included; coverage and expected benefits never become actual wealth or receipts.
- Policy snapshots are optional in the Investments workspace. Missing policy snapshots use funding-based estimates, never arbitrary manual legacy policy values. Ordinary investment estimates additionally include retained income. Paginated `/api/investments` rows use the shared engine for contributed/received totals, nullable P/L, source and premiums and include investment-scoped benefits. Events, snapshots and benefits are loaded only for page holdings; pagination/filtering and user scoping are unchanged, with no cross-currency aggregation or persistence writes. The grid does not depend on dashboard enrichment. The unused default unpaginated service path has been removed. Off-page details may still request `/api/investments/:id?valuationMode=portfolio`; default detail uses the same engine. All four KPIs and Wealth Growth Breakdown share the recorded lifetime cohort and currency; open allocations and growth exclude closed holdings.
- Growth points retain gross capital and cumulative receipts and use the unified valuation at each reporting cutoff. `state.portfolioValue`, `state.returnAmount` and affected `breakdown.returns` retain nullable contracts for insufficient evidence; clients preserve gaps rather than inventing gains. Missing policy snapshots alone no longer create gaps. Numeric P/L still requires capital history. Future-start holdings without earlier confirmed activity do not affect earlier wealth.
- Grouped asset rows expose confirmed `premiumsPaid` separately from principal. Insurance widgets use this history, show only expected benefits as upcoming, and exclude paused plans from due dates. Recurrence advancement respects the plan end date.
- Current-allocation and period analytics are scoped to selected non-closed holdings and exclude future facts. Their capital basis is gross confirmed contributions, not the legacy net `totalInvested` field. P/L adds withdrawals and benefit receipts to remaining value before subtracting gross capital; retained income is not counted as an external receipt. Opening imports are separate from new period cash deployment.
- The separate `lifetimePerformance` response is one object (null without non-protection holdings) for recorded open/closed history, excluding protection products and closed holdings from current wealth. It sums the already-resolved holding values and cash totals rather than repeating valuation and evidence checks. History is explicitly partial; unresolved capital or verified settlement evidence makes P/L/return unavailable, not a missing policy snapshot. Default and `valuationMode=portfolio` detail/history use the same engine; separate client cache keys remain for compatibility.
- `AnalyticsEngineService.calculateWealthGrowth` owns the evidence-gated Since Onboarding wealth bridge. The first eligible holding's creation-day closing wealth (UTC, capped at now) forms the baseline. No fiscal bridges or local period selector are provided; Portfolio Growth owns timeframe exploration. Later historical holdings add onboarding-day wealth separately from external cash activity; opening imports never become new contributions. All endpoints use the shared engine position resolver with dated facts, without today's stored-capital fallback. Verified settlements retain period receipts with zero wealth after closure; missing evidence remains nullable. The client draws geometry and formats server metrics only.
- Wealth growth is `closing - opening - newly onboarded`; period P/L is that growth minus net funding (`contributions - receipts`). Growth percentage divides by positive opening wealth, not contributed capital. Percentage attribution is available only for nonnegative net funding and P/L with a positive sum. Estimated endpoints make performance estimated. History is partial: unmatched internal transfers, late imports into tracked holdings and mutable historical corrections cannot establish a complete as-known-at-the-time report. Portfolio Growth retains its existing open-holding scope.
- Investment receipt cards distinguish recorded expected amounts (including zero) from date-only reminders. The upcoming-maturity KPI sums recorded expected maturity benefits due today through day 90, not valuations; its counts identify partial coverage. Overdue expected benefits appear in the separate receipts card. These rules do not make expected receipts actual cash.
- The grouped dashboard response exposes monthly portfolio growth, annual fiscal capital deployment, monthly drill-down children, and dated breakdown/value-source components. The client selects and formats these facts rather than rebuilding history from current holding totals.
- Capital Deployment monthly children include `capitalAdditions` derived by the analytics engine from the exact period events and premium classification used by `newContribution + newPremium`. Selecting a monthly bar opens the shared `AppDrawer` as a read-only Capital Added list; no separate event fetch, client-side financial aggregation, schedule inference or schema change is involved. Detail rows are omitted from Growth to avoid duplicating the ledger payload.
- Mixed-currency dashboard aggregation is rejected, including closed non-protection holdings used by lifetime KPIs; no currency conversion is implemented. The paginated holdings workspace remains available when analytics fails. Portfolio widgets use full scoped widget collections rather than the table page.
- Query keys normalize investment IDs to numbers. Financial mutations refresh cash consumers, and benefit changes invalidate paginated investment queries. Detail history and benefits distinguish loading, failed reads, and actual empty results.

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

Linked benefit payouts resolve destination from component transaction, submitted/stored benefit, then investment account; the effective account must be owned and currency-compatible. Transaction-free manual realization remains supported. Full receipt safeguards and known deferrals are maintained in the [documentation index](./INDEX.md#investment-cash-activity). The dashboard's Swagger operation describes these additions; a complete typed OpenAPI schema for its entire widget response is not currently defined.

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

Cash outlook subtracts complete current-month unpaid commitments (arrears included once) from current active-account cash. Expected maturities and next-month obligations remain separate; negative projections are shortfalls, not clamped balances. Retirement uses the existing open-holding Retirement bucket, full next-month scheduled contributions rather than unpaid dues, and the same overall wealth denominator as the KPI. A positive compatible-currency denominator is required; missing full schedules yield null funding, while an empty schedule yields zero. Mixed-currency sums are unavailable, with no conversion. No non-protection holdings yields known zero current portfolio value but unavailable lifetime performance. Missing observations, partial history and runtime estimates remain explicit. Source failures propagate as errors instead of fabricated successful empty financial results.

The parent uses one `['dashboard', 'analytics']` query and passes all migrated data/loading/error states to children; none of these widgets queries Investments analytics. `useDashboard` page-data now owns only the bounded recent transaction page. Initial loading makes exactly these two API requests, without goals, categories, accounts, investments or taxonomy collections. Existing mutation invalidations of `['dashboard']` refresh both reads. The Investments endpoint retains its top-level `lifetimePerformance` object/null and exactly seven widgets, and does not load main Dashboard financial-account history. Neither migration changes persistence schemas or default investment detail valuation.

Recent Transactions uses the transaction collection API: `GET /api/transactions?page=1&limit=10&sortBy=date&sortDirection=desc`, ordered by recorded `date` rather than `createdAt` (both adapters use descending ID as a tie-breaker). Only response `data` rows are consumed; page summaries are not Dashboard financial metrics. Saved category presentation comes from the page projection, preserving recorded label priority. Failed/malformed reads expose retry and remain distinct from successful empty pages. Recent Transactions' View All and Financial Movement Summary's View Transactions pass an empty prefetched array and null prefill filter through the existing callback. App clears any prior prefetch/filter state and Transactions starts its normal 25-row, date-descending page query with server pagination and summaries; the ten-row page is never seeded as a complete collection. No additional transaction page or full-collection fetch is made during initial Dashboard loading.

Form resources are deferred: Transaction action fetches `['categories']`, `['financial-accounts']`, `['goals']` using the existing feature APIs and query cache, and supplies accounts to the form rather than fetching twice. Investment action checks accounts; its existing reference-data hook reuses the same account cache while loading taxonomy and metadata only after opening. Successful resources have a local 30-second freshness window and normal invalidation. Goal and Category drawers mount only on open and own category loading/error/retry states. Account creation requires no collection read, while full account/goal details still load by ID for editing. Pending prerequisite actions expose a status and disable Quick Actions; failed or malformed resources expose an explicit retry, not a setup warning. Only successful empty categories/accounts trigger setup warnings. Account saves invalidate the shared account cache and existing reporting/reference queries instead of issuing a Dashboard-specific refresh collection read.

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
- Do not inject Prisma adapters directly into services.
- Keep mock and database-backed adapter shapes compatible.
- Keep repository naming and layering consistent across features.
- Keep `Transaction`, `InvestmentEvent`, and `ValuationSnapshot` semantically separate.
- Do not infer accounting behavior from product names or UI categories.
- Preserve historical interpretation when configuration changes.
- Treat expected events as non-realized until confirmed.
- Keep user ownership checks on the server.
- Update technical diagrams and schema documentation when boundaries or data relationships change.
