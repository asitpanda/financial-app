# My Financial: evidence-based knowledge audit

> **Historical archive: not a living specification and not part of task routing.**
> Current knowledge lives in [../../INDEX.md](../../INDEX.md). Finding, decision and capability IDs from this audit (C, D, F, K) are maintained in [../../KNOWN_GAPS.md](../../KNOWN_GAPS.md), [../../DECISIONS.md](../../DECISIONS.md) and [../../FINANCIAL_RULES.md](../../FINANCIAL_RULES.md); those documents supersede the status statements below.
>
> | Archive metadata | Value |
> |---|---|
> | Audit date | 2026-12-31 |
> | Audited revision | `7208db5ee84ef48360a46ac98209140e85055936`. The audit session recorded a clean worktree at its start and at its end, and the repository head was this commit when the archive was made. |
> | Archive-copy revision | Same base commit; the copy was added in the working tree during the documentation migration, before that migration's commit. |
> | Execution status | Read-only source assessment. No tests, builds, migrations, database or browser checks were executed. All validation and coverage statements remain unverified. |
> | Sanitization | The only change from the original is that the local absolute path prefix in source links was replaced with repository-relative links. The scan for credentials, personal data and other machine-specific metadata found nothing further. Line numbers in source links refer to the audited revision and may have drifted. |
> | Evidence limits | Section 8.3 lists what was not inspected. The audit does not claim exhaustive coverage of the 668 tracked files. |

Date: 31 December 2026  
Repository: asitpanda/financial-app  
Method: read-only source assessment of the current checkout.

## Assessment boundaries and status

**This is a broad repository assessment, not an exhaustive certification of every file or financial path.** The inventory covers 668 tracked files, including 243 test files: 129 client and 114 server. Twenty-two have `.api.test` names, including client HTTP-wrapper tests; that count is not a count of full-stack integration suites. All ten documents under `docs` and all nine tracked Copilot customization files were inventoried. Financial engines and the principal service/workflow paths received direct implementation inspection; other features received representative service, route, schema, or client inspection.

No repository files were changed. No application, test, build, lint, migration, database, or browser-interaction commands were executed. Worktree status was empty at the start and again before report generation. Only this assessment and session-local evidence/todo records were produced.

The following limitations apply throughout:

- Tests were read, **not run**. Passing results and coverage percentages are **UNVERIFIED**.
- No live database, deployed schema, production data, logs, credentials, or account contents were inspected.
- No authenticated browser validation, screenshots, contrast measurements, responsive acceptance, or keyboard/touch execution was performed.
- Not every component, DTO, adapter method, test assertion, SQL statement, or documentation paragraph was inspected. The most important outstanding areas are listed in section 8.
- External approval records, branch protections, remote CI, deployment history, and organizational requirements were not consulted.
- Source-proven behavior is **VERIFIED AS-IS**, not automatically an approved business rule. Recommendations are **PROPOSED**. No feature is called **IMPLEMENTED & VERIFIED** in the execution-tested sense.
- No **APPROVED TO-BE** designation is assigned without approval evidence. A document saying "deferred" or "proposed" is not that evidence.

Source links below use repository-relative labels and exact local-file targets. Evidence IDs are reused in the tables to avoid repeating long paths. These IDs are the report's evidence register, not test results.

## Evidence register

| ID | Source and inspected responsibility |
|---|---|
| E01 | [server/src/investments/calculation/investment-calculation.engine.ts:81](../../../server/src/investments/calculation/investment-calculation.engine.ts:81): treatment policy, flow classification, valuation, position, series, eligibility and settlement helpers; full implementation read. |
| E02 | [server/src/investments/investments.service.ts:1239](../../../server/src/investments/investments.service.ts:1239): reporting fact loading, shared resolver, widget aggregation, lifetime performance, detail/history and mutation orchestration. Also inspected creation, page enrichment, category aggregation and schedule reconciliation. |
| E03 | [server/src/investments/analytics/analytics-engine.service.ts:15](../../../server/src/investments/analytics/analytics-engine.service.ts:15): period analytics, fact loading, onboarding bridge and recorded wealth; full implementation read. |
| E04 | [server/src/investments/analytics/analytics.types.ts:52](../../../server/src/investments/analytics/analytics.types.ts:52): `reconcileWealthGrowth`; [period-generator.ts:10](../../../server/src/investments/analytics/period-generator.ts:10): UTC month/fiscal periods. |
| E05 | [server/src/transactions/financial-movement.ts:4](../../../server/src/transactions/financial-movement.ts:4): decimal cash sums, account movements, classification and Dashboard movement periods; full implementation read. |
| E06 | [server/src/transactions/transaction-calculation.engine.ts:60](../../../server/src/transactions/transaction-calculation.engine.ts:60): complete-ledger running balances, row projections and reporting; full implementation read. |
| E07 | [server/src/transactions/transaction-reporting-period.ts:11](../../../server/src/transactions/transaction-reporting-period.ts:11): IST range parsing and daily/monthly/fiscal grouping; full implementation read. |
| E08 | [server/src/transactions/transactions.service.ts:29](../../../server/src/transactions/transactions.service.ts:29): paginated/reporting reads, contribution/withdrawal commands, attachment, replay and balance checks; full implementation read. |
| E09 | [server/src/financial-accounts/financial-accounts.service.ts:22](../../../server/src/financial-accounts/financial-accounts.service.ts:22): legacy current balances versus explicit as-of balances and recorded history; full implementation read. |
| E10 | [server/src/financial-accounts/repositories/financial-account.prisma.repository.ts:86](../../../server/src/financial-accounts/repositories/financial-account.prisma.repository.ts:86) and [financial-account.mock.repository.ts:77](../../../server/src/financial-accounts/repositories/financial-account.mock.repository.ts:77): current flow sums and history fact mapping. |
| E11 | [server/src/goals/goal-progress.ts:3](../../../server/src/goals/goal-progress.ts:3), [goals/repositories/goal.prisma.repository.ts:80](../../../server/src/goals/repositories/goal.prisma.repository.ts:80), [dashboard/dashboard-overviews.ts:28](../../../server/src/dashboard/dashboard-overviews.ts:28): goal delta, rebuild and Dashboard progress. |
| E12 | [server/src/investment-contribution-plans/recurring-schedule-calculator.service.ts:9](../../../server/src/investment-contribution-plans/recurring-schedule-calculator.service.ts:9): UTC due dates, anchor-day clamping and unsettled occurrence search; full implementation read. |
| E13 | [server/src/investment-contribution-plans/investment-contribution-plans.service.ts:139](../../../server/src/investment-contribution-plans/investment-contribution-plans.service.ts:139): schedule reporting, historical preview/confirmation, activation checks and transactional ownership lookup. |
| E14 | [server/src/investment-contribution-plans/repositories/contribution-plan.prisma.repository.ts:457](../../../server/src/investment-contribution-plans/repositories/contribution-plan.prisma.repository.ts:457) and [contribution-plan.mock.repository.ts:547](../../../server/src/investment-contribution-plans/repositories/contribution-plan.mock.repository.ts:547): expected-event generation and duplicate cadence arithmetic. |
| E15 | [server/src/financial-workflows/financial-workflow.repository.ts:8](../../../server/src/financial-workflows/financial-workflow.repository.ts:8), [financial-workflow.port.ts:10](../../../server/src/financial-workflows/financial-workflow.port.ts:10), [financial-workflow.prisma.repository.ts:23](../../../server/src/financial-workflows/financial-workflow.prisma.repository.ts:23), [financial-workflow.mock.repository.ts:119](../../../server/src/financial-workflows/financial-workflow.mock.repository.ts:119): workflow session and provider implementations. |
| E16 | [server/src/mockdata/mock-unit-of-work.ts:15](../../../server/src/mockdata/mock-unit-of-work.ts:15) and [financial-state.ts:34](../../../server/src/mockdata/financial-state.ts:34): staged asynchronous stores and separate synchronous rollback helper. |
| E17 | [server/src/investments/repositories/investment-valuation.ts:7](../../../server/src/investments/repositories/investment-valuation.ts:7) and [investment-mock-valuation.ts:12](../../../server/src/investments/repositories/investment-mock-valuation.ts:12): engine-driven persisted derived values; both implementations read. |
| E18 | [server/src/investment-events/investment-events.service.ts:16](../../../server/src/investment-events/investment-events.service.ts:16), [repositories/event.prisma.repository.ts:77](../../../server/src/investment-events/repositories/event.prisma.repository.ts:77), [event.mock.repository.ts:34](../../../server/src/investment-events/repositories/event.mock.repository.ts:34): event creation, correction, deletion and provider differences. |
| E19 | [server/src/investment-benefits/investment-benefits.service.ts:69](../../../server/src/investment-benefits/investment-benefits.service.ts:69), [repositories/benefit.prisma.repository.ts:180](../../../server/src/investment-benefits/repositories/benefit.prisma.repository.ts:180), [benefit.mock.repository.ts:175](../../../server/src/investment-benefits/repositories/benefit.mock.repository.ts:175): receipt validation, realization and settlement. |
| E20 | [server/src/dashboard/dashboard.service.ts:20](../../../server/src/dashboard/dashboard.service.ts:20): financial position, cash commitments, retirement and recorded wealth; full implementation read. |
| E21 | [server/prisma/schema.prisma:150](../../../server/prisma/schema.prisma:150): transactions/goals; [schema.prisma:249](../../../server/prisma/schema.prisma:249): accounts, investments, events, plans, benefits and snapshots. Schema read. [server/prisma/sql/core_schema.sql:151](../../../server/prisma/sql/core_schema.sql:151): metadata validation trigger; SQL inspected selectively. |
| E22 | [server/src/database/db-provider.ts:11](../../../server/src/database/db-provider.ts:11), [app.module.ts:21](../../../server/src/app.module.ts:21), [investments/investments.module.ts:19](../../../server/src/investments/investments.module.ts:19): provider binding and module registration. |
| E23 | [server/src/auth/auth.service.ts:14](../../../server/src/auth/auth.service.ts:14), [auth.module.ts:13](../../../server/src/auth/auth.module.ts:13), [investment-asset-taxonomy/investment-asset-taxonomy.service.ts:9](../../../server/src/investment-asset-taxonomy/investment-asset-taxonomy.service.ts:9): direct persistence/provider exceptions. |
| E24 | [server/src/user-preferences/user-preferences.service.ts:6](../../../server/src/user-preferences/user-preferences.service.ts:6), [user-preferences.module.ts:10](../../../server/src/user-preferences/user-preferences.module.ts:10), [locker/locker.service.ts:13](../../../server/src/locker/locker.service.ts:13), [categories/categories.service.ts:7](../../../server/src/categories/categories.service.ts:7): representative nonfinancial feature services. |
| E25 | [client/src/routing/screenRegistry.tsx:59](../../../client/src/routing/screenRegistry.tsx:59), [api/client.ts:4](../../../client/src/api/client.ts:4): navigation and authenticated HTTP boundary. |
| E26 | [client/src/features/investments/Investments.tsx:1](../../../client/src/features/investments/Investments.tsx:1), [hooks/useInvestments.ts:39](../../../client/src/features/investments/hooks/useInvestments.ts:39), [components/InvestmentsDashboardView.tsx:1](../../../client/src/features/investments/components/InvestmentsDashboardView.tsx:1): holdings queries, dashboard composition and cache ownership. |
| E27 | [client/src/features/investments/investments.selectors.ts:332](../../../client/src/features/investments/investments.selectors.ts:332): legacy KPI path; [investments.selectors.ts:968](../../../client/src/features/investments/investments.selectors.ts:968): receipt deduplication/outlook; [investments.selectors.ts:1087](../../../client/src/features/investments/investments.selectors.ts:1087): annual premiums and insurance aggregation. |
| E28 | [client/src/features/investments/hooks/useContributionPlans.ts:15](../../../client/src/features/investments/hooks/useContributionPlans.ts:15), [useInvestmentBenefits.ts:9](../../../client/src/features/investments/hooks/useInvestmentBenefits.ts:9), [useInvestmentSnapshots.ts:9](../../../client/src/features/investments/hooks/useInvestmentSnapshots.ts:9): financial mutation invalidation. |
| E29 | [client/src/features/dashboard/Dashboard.tsx:249](../../../client/src/features/dashboard/Dashboard.tsx:249), [useDashboard.ts:10](../../../client/src/features/dashboard/useDashboard.ts:10), [transactions/useTransactions.ts:46](../../../client/src/features/transactions/useTransactions.ts:46): Dashboard layout, action prerequisites and transaction queries. |
| E30 | [client/src/features/transactions/components/TransactionCreateDrawer.tsx:19](../../../client/src/features/transactions/components/TransactionCreateDrawer.tsx:19), [accounts/components/FinancialAccountFormDrawer.tsx:1](../../../client/src/features/accounts/components/FinancialAccountFormDrawer.tsx:1): component-owned API orchestration. |
| E31 | [client/src/features/investments/components/PortfolioGrowthChart.tsx:57](../../../client/src/features/investments/components/PortfolioGrowthChart.tsx:57), [InsurancePositionWidget.tsx:69](../../../client/src/features/investments/components/InsurancePositionWidget.tsx:69), [transactions/components/TransactionReportingCharts.tsx:9](../../../client/src/features/transactions/components/TransactionReportingCharts.tsx:9): representative tooltip, geometry and accessibility inspection. |
| E32 | [client/src/colors.ts:160](../../../client/src/colors.ts:160), [components/common/SectionCard.tsx:23](../../../client/src/components/common/SectionCard.tsx:23), [utils/currency.ts:6](../../../client/src/utils/currency.ts:6), [utils/date.ts:14](../../../client/src/utils/date.ts:14): shared presentation primitives. |
| E33 | [client/src/features/goals/goals.selectors.ts:35](../../../client/src/features/goals/goals.selectors.ts:35): progress, health and goal totals. |
| E34 | [server/src/investments/investments.service.test.ts:66](../../../server/src/investments/investments.service.test.ts:66), [transactions/transactions.service.test.ts:49](../../../server/src/transactions/transactions.service.test.ts:49): stale service-constructor fixtures. |
| E35 | [server/src/transactions/transaction-calculation.engine.test.ts:31](../../../server/src/transactions/transaction-calculation.engine.test.ts:31), [financial-movement.test.ts:20](../../../server/src/transactions/financial-movement.test.ts:20), [financial-accounts/financial-accounts.service.test.ts:164](../../../server/src/financial-accounts/financial-accounts.service.test.ts:164): ledger reconciliation, transfer, date and history tests. |
| E36 | [server/src/investments/analytics/analytics-engine.service.test.ts:137](../../../server/src/investments/analytics/analytics-engine.service.test.ts:137), [repositories/investment-mock-valuation.test.ts:59](../../../server/src/investments/repositories/investment-mock-valuation.test.ts:59): onboarding, valuation and selected provider parity tests. |
| E37 | [server/src/transactions/transactions.api.test.ts:26](../../../server/src/transactions/transactions.api.test.ts:26), [auth/auth.api.test.ts:21](../../../server/src/auth/auth.api.test.ts:21): representative HTTP-contract boundaries; transaction service and guard are substituted in the former. |
| E38 | [server/vitest.config.mts:3](../../../server/vitest.config.mts:3), [vitest.unit.config.mts:3](../../../server/vitest.unit.config.mts:3), [vitest.api.config.mts:3](../../../server/vitest.api.config.mts:3), [client/vite.config.ts:26](../../../client/vite.config.ts:26): quality-runner configuration. |
| E39 | [server/src/transactions/dto/create-transaction.dto.ts:13](../../../server/src/transactions/dto/create-transaction.dto.ts:13), [repositories/transaction.prisma.repository.ts:94](../../../server/src/transactions/repositories/transaction.prisma.repository.ts:94), [transaction.prisma.repository.ts:331](../../../server/src/transactions/repositories/transaction.prisma.repository.ts:331): generic amount/reference validation and persistence. |
| E40 | [server/src/main.ts:56](../../../server/src/main.ts:56), [common/errors/global-exception.filter.ts:14](../../../server/src/common/errors/global-exception.filter.ts:14): request logging, validation and normalized errors. |
| E41 | [server/src/valuation-snapshots/dto/create-valuation-snapshot.dto.ts:17](../../../server/src/valuation-snapshots/dto/create-valuation-snapshot.dto.ts:17), [repositories/valuation-snapshot.prisma.repository.ts:27](../../../server/src/valuation-snapshots/repositories/valuation-snapshot.prisma.repository.ts:27), [valuation-snapshot.mock.repository.ts:31](../../../server/src/valuation-snapshots/repositories/valuation-snapshot.mock.repository.ts:31): observed-value validation and atomic synchronization. |
| E42 | [server/src/investment-events/dto/create-investment-event.dto.ts:37](../../../server/src/investment-events/dto/create-investment-event.dto.ts:37), [investment-events.controller.ts:22](../../../server/src/investment-events/investment-events.controller.ts:22): public standalone event creation, optional amount and string status/source. |

## 1. Executive summary

| Dimension | Assessment |
|---|---|
| Knowledge maturity | **Useful but fragmented.** The index contains extensive behavioral detail rather than remaining a navigation index; architecture, schema guide, README and visualization guidance repeat the same financial rules. See section 7. |
| Architecture | **Consistent dominant pattern, not a universal invariant.** Stable repositories and provider-selected ports are established. Auth, taxonomy and transactional plan ownership contain direct persistence exceptions; preferences omits the stable-repository wrapper. E15, E22-E24. |
| Calculation ownership | **Strong per-holding core; distributed reporting and cash semantics.** One explicit-as-of investment engine feeds principal outputs. Cash balances still have parallel current/history/validation paths; active insurance and expected-receipt calculations remain client-owned. E01-E20, E27. |
| Documentation reliability | **Good explanation, insufficient contract authority.** Important limitations are documented, but missing upgrade scripts, contradictory schema authority, stale ER content and outdated blanket architecture claims undermine unattended development. |
| Financial correctness risk | **High enough to require targeted remediation before certification.** Negative transaction amounts, mock event atomicity/deduplication, out-of-transaction affordability reads and stale financial caches warrant priority. Findings F01-F06. |
| Quality evidence | **Substantial test inventory, unverified health.** Critical service test factories have not followed the workflow refactor. No numeric coverage gates or tracked CI workflows were found. E34-E38. |
| AI readiness | **Ready for supervised, evidence-driven work; not ready for assumptions-based autonomous financial changes.** Instructions are materially better than the enforcement and single-source knowledge structure supporting them. |

The highest-value improvement is not a new platform, repository hierarchy, or analytics architecture. It is to preserve the established engines, close the specific integrity gaps, repair validation evidence, and assign one maintained home to each financial rule.

## 2. Repository knowledge inventory

### 2.1 Structural inventory

| Area | Verified contents and authority |
|---|---|
| Client | React feature screens, hooks, API wrappers, selectors, forms, common cards/grids/drawers, Zustand stores, shared theme/colors/formatters. Seven registered authenticated screens: Dashboard, Transactions, Goals, Categories, Investments, Locker and Settings. Accounts and investment subfeatures are embedded workflows, not separate registered screens. E25-E33. |
| Server | Fourteen controller files for auth, categories, accounts, goals, investments, taxonomy, events, plans, benefits, valuations, locker, preferences, transactions and Dashboard. Root module imports preferences indirectly through auth. E22-E24 and controller inventory. |
| Financial calculation core | Investment position engine; investment analytics; transaction ledger engine; financial movement helpers; recurring schedule calculator; goal delta helper; wealth reconciliation helper. E01-E14. |
| Write coordination | Stable financial workflow session for holding setup/update and contribution/withdrawal commands; feature-adapter transactions for benefit realization, event correction and valuation writes. Two distinct mock atomicity mechanisms coexist. E15-E19, E41. |
| Persistence | Prisma schema; baseline SQL; closure metadata upgrade. No Prisma migration directory or other SQL upgrade files exists in this checkout. Triggers in baseline SQL add invariants not represented by Prisma types. E21. |
| Tests | 243 tracked test files; colocated server unit/HTTP and client component/hook/API-wrapper tests. Presence is not coverage or execution evidence. E34-E38. |
| Quality/configuration | Vitest configurations, TypeScript configs, server ESLint dependencies and scripts, Vite client configuration. No tracked `.github/workflows` files found. Server lint script includes `--fix`; it was not run during this read-only audit. |
| Customization | One repository instruction file, two skills, five test-skill reference files, one Test Writer agent. No repository-scoped instruction subfiles, prompt files, hooks or workflow automation found in the inspected `.github` tree. See section 10. |

### 2.2 Product/module capability map

These are observed capabilities, not a new product specification. Unless noted, approval provenance and exhaustive UI acceptance remain **UNVERIFIED**.

| Module | Purpose, implemented workflow and financial rules | Dependencies and limitations |
|---|---|---|
| Dashboard | Aggregate cash/portfolio/wealth/P&L KPIs; six analytics nodes; recent ten transactions and action drawers. Cash is active-account as-of history; investment positions share the engine. E20, E29. | Accounts, investments, transactions, goals. Partial recorded history; unconverted currencies unavailable; desktop grid lacks responsive span changes. Not a complete immutable net-worth history. |
| Investments | Paginated holdings and separate full-cohort widgets; create/edit, detail/history, activity, valuation, recurring review and settlement workflows. Gross funding and receipts are distinct from legacy net principal. E01, E02, E26. | Metadata, optional user taxonomy, linked account, events, snapshots, benefits, plans. Multi-currency analytics rejected; holdings remain separately queryable. No live trading/NAV tracking inferred. |
| Transactions | Authenticated CRUD, paginated/filterable/sortable records, independent cash reporting, date-range read, investment contribution/withdrawal commands and existing-transaction attachment. E06-E08, E39. | Accounts/categories/goals/investment context. Grid/reporting do not calculate from a single page. Generic create validation does not enforce the same positive-amount invariant as reporting. |
| Financial Accounts | Owned account CRUD, opening balances, current balances, as-of and recorded-history support; account forms opened from other workflows. E09-E10, E30. | Cash transaction links. Legacy current balance is unbounded by date; active-account Dashboard and all-account reporting intentionally have different cohorts. Deletion can remove historical account references through `SetNull`. |
| Goals | Owned goals; Savings/Purchase tracking modes, opening progress, linked transaction effects and recalculation; client health/progress/filtering and Dashboard projection. E11, E33. | Category and linked transactions. Savings treats expenses as negative and other transaction types as positive; Purchase counts expenses and refunds, not investment/transfer funding. No goal currency field in schema. Not a guaranteed investment reservation/mark-to-market ledger. |
| Categories | Owned CRUD classification with name/type/icon/color; current category presentation can enrich transaction rows while recorded labels remain distinct. E24, E39. | Transactions/goals reference categories. Full edit/delete edge behavior and every client validation branch were not inspected. |
| Investment Taxonomy | User-owned hierarchical organization, parent/depth/duplicate-label/default-classification validation; subtree level adjustment. E23. | Optional organizational bucket, not the authoritative treatment source. Metadata validation directly queries Prisma even in a mock-selected application. UI management is integrated into the investment workflow. |
| Insurance | Investment treatments and widgets distinguish savings policies from protection; coverage, premium history, annualized premium, expected benefits and receipt workflows. E01, E19, E27, E31. | Not a separate insurance server module. Coverage is not wealth. Daily-cadence annualization falls through incorrectly to one installment; F11. |
| Investment Events | Confirmed/pending/expected/etc. activity, standalone entry, correction and deletion; linked cash corrected through event workflow. E18, E42. | Principal and valuation synchronization; goal adjustment and schedule reopening on eligible corrections/deletion. Received-benefit events cannot be independently reversed. Mock create differs from Prisma. |
| Contribution Plans | Cadence/anchor/end dates, next due, pause/activate, preview/confirm, historical imports, occurrence reporting, skip and advancement. E12-E14. | Automatic expected-event generator exists but workspace references showed no production caller of its service entry. Do not equate that method with an operating scheduler. Confirmed payments are manual; no automatic deduction. |
| Benefits | Expected entitlement CRUD, actual component realization or quick realization, optional linked bank payout, explicit closure. E19. | Actual dates cannot be future; components must total the benefit amount; payouts use investment classification, no source debit or goal credit. Financial correction of received benefits is not implemented. |
| Valuation Snapshots | Owned observed-value CRUD; zero valid, negative/future input rejected; write and derived synchronization share an adapter transaction. E41. | Values are dated observations, not cash flows. Eligible snapshots precede event estimates. Full update/reassignment authorization matrix remains unverified. |
| Locker | User-owned configurable field definitions and records with validation for options, number/date values, UUIDs and masking metadata. E21, E24. | JSON-backed data, not a financial calculation owner. No encryption-at-rest or secret-vault certification is claimed by this audit. |
| Preferences | Saved currency-symbol/code, light/dark theme and date format; defaults for legacy users. E24, E32. | Presentation only, not conversion, financial timezone, ledger currency or language. Service injects datasource directly. Referenced upgrade files are missing. |
| Authentication | Registration, identifier login, JWT issuance and current profile/preferences; application global guard and client authorization interceptor. E22-E25. | Auth service is a provider-branching/direct-Prisma exception. Database registration normalizes identifiers differently from the inspected mock registration path. Full auth/provider parity is not certified. |

### 2.3 Product scope and future work

The existing [visualization scope](../../../docs/DATA_VISUALIZATION_STANDARDS.md:5) and loaded financial visualization skill describe aggregate wealth monitoring, historical onboarding, manual valuations and manual confirmation. They exclude introducing live trading, NAV/unit tracking requirements, mandatory daily-expense capture, or new navigation modules. These are **documented constraints**, not proof of independently approved product requirements.

Received-benefit reversal, complete as-known-at-the-time history, currency conversion, responsive Dashboard acceptance, and broader retirement projections are not established implemented capabilities. No external approval record was found to elevate these to **APPROVED TO-BE**. Retirement currently means a classified open-holding wealth bucket, not a retirement sufficiency model.

## 3. Verified current-state architecture

### 3.1 Actual dependency diagram

Solid arrows below represent inspected dependencies. Dashed arrows identify actual exceptions to the documented standard, not proposed components.

```mermaid
flowchart TD
  UI["React screens and shared drawers"] --> HOOK["React Query hooks"]
  HOOK --> API["Feature API wrappers"]
  API --> AX["Shared Axios client"]
  AX --> HTTP["Nest controllers / DTO validation / JWT guard"]
  HTTP --> SVC["Feature application services"]
  SVC --> REPO["Stable feature repositories"]
  REPO --> PORT["Datasource ports"]
  DI["Module provider binding"] --> PORT
  PORT --> PA["Prisma adapters"]
  PORT --> MA["Mock adapters"]
  PA --> DB[("PostgreSQL")]
  MA --> MS[("Shared process-local stores")]
  SVC --> WF["FinancialWorkflowRepository"]
  WF --> WS["Provider-selected session"]
  WS --> PA
  WS --> MA
  SVC --> IE["InvestmentCalculationEngine"]
  SVC --> AE["AnalyticsEngineService"]
  AE --> FACT["Event / valuation services"]
  AE --> IE_RES["Engine position resolver"]
  IE_RES --> IE
  SVC --> TE["TransactionCalculationEngine"]
  TE --> FM["Financial movement helpers"]
  SVC --> RC["RecurringScheduleCalculator"]
  PA --> IE
  MA --> IE
  UI -. "Selected drawers call API wrappers directly" .-> API
  AUTH["AuthService"] -. "Provider branch and direct queries" .-> PR["PrismaService"]
  TAX["InvestmentAssetTaxonomyService"] -. "Metadata queries" .-> PR
  PLAN["Contribution plan service"] -. "Ownership query on passed tx handle" .-> PR
  PREF["UserPreferencesService"] -. "Direct datasource injection" .-> PORT
  PR --> DB
```

Evidence: E01-E03, E06, E08, E12-E15, E22-E24, E26, E29-E30. The plan arrow denotes queries on a Prisma transaction client, not use of the root client for that specific branch.

### 3.2 Financial read flow

1. Investment widgets and paginated holdings are independent reads. The widget path loads holdings, benefits and plans, then events/snapshots through the analytics fact loader. Page enrichment loads facts only for page holdings, using three related reads per holding. E02.
2. The investment service supplies treatment, dated facts and settlement evidence to the per-holding engine. It maps position outputs and shapes aggregates; the engine does not fetch or persist. E01-E03.
3. Dashboard coordinates accounts, goals, investment facts and movement reporting. It uses explicit-as-of cash balances and the same investment position rules, not the legacy account current-balance endpoint. E09, E20.
4. Transaction grid and reporting both load the complete ledger and use the transaction engine; the grid receives page rows enriched with full-history balances. Account/Period reporting is independent of page/search/category display state. E06-E08.
5. Current account CRUD/detail reads and affordability checks still use a separate all-time grouped-flow formula. This is an observed exception, not the same calculation with a different name. E09-E10.

### 3.3 Atomic financial write flow

- Holding create/update and contribution/withdrawal commands enter the stable workflow's `run` boundary. Prisma uses serializable isolation; mock uses request-local staged stores and publication checks. E08, E15-E16.
- Contribution coordinates transaction/goal effects, investment event, derived holding values and optional next-due advancement. A request identity can replay matching recorded activity; conflicting reuse rejects. Existing-transaction attachment avoids creating another bank movement. E08.
- Event correction/deletion coordinates linked cash, goal delta, derived values and eligible occurrence reopening inside feature adapter boundaries. E18.
- Benefit realization uses feature adapter atomicity for benefit status, payout/event, closure evidence, zero value and pausing active plans. It does not go through the stable financial workflow. E19.
- Snapshot writes and recalculation are atomic in both inspected provider adapters. E41.
- **Not all validations are transactional:** source affordability is read through the account service outside the passed workflow transaction. Standalone mock event creation has no rollback wrapper. These limit the blanket atomicity claim. F02/F03.

### 3.4 Boundary assessment

- Per-holding engine purity is source-verified: explicit as-of argument, no database, clock read or persistence import. E01.
- Analytics service is not a pure calculation component as a whole: it injects fact services and its fact loader reads the ambient clock. Its period generator also has a default clock. E03-E04.
- Transaction calculations are free of persistence I/O, although decimal cash helpers import `Prisma.Decimal`. This is a package dependency, not a database query. E05-E06.
- Stable repositories are mostly forwarding facades, but implement the repository's declared provider boundary. Their simplicity alone does not justify removing them. E15, E22 and the inspected investment repository.
- No circular dependency was demonstrated in the inspected paths. A complete import/DI graph check was not performed; absence of cycles remains **UNVERIFIED**.

## 4. Calculation ownership registry

This is the highest-priority deliverable. The two tables form one registry joined by ID. Together they supply capability, formula, exact owner/method, source, inputs, outputs, consumers, persistence, history, edge behavior, tests and ownership status.

Notation: `C` = gross eligible capital; `R` = actual withdrawals plus benefit receipts; `I` = retained opening/subsequent income; `V` = remaining wealth. "Tests" means files inspected or located, never tests executed. **Unique** means a clear owner in the inspected production flow, not proof no equivalent code exists anywhere else.

### 4.1 Rules, inputs, outputs and owners

| ID / capability | Verified rule; inputs -> output | Observed owner and exact method; source |
|---|---|---|
| C01 Treatment resolution | Per-holding override, then category metadata, then type metadata, then ordinary investment default -> treatment. Treatment policy decides premium capitalization, retained income, snapshot adjustment and wealth inclusion. | Prisma synchronization `syncInvestmentDerivedValues`; mock synchronization uses resolved record treatment plus override. Engine `TREATMENT_POLICY`. E01, E17, E21. No single owner for all resolution entry points established. |
| C02 Contribution/receipt classification | Confirmed dated opening balance + contributions, plus savings premiums -> C. Opening/subsequent retained income -> I. Withdrawals + benefit receipts -> R. Protection C is zero. | Engine `classifyFlows`, `sumEvents`, `confirmedEvents`. E01. |
| C03 Snapshot valuation | Latest eligible nonnegative finite snapshot by date then ID -> observed V; ordinary later confirmed contributions + income - receipts adjust it, floored at zero. Snapshot covers its entire UTC day. Savings snapshots are not activity-adjusted. | Engine `resolveValuation`, `latestEligibleSnapshot`, `valueFromSnapshot`. E01. |
| C04 Runtime fallback | Ordinary V = max(0,C + I - R); savings V = max(0,C - R); protection V = 0/excluded. Legacy principal fallback depends on capital evidence/completeness. | Engine `resolveValuation`, `classifyFlows`. E01. |
| C05 Stored/net principal | Ordinary net principal = C - withdrawals; savings = C; protection = 0 -> synchronization input. Benefit receipts are not subtracted from this legacy ordinary field. | Engine `resolvePosition`; writers in E17. |
| C06 Holding P/L and return | P/L = V + R - C when capital/amount/settlement evidence is sufficient. Return = P/L/C*100 only when C>0. | Engine `resolvePosition`. E01. |
| C07 Settlement valuation | Closed status and applicable closure date -> remaining zero. Caller-verified receipt/closing-benefit evidence separately controls performance availability. | Engine `isSettled`, `resolvePosition`; service `hasRecordedClosure`; benefit adapter `closeInvestment`. E01-E02, E19. |
| C08 Investment history | Resolve each unique eligible confirmed-event or valid-snapshot timestamp independently -> capital/value/nullable P&L series. Protection history empty; missing valuation raises explicit read error. | `InvestmentsService.getPerformance`; engine `resolvePosition` (engine also exposes `resolveSeries`). E01-E02. |
| C09 Lifetime portfolio | All recorded non-protection open/closed holdings -> sum C,R,V; aggregate P/L = V+R-C if every included performance is known; positive-C return. | `InvestmentsService.buildLifetimePerformance`. E02. |
| C10 Asset/category/retirement groups | Group engine-mapped open holdings -> capital/current value/summed P&L; any unknown P&L makes group P&L/return null. Dated sparklines use shared resolver. | `InvestmentsService.buildCategoryPerformanceRows`, `buildCategorySubPerformanceRows`, `calculateDashboardPosition`. E02. |
| C11 Period activity/capital deployment | Period confirmed events -> opening capital/income separately, new contributions/premiums/withdrawals/benefits/income; net flow = contributions+premiums-withdrawals-benefits. Exact contribution/premium events optionally itemized. | `AnalyticsEngineService.calculate`. E03. |
| C12 Period portfolio performance | Dated resolver values and cumulative engine capital/receipts -> V and P/L; incomplete positions propagate unavailable performance. | `AnalyticsEngineService.calculate`, `resolvePortfolioValue`, `resolvePortfolioValueQuality`. E03. |
| C13 Onboarding wealth bridge | Opening baseline is first eligible onboarding day's UTC close. Later historical onboarding contributes its entry wealth separately. Net funding=Cperiod-Rperiod; growth=closing-opening-onboarded; period P/L=growth-net funding. | `AnalyticsEngineService.calculateWealthGrowth`, `buildWealthGrowthPeriod`; `reconcileWealthGrowth`. E03-E04. |
| C14 Bridge attribution | Growth%=growth/positive opening wealth. Funding/P&L attribution percentages only if both components nonnegative and their sum positive. | `reconcileWealthGrowth`. E04. |
| C15 Recorded overall wealth | Eligible cash as-of + dated investment wealth -> overall wealth; missing endpoint or incompatible currencies -> null. Cash cohort begins at latest active-account onboarding-day close. | `FinancialAccountsService.getRecordedBalanceHistory`; analytics `calculateRecordedWealthHistory`; `DashboardService.getDashboard`. E03, E09, E20. |
| C16 Current account balance | Opening balance + all matching incoming - all matching outgoing -> numeric current balance. No as-of filter in grouped sums. | `FinancialAccountsService.withCurrentBalance`, `getCurrentBalance`; adapters `sumTransactionFlows`. E09-E10. |
| C17 Account debit/credit/classification | Transaction type, source/destination, linked event and treatment -> account legs and external financial category. Noncash imports/retained income excluded; valid internal transfers cancel externally. | `getAccountCashMovement`, `isNonCashInvestmentActivity`, `classifyFinancialMovement`. E05. |
| C18 Running balance / Balance After | Full ledger ordered date asc, ID asc; opening balance plus successive account credits minus debits -> per-account balance. All-account transfers expose both legs, scalar balance null. | Transaction engine constructor, `append`, `resolveRow`, `balancesAt`. E06. |
| C19 Opening/closing and cash reporting | Before-start balance; inclusive range inflows/outflows; closing balance; bucket totals; classification shares=amount/directional total when nonzero. Selected account includes its transfer legs; consolidated flow excludes them. | `TransactionCalculationEngine.report`. E06. |
| C20 Dashboard movement periods | Full ledger -> this/last IST month and all-time income, expense, funding, receipts, internal transfers and net external movement. | `calculateFinancialMovement`. E05, called by E08. |
| C21 Affordability/correction checks | Requested expense/investment amount must not exceed legacy current balance; edits add back eligible prior debit. Event corrections recompute linked account balance and reject below -0.005. | `TransactionsService.validateSourceAccountBalance`; event adapters `assertAccountBalance`. E08, E18. |
| C22 Recurring due dates | UTC date-only anchor plus positive cadence interval; month/quarter/year clamp to month's last day using original anchor day; respect end date; bypass settled dates. | `RecurringScheduleCalculator.calculateDueDates`, `firstDueDateOnOrAfter`, `firstUnsettledDueDate`. E12. |
| C23 Schedule progress and arrears | Dues from stored cursor/shifted due date; reconcile occurrence-linked confirmations/skips. Remaining=max(due-paid,0); paid capped; overpayment separate; cash needed=current balance+arrears. | Plan service `findScheduledOccurrencesByInvestmentIds`; investment service `buildContributionScheduleProgress`. E02, E13. |
| C24 Historical onboarding | Preview/confirm modes OPENING_BALANCE and TRACK_FROM_TODAY; selected reviewed history or explicit opening principal/income -> plan + events. Default opening imports dated today; no fabricated full historical ledger. | Plan service `previewRecurringPlan`, `confirmRecurringPlan`; adapter `createPlanWithHistoricalEvents`. E13. |
| C25 Cash after commitments | Compatible known cash - complete current outstanding schedule -> cashAfterCommitments. Next month's needed cash and expected maturities remain separate fields. | `DashboardService.getDashboard`. E20. |
| C26 Retirement funding/share | Open RETIREMENT bucket; sum matching known next-month scheduled payments; wealth share=corpus/positive compatible overall wealth. Not a retirement projection. | `InvestmentsService.calculateDashboardPosition`; `DashboardService.getDashboard`. E02, E20. |
| C27 Goal funding | Savings: expense negative, other types positive. Purchase: expense positive, income refund negative, others zero. Persisted progress=opening+linked transaction deltas. | `resolveGoalTransactionDelta`; goal adapter `update`; transaction/financial workflow/event writers. E08, E11, E15, E18, E39. |
| C28 Goal progress/health | Progress bounded to 0..100; client health compares progress with deadline/elapsed pace, then fallback 40% threshold. Dashboard uses bounded percentage and top-three projection. | Client `getProgress`, `getGoalHealth`, `getGoalInsights`; server `getGoalsOverview`. E11, E33. |
| C29 Insurance reporting | Aggregate active policy coverage/premiums; annualization year amount/interval, month *12, quarter *4, week *52; other unit falls through to one amount. | Client `getInsurancePositionData`, private `getAnnualizedPremium`; widget also reduces filtered policy annual premiums. E27, E31. |
| C30 Expected receipt outlook | Explicit expected benefits, excluding realized ones; suppress maturity-date reminder when same-day maturity benefit exists; unknown reminder amount remains null. Group by horizon/year; annual outlook excludes death/surrender. | Client `getExpectedMaturitiesAndBenefits`, `getUpcomingMaturitiesAndBenefits`, `getExpectedReceiptSummary`, `getAnnualMaturityOutlook`. E27. |
| C31 Dashboard expected maturity | Sum recorded expected MATURITY benefits due within 90 days; track unmatched maturity-date reminders separately. Do not use current valuation as expected receipt. | `InvestmentsService.buildDashboardSummary`; Dashboard consumes its maturity fields. E02, E20. |
| C32 Benefit realization | Component amounts must sum to final benefit amount within 0.000001; valid actual receipt components -> received benefit, events and optional bank payouts; optional explicit closure. | `InvestmentBenefitsService.assertRealizable`, `realize`, `quickRealize`; provider adapters. E19. |
| C33 Derived synchronization | Complete confirmed as-of ledger + latest eligible snapshot -> engine net principal/value/source/date persisted on financial writes; closed/missing holding skipped. | `syncInvestmentDerivedValues`, `syncMockInvestmentDerivedValues`. E17. |
| C34 Period/currency/precision | Investment periods UTC; transaction ranges IST; fiscal start passed internally as zero-based 3, transported as month 4. Cash sums use Decimal then numbers; investment arithmetic largely number/Float. No FX conversion. | `generatePeriods`, `resolveTransactionPeriod`, `getTransactionReportingPeriods`, `sumCashAmounts`; schema and callers. E02, E04-E07, E21. |
| C35 Legacy alternate client performance | Current value minus stored invested value; multiple client KPI/category/time-series builders retain separate formulas. | `getInvestmentDashboardKpis`, `getInvestmentCategoryPerformanceRows` and related selectors. E27. Only the KPI export's references were exhaustively checked: definition plus tests, no production reference located. |

### 4.2 Consumers, persistence, history, edge cases and test evidence

Test abbreviations:

- **TI**: [investments.service.test.ts](../../../server/src/investments/investments.service.test.ts), subject to stale workflow fixture F05.
- **TA**: [analytics-engine.service.test.ts](../../../server/src/investments/analytics/analytics-engine.service.test.ts).
- **TT**: [transaction-calculation.engine.test.ts](../../../server/src/transactions/transaction-calculation.engine.test.ts).
- **TM**: [financial-movement.test.ts](../../../server/src/transactions/financial-movement.test.ts).
- **TF**: [financial-accounts.service.test.ts](../../../server/src/financial-accounts/financial-accounts.service.test.ts).
- **TP**: [recurring-schedule-calculator.service.test.ts](../../../server/src/investment-contribution-plans/recurring-schedule-calculator.service.test.ts) and plan service/adapter tests located in that feature.
- **TS**: [investment-valuation.test.ts](../../../server/src/investments/repositories/investment-valuation.test.ts), [investment-mock-valuation.test.ts](../../../server/src/investments/repositories/investment-mock-valuation.test.ts).
- **TC**: [client investments.selectors.test.ts](../../../client/src/features/investments/investments.selectors.test.ts).

| IDs | Production consumers; persistence/history | Edge cases and relevant existing tests | Ownership assessment |
|---|---|---|---|
| C01 | Investment reads, synchronization, payment classification. Resolved treatment mostly runtime; override and metadata persisted. | Default ordinary; savings versus protection; metadata/provider differences. TI/TS. | **Distributed/partly duplicated** resolution; engine policy unique. |
| C02-C06 | Holdings page/detail, investment widgets, Dashboard, historical analytics, synchronization. Runtime outputs; C05/C33 persisted. | Confirmed/as-of only; zero snapshot valid; missing amount produces unavailable valuation/P&L; missing capital -> null P&L; zero/nonpositive denominator -> null return; withdrawals may exceed principal. TI/TA/TS exercise engine indirectly; no standalone engine test file found. | **Unique core**, with legacy alternate C35 and separate aggregate reductions. |
| C07-C08 | Detail/history, lifetime reporting and wealth history. Closure metadata persisted; series runtime. | Unverified legacy closure produces null performance; engine zero handling is not proof of historical closure date. History missing valuation can fail the read. TI/TA; settlement adapters have test files but full closure/rollback matrices unreviewed. | **Split evidence/workflow ownership**, not duplicate financial engines. |
| C09-C10 | Investment KPIs, allocation/performance drill-down and Dashboard retirement. Runtime; current allocation excludes closed while lifetime includes recorded closed holdings. | Unknown constituent P&L poisons aggregate P&L, not known capital/value. Mixed currency rejected/withheld. TI includes group/nullability cases. | **Unique inspected aggregation owners**; same algebra repeated across aggregate scopes. |
| C11-C12 | Growth and capital deployment widgets, annual/monthly detail. Runtime as-of periods. | Future/unconfirmed excluded by loaded facts; activity missing amount is coerced to zero while position/bridge preserve unknown. TA explicitly tests that zero behavior. | **Conflict in missing-data semantics**, F09; amounts classified again outside core. |
| C13-C15 | Wealth Growth Breakdown and main Dashboard progression. Runtime only; onboarding-day baselines and partial supported cohort, not immutable audit history. | Missing dates/capital/snapshot/closure evidence -> nullable endpoints; later onboarding not gain; negative attribution not percentages. TA/TF. | **Defined evidence-gated owners**; duplicated evidence checks exist but serve additional historical constraints. |
| C16 | Accounts collection/detail/forms and write affordability. Runtime from persisted opening/transactions, no date cutoff. | Includes future recorded cash and lacks linked noncash exclusion used by C18; missing flow defaults zero. TF tests legacy and as-of paths separately. | **Conflicting parallel balance path**, F01/F03. |
| C17-C20 | Grid statements, cash charts, Dashboard movement summary and as-of account reads. Runtime; full ledger independent of grid filters. | Zero and negatives preserved for balances; negative movement amount rejected; unknown evidence -> null. Transfer legs cancel only in consolidated external totals; equal-date IDs stable. TT/TM/TF; selected adapter-fact parity test uses mocked Prisma rows, not a live database. | Shared helpers **unique**; separate summary and report aggregations intentional scopes but parity needs guarding. |
| C21 | Generic expense/investment writes, investment contributions and event correction. Validation only; no persisted balance column. | Transfers skip generic balance guard; future entries affect legacy available balance; checks not bound to workflow session; correction tolerance differs from strict requested comparison. Transaction service tests exist but fixture stale; event tests do not establish full concurrent rollback. | **Duplicated/conflicting validation paths**; concurrency result unverified. |
| C22-C24 | Plan preview/confirmation, reporting, payment advance, skip, reopen. Plans/events persisted; due reporting runtime. | Month-end/leap/end date/settled dates; shifted next due retained; missing confirmed payment amount -> incomplete schedule; historical obligations not reconstructed before cursor. TP/TI. Generator arithmetic duplicated in providers; generator production scheduling not established. | Shared calculator **preferred owner**; adapters still duplicate cadence. |
| C25-C26 | Dashboard cash and retirement widgets. Runtime; confirmed cash separate from expected commitments/funding. | Incomplete schedule or incompatible currency -> null; expected receipts not added to cash; no long-term retirement model. [dashboard.service.test.ts](../../../server/src/dashboard/dashboard.service.test.ts) and TI contain related cases. | **Unique orchestration owners**, not projection engines. |
| C27 | Transaction CRUD, goal edits, event correction and linked investment contribution. Persisted `currentAmount`; recalculation uses mutable full linked history without an as-of cutoff. | Opening amount, mode changes, reassignment/refunds/deletion; only Savings accepts contribution goal link. Goal/transaction/event test files exist; complete provider/state-transition coverage not established. | Delta helper **unique**; mutation/rebuild coordination distributed. |
| C28 | Goals page/KPIs and Dashboard three-row goal widget. Runtime from persisted goal progress; current local-day health. | Client zero target -> zero progress; Dashboard invalid target -> null display progress. Overachievement clipped in progress; totalSaved/totalTarget summary unbounded. Client selector tests exist; cross-view zero/unknown parity not established. | **Duplicated presentation rule**, partly different contracts. |
| C29 | Active Insurance Position widget and filtered category totals. Runtime, current plan annualization rather than exact future schedule cost. | Paused plans -> zero annualization; daily cadence incorrectly returns one installment; missing policy values selectively withheld. TC includes month/year examples; daily case coverage unverified. | **Active client owner**, missing day rule F11. |
| C30-C31 | Investments expected receipt widget versus Dashboard cash outlook maturity field. Runtime expected values; never actual wealth/cash. | Unknown amounts counted separately; same-date maturity dedup; overdue appears in near-term expected-benefits list; annual exclusion scope differs from Dashboard. TC/TI. | **Overlapping but non-identical owners**, consolidate shared eligibility only after preserving scopes. |
| C32 | Benefit endpoints, investment settlement UI and subsequent analytics. Benefit/event/transaction/closure writes persisted atomically in inspected paths. | No future receipt, goal payout, debit payout, income-type payout or cash-linked retained income; received financial edits blocked. Benefit service/API/adapter tests located/read selectively; no live rollback evidence. | **Service validation plus adapter workflow**, not a single pure calculation. |
| C33 | Event, snapshot, plan and benefit financial writes; reporting reads recompute rather than trust stale values. | Empty complete ledger -> zero; valuation-only write may retain legacy capital; missing amounts fail; closed rows untouched. TS includes selected cross-provider outputs and synchronous rollback helper case. | **Shared engine owner; duplicated provider fact mapping** is expected. |
| C34 | Investment/cash analytics, stored money and date formatting. Runtime and persistence boundaries. | Mixed Float/Decimal precision, UTC/IST/browser-local conventions; no approved universal rounding policy found. Period/helper tests exist; full cross-engine rollover/currency matrix unverified. | **Distributed policy**, not one universal financial-context owner. |
| C35 | Exported legacy selector paths; KPI function had test-only references in workspace usage results. | Stored net capital cannot safely replace gross denominator after payouts; current-value-minus-capital ignores receipts. TC tests these alternatives. | **Suspected obsolete alternative**. Do not assert active screen corruption or remove all related exports without individual reference checks. |

### 4.3 Unverified calculation requirements

No verified implementation owner was established for FX conversion, inflation/tax-adjusted returns, XIRR/TWR, immutable as-known-at-the-time reconstruction, complete historical arrears reconstruction, retirement sufficiency/projections, or received-benefit financial reversal. These are **UNVERIFIED/not established**, not requests to implement them.

Internal account transfers have an explicit cash owner. A complete cross-holding internal-reinvestment matching/deduplication policy was **not established**. Retained income is correctly separate in the engine, but that is not proof that arbitrary redemption/reinvestment chains are neutral as external portfolio funding. The architecture itself describes unmatched internal transfers as a history limitation.

## 5. Duplicate business logic register

| ID | Implementations / consumers | Risk and proposed authoritative owner | Recommendation |
|---|---|---|---|
| D01 Cash balance and affordability | Account service current formula + Prisma grouped sums + mock loops (E09-E10); transaction engine historical formula (E06); event correction balance checks (E18). | Same account can have different available/current/as-of balances. Shared movement rules and transaction engine are the existing evidence-aware owners; transaction-scoped validation needs repository facts. | **P0/P1:** agree date policy, then reuse financial semantics across reads and transactional validation. Do not remove historical null/evidence handling or introduce a new repository just for reporting. |
| D02 Cadence arithmetic | Shared calculator `advance` (E12), Prisma `advanceByCadence`, mock `advanceByCadence` (E14). | Silent fallback-to-1 interval and unknown-unit behavior differ from shared validation; month-end rules may drift. | **P1:** reuse existing calculator after checking generator reachability. Preserve anchor/end/shifted-due semantics. |
| D03 Investment classification validation | Workflow Prisma metadata lookup (E15); taxonomy service direct lookup/validation (E23); investment service validates via workflow session (E02). | Mock taxonomy defaults can depend on database access; repeated active/type/category logic. | **P1:** choose existing metadata contract behind provider-backed access. Do not create a new domain hierarchy merely to share a lookup. |
| D04 Alternate client investment performance | Legacy KPI/category/time-series selectors (E27) versus engine and service aggregates (E01-E03). | Future developer may reuse wrong denominator/current-only return. One KPI export has only test references; other exports require checks. | **P1:** engine remains per-holding authority. Remove/archive only individually proven-unreachable helpers and obsolete tests, with approval. |
| D05 Expected receipts | Client outlook eligibility/dedup/annual totals (E27) and server Dashboard 90-day maturity totals (E02). | Both are valid different scopes, but status, dedup and date rules can diverge; no central reusable receipt policy established. | **P1:** share stable eligibility/recorded-versus-unknown rules where genuinely common; preserve different horizons and exclusions. No new endpoint required solely for aesthetic symmetry. |
| D06 Goal percentage | Client `getProgress`/insights and server `getGoalsOverview` (E11/E33). | Zero/unknown targets have different outputs; threshold changes can drift. | **P2:** document explicit contracts; reuse a helper if these are intended to match. Do not move all client health presentation server-side without a requirement. |
| D07 Financial query invalidation | Several investment/benefit/contribution helpers and component-local lists (E26, E28, E30) versus transaction hook lists (E29). | Missing account/goal invalidation produces stale financial views. | **P1:** extend existing shared mutation invalidation behavior; avoid a new cache framework. |
| D08 Knowledge duplication | README, index, architecture, schema guide, flow diagrams and standards repeat valuation/closure/reporting contracts. | Partial updates create contradictory "authorities." | **P0/P2:** single rule registry and links; keep diagrams derived and index navigational. |

## 6. Architecture compliance and concrete findings

Severity reflects potential financial/maintenance impact, not a measured incident. "Known gap" identifies source-proven disagreement or missing protection; operational impact may still be unverified.

### F01 - High - Transaction write/read amount contracts disagree

**KNOWN GAP.** Generic transaction create requires a number, not a positive/nonnegative number. Its affordability guard returns for requested amounts <=0, and the Prisma create path persists the value after reference checks. Reporting rejects negative cash movements as invalid. Therefore successful writes can create financially unreadable reporting evidence. E39, E08:486, E06:91.

Separately, generic transaction creation allows future dates, and contribution/withdrawal DTOs use date-string validation without the snapshot/benefit non-future guard. This amplifies F03. Preserve zero-observation support for valuations; it is not permission for negative cash flows.

**Proposed:** enforce the agreed cash-amount invariant at the owning write boundary and reconcile existing-data policy separately. No data correction was performed.

### F02 - High - Mock event create lacks Prisma deduplication and standalone rollback

**KNOWN GAP.** Prisma event creation confirms an existing scheduled occurrence in place or rejects an already-confirmed one, then synchronizes within a transaction. Mock creation unconditionally appends and then calls synchronization. It neither performs this scheduled lookup nor wraps standalone creation in the rollback helper. E18.

The public event endpoint reaches this mock path outside the staged financial workflow. A confirmed incomplete amount can make synchronization throw after the append; the mutation remains in the mock store. A parent staged command protects its own call, but does not protect standalone endpoint calls. E42.

**Proposed:** preserve one provider-facing event creation contract, including expected-to-confirmed transition, duplicate rejection and failure atomicity.

### F03 - High - Affordability checks use unbounded cash outside the write transaction

**VERIFIED AS-IS mechanism; financial failure under concurrency UNVERIFIED.** Source balance validation calls the account service without the workflow's transaction client. That account balance includes future recorded cash, unlike Dashboard/reporting as-of balances. The ordinary create service also validates before entering the repository's transaction. E08:93, E08:171, E08:486; E09-E10.

Serializable isolation cannot be assumed to protect a balance predicate read outside that transaction. Two writes can be validated against a balance not read in either write's serializable snapshot. This is a concrete boundary gap, not an executed concurrent-spend demonstration.

**Proposed:** bind required balance fact reads and invariant checks to the existing unit of work. Decide future-date/overdraft policy before changing intentional transfer behavior.

### F04 - Medium - Documented service boundaries have actual exceptions

**CONFLICT.**

- Auth directly injects Prisma and branches on provider. E23.
- Taxonomy service directly queries metadata through Prisma. This also undermines database-independent mock behavior for default-classification validation. E23.
- Plan service queries `transaction.investment.findFirst` in its ownership helper. This directly contradicts documentation saying application services do not query the transaction handle. E13:530.
- Preferences injects datasource directly, with no stable-repository class. E24. This is a shape exception, not by itself a financial defect.

**Proposed:** document intentional exceptions and fix specific provider/transaction violations with existing contracts. Do not mechanically add a pass-through preferences class merely to make diagrams symmetrical.

### F05 - High quality risk - Critical service test fixtures predate workflow injection

**KNOWN GAP.** Investment and transaction service test factories pass PrismaService-shaped objects into constructor positions now requiring the stable financial workflow repository. Production financial paths call `read`/`run`; those fixtures expose `$transaction` instead. E34 versus E02/E08/E15.

These inspected fixtures cannot exercise the new workflow contract as written. They are source-proven stale tests, **not an executed failure result**. Other read-only cases may not hit the missing methods.

**Proposed:** repair these owning fixtures and add focused workflow failure/concurrency protection before relying on suite inventory or coverage targets.

### F06 - Medium - Cash/goal cache invalidation is incomplete

**KNOWN GAP.** Contribution and benefit mutation helper lists omit `financial-accounts`; event correction/deletion helpers omit goals and account caches. Direct linked-contribution creation in the transaction drawer uses another invalidation list without account refresh. Existing transaction hooks explicitly invalidate these financial consumers. E28-E30.

A refreshed Dashboard query does not invalidate independently cached account/reference or goal queries. Staleness duration depends on mounted queries and React Query policy; no browser reproduction was performed.

### F07 - Medium - Frontend component/API boundary is not consistently followed

**CONFLICT.** The transaction creation drawer calls investment API functions directly and owns React Query plus request identity and invalidation. Account form and transaction edit drawer also contain direct API dependencies. E30 and inspected import references.

This is orchestration embedded in presentation, not a reason to create a global service layer. Move only shared/relevant workflow behavior to established feature hooks when approved.

### F08 - Medium - Reference chart is not full accessibility certification

**KNOWN GAP from static inspection.** Portfolio Growth exposes focusable drill/hover rectangles only in yearly view. Monthly view uses a mouse-only transparent plot interaction and lacks equivalent per-point keyboard targets in the inspected implementation. Its tooltip uses shared colors and geometry bounds, but shares a formatter callback for axes and tooltip values and computes a return percentage in JSX. E31.

Transaction reporting charts provide focus/touch handlers, exact-value formatting and viewport-constrained shared tooltip styling. This is stronger source evidence, not proof of browser acceptance. No claim is made that every existing tooltip complies.

### F09 - Medium - Period activity silently zero-fills missing amounts

**CONFLICT.** Investment period analytics uses `Number(event.amount ?? 0)` for activity. A test explicitly expects missing cash-flow amounts to become zero. Engine positions and onboarding-bridge flows instead preserve incomplete evidence. E03:39, E36 (analytics test at line 565).

Some malformed current data will fail earlier through valuation mapping, so the exact affected public combinations remain unverified. Valid snapshot-backed/current positions can have different evidence from historical period flows; the inconsistent policy should not remain implicit.

### F10 - High knowledge/deployment risk - Missing upgrades and schema authority conflict

**CONFLICT.** Guidance references goal tracking, multiple preference upgrades and the Equity-to-Market rename script; none exists in the checkout. Only baseline SQL and closure upgrade are present. The data guide declares Prisma first, while ER documentation declares SQL canonical. The guide calls investment metadata FKs required; Prisma declares them optional and SQL columns are nullable, with trigger validation supplying additional constraints.

The ER diagram omits goal opening/tracking fields and preferences. Do not infer deployed state or solve this by running the baseline over an existing database.

### F11 - Medium - Daily insurance cadence is not annualized

**KNOWN GAP.** Daily cadence is accepted by the shared recurring model, but client annualization handles only year/month/quarter/week and falls back to one installment for `day`. The insurance widget displays that result with annual premium semantics. E12, E27:1087, [InsurancePositionWidget.tsx:299](../../../client/src/features/investments/components/InsurancePositionWidget.tsx:299).

A daily-plan example would therefore be mislabeled as yearly cost. Choose exact scheduled-year cost versus normalized annualization before implementing; no annual day-count business convention is established.

### F12 - Medium - Enforcement does not match stated quality policy

**KNOWN GAP.** The skill/agent requires 95% statements/branches/functions/lines, but inspected Vitest configs define reporting without numeric thresholds. Server unit/API scripts use `--passWithNoTests`. No tracked CI workflow or automated dependency-boundary check was found. E38.

External quality checks may exist; they are **UNVERIFIED**. Do not present 95% as measured or enforced.

### F13 - Medium - Reporting purity and clock context are only partial

**VERIFIED AS-IS.** The position engine is pure, but analytics fact loading reads its own `now`, the period generator defaults to another `now`, and investment trend helpers use local month boundaries/ambient clock while response context advertises IST. E02-E04.

This is a reproducibility/context concern, not proof a specific month-end output is wrong. Pass one captured reporting cutoff through existing helpers where necessary; no new context framework is justified without a demonstrated need.

### F14 - Low/Medium - Excess technical debt obscures active authorities

**VERIFIED AS-IS.** Major pages/forms disable TypeScript checking, and alternate tested selectors remain alongside server-owned calculations. E26/E29 and usage inspection for C35. Type checking cannot certify disabled files; tests of unused formulas do not establish business confidence.

Keep stable repository facades. Prioritize active type/ownership boundaries and proven dead calculations rather than blanket abstraction removal.

## 7. Documentation gap and conflict register

### 7.1 Every document in the documentation tree

Accuracy here means comparison of inspected content with cited implementation, not a complete line-by-line guarantee.

| Document | Purpose / coverage | Accuracy, overlap, missing knowledge | Action / proposed authority |
|---|---|---|---|
| [docs/INDEX.md:1](../../../docs/INDEX.md:1) | Reading order and extensive recent behavior notes | Materially overlaps architecture, data guide and standards. Contains detailed financial/UI contracts inappropriate to a navigation-only index. Approval/deployment provenance not established. | **Update/Consolidate.** Navigation and status map only; link to owners. |
| [docs/ARCHITECTURE.md:7](../../../docs/ARCHITECTURE.md:7) | Layering, provider patterns, runtime/contracts | Core architecture matches dominant flows. Universal service/no-Prisma and no-transaction-query claims conflict with E23/E13. Early shared-card sizing paragraph says only Investments uses default while later Dashboard rollout uses it. Financial rules repeat across documents. | **Retain/Update.** Own architecture and exceptions; link financial rules and schema/contract authorities. |
| [docs/DATA_MODEL_AND_SCHEMA.md:3](../../../docs/DATA_MODEL_AND_SCHEMA.md:3) | Persistence authority, relationships and deployment guidance | Useful legacy/closure/history limitations; required classification-FK claim conflicts with schema nullability. Missing upgrade paths; financial semantics duplicate architecture; "runtime estimates never persisted" needs qualification because write synchronization persists engine estimates. | **Retain/Update.** Own persistence/deployment semantics and derived-versus-observed storage. |
| [docs/DATA_VISUALIZATION_STANDARDS.md:3](../../../docs/DATA_VISUALIZATION_STANDARDS.md:3) | Financial display, charts, colors, accessibility | Says proposed, while instructions mandate compliance. Older row-height text says both lower Dashboard rows 380px; later override and implementation use 480px fourth row. Accounting table says savings fallback Investments-only, while later text and E20 include Dashboard. | **Retain/Update.** Own visualization policy, explicitly distinguish normative rules, rollout and unverified acceptance. |
| [docs/reference/diagrams/README.md:1](../../../docs/reference/diagrams/README.md:1) | Diagram navigation | Correctly says diagrams are not independent authorities. | **Retain.** Links only. |
| [docs/reference/diagrams/system-context.md:1](../../../docs/reference/diagrams/system-context.md:1) | Financial capability context | Correct separation of expectations and actuals. "Separate currency groups" can imply richer returned grouping than actual single-object lifetime/rejection policy. E02. | **Update.** Align wording with response contract; remain derived overview. |
| [docs/reference/diagrams/domain-overview.md:3](../../../docs/reference/diagrams/domain-overview.md:3) | Domain relationships | Taxonomy -> Accounting Treatment path blurs optional user buckets with metadata classification/override. | **Update.** Explicitly distinguish taxonomy from metadata. |
| [docs/reference/diagrams/financial-flow.md:3](../../../docs/reference/diagrams/financial-flow.md:3) | Contributions, premiums, benefits, atomicity and closure | Good separation of cash/activity/observation. Expected-event generator production reachability and mock standalone creation are not represented. Protection "expense" diagram can be misread as ordinary cash reporting expense, whereas premium is separately classified. | **Update.** Link exact owners and explicit exceptions; avoid another formula authority. |
| [docs/reference/diagrams/application-wiring.md:5](../../../docs/reference/diagrams/application-wiring.md:5) | Client/server/provider/workflow flow | Describes desired boundaries as universal; source exceptions exist. Last paragraph still calls transaction client migration forthcoming despite active reporting UI. | **Update.** Actual diagram plus documented exceptions; remove stale phase narrative. |
| [docs/reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md:3](../../../docs/reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md:3) | Persisted ER reference | SQL-canonical statement conflicts with data guide; missing preferences and goal tracking/opening amount; SQL-vs-Prisma timestamp differences need clear authority. | **Update.** Derived schema view, not competing authority. |

Additional root document:

| Document | Assessment | Action |
|---|---|---|
| [README.md:126](../../../README.md:126) | Useful orientation, but configuration example uses legacy `REACT_APP_API_URL` while Axios uses relative `/api` and Vite proxy; preference deployment instructions reference absent scripts. Repeats schema/workflow and preference contracts. | **Retain/Update/Consolidate.** Own onboarding/run commands; link technical owners. |

### 7.2 Conflict IDs and authoritative destinations

| ID | Gap/conflict | Recommended single home |
|---|---|---|
| K01 | Valuation, retained income, gross/net capital, receipts, P/L and settlement repeated in at least index/architecture/schema/standards | One financial-rules/ownership document; code/DTOs remain executable authority. |
| K02 | Required metadata FKs vs nullable schema plus SQL trigger; SQL-first vs Prisma-first claims | Data model guide: distinguish ORM schema from additional SQL constraints; decide canonical deployment artifact. |
| K03 | Missing goal/preference/rename upgrades | Data model guide and versioned, reviewed upgrade artifacts, only after deployment path decision. |
| K04 | Visualization proposed vs mandatory; responsive requirements vs deferred rollout | Visualization standards: approval/status block and acceptance exceptions. |
| K05 | Historical closed/current/lifetime scope and currency grouping phrasing differ | Financial rule registry and endpoint contract section; diagrams link, not redefine. |
| K06 | No calculation ownership/test/consumer registry or financial decision history | Financial rule registry with stable IDs, evidence and status. Reuse section 4 of this assessment as a proposed starting point. |
| K07 | No concise implemented product/module glossary with exclusions | Short product-scope document or clearly bounded README section, not another architecture rewrite. |
| K08 | Reported validation/phase statements lack command/date/source provenance | A validation-evidence policy in existing test guidance; retain historical claims only with provenance. |
| K09 | Authority of legacy fields and stored runtime estimates ambiguous | Data guide owns storage; financial rules own formulas. Distinguish read-time estimates from persisted write-time derived estimates. |

No document is recommended for immediate deletion. Consolidate first, preserve links and approved historical decisions, and archive only truly superseded material.

## 8. Financial integrity and quality gaps

### 8.1 Behavior checklist

| Concern | Source-supported assessment | Status |
|---|---|---|
| Three accounting treatments | Ordinary and savings participate in wealth; protection excluded; premiums treated by policy. E01. | **VERIFIED AS-IS** |
| Snapshot/fallback/zero | Eligible snapshot zero valid; ordinary adjustments and fallback include retained income; savings funding fallback; no expected benefits in actual wealth. E01/E17. | **VERIFIED AS-IS** |
| Closed/lifetime | Closed remaining zero; recorded open+closed lifetime performance; missing settlement/capital evidence nulls performance. Historical wealth requires stronger dated evidence. E01-E03. | **VERIFIED AS-IS**, legacy coverage partial |
| Historical opening positions | Opening principal/income imports distinct from period additions; onboarding bridge separates later tracked wealth. E03/E13. | **VERIFIED AS-IS** |
| Internal reinvestment | Retained income not external funding/receipt. Complete matching of cross-holding withdrawal/reinvestment chains not established. | **UNVERIFIED beyond retained-income case** |
| Internal transfers | Cash engine cancels external totals and preserves account legs; no FX inference. E05-E06. | **VERIFIED AS-IS** |
| External funding | Linked-account contribution command records bank debit plus eligible event exactly once in inspected Prisma flow; event-only/manual imports need not create cash. E08/E18. | **VERIFIED AS-IS**, mock F02 |
| Insurance/benefits | Expected versus actual separated; premium/coverage semantics distinct; receipt components validated. Daily annualization wrong. E19/E27. | **VERIFIED AS-IS + KNOWN GAP F11** |
| Scheduled vs confirmed | Only confirmed as-of activity feeds actual position; schedule/expected events do not debit bank cash. Occurrence reconciliation and reopen rules exist. E01/E13/E18. | **VERIFIED AS-IS**, generator caller unverified |
| Goal-linked investments | Savings-only contribution linkage and centralized delta helper; no payout goal credit; persisted goal totals are not investment mark-to-market/reservation. E08/E11/E19. | **VERIFIED AS-IS** |
| Precision | Decimal event/plan/benefit/opening balance persistence coexists with Float transaction/investment/goal/snapshot values and JS number reductions. Cash sum helper uses Decimal but converts to numbers. E05/E21. | **KNOWN policy gap**, no measured rounding defect claimed |
| Dates/timezones | Investment/schedule UTC, cash reporting IST, some trend/client date logic process/browser-local; future-date acceptance differs by command. | **VERIFIED AS-IS**, reconciliation unverified |
| Currencies | Major cash/portfolio aggregate guards; no FX. Goals have no currency field; full cross-currency goal-link validation not established. E20/E21. | **VERIFIED AS-IS + UNVERIFIED goal currency policy** |
| Corrections/deletions | Event corrections synchronize linked effects; snapshots resync; confirmed investment history blocks deletion; received benefit correction deferred. E02/E18/E19/E41. | **VERIFIED AS-IS**, full regression matrix unverified |
| Atomic writes | Workflow and feature transactions exist; standalone mock event create not rollback-protected; affordability reads escape write snapshot. | **KNOWN GAP F02/F03** |
| Provider parity | Selected cash-fact and synchronization parity tests exist; event-create differences source-proven; taxonomy directly queries Prisma. | **Not certified**, E18/E23/E35/E36 |

### 8.2 Test evidence versus confidence

Existing meaningful test contracts include:

- Cash ledger reconciliation, transfer legs, deterministic row ordering, historical correction/deletion, known zero/negative balance versus invalid movement, date/currency guards. E35.
- Onboarding wealth, no current-principal historical fallback, settled wealth, expected-versus-actual, zero snapshots, negative P/L and partial evidence. E36.
- Selected synchronization outputs compared between mock and a mocked Prisma transaction; selected transaction adapter facts fed to the same engine. These are valuable unit-level parity checks, **not database integration parity**. E35-E36.
- HTTP routing, DTO transformation, status mapping and unauthenticated responses. The inspected transaction API test substitutes the service and guard, so cannot prove real JWT, persistence, workflow or tenant isolation by itself. E37.

Important unverified or evidence-supported gaps:

1. **Repair service fixture drift first.** Do not write more financial scenario tests against obsolete dependency shapes. F05.
2. No direct tests for the stable workflow/staged mock unit of work were found by tracked-path/reference inspection. End-to-end commit/discard, competing edits, duplicate requests and after-failure store integrity need owning tests.
3. A standalone engine test file was not found. Existing real-engine integration through service/analytics/sync tests offers some coverage; isolate missing high-impact rules rather than duplicating complete matrices.
4. Standalone mock event failed-create rollback and expected-occurrence confirmation parity need direct regression cases.
5. Atomic affordability under competing writes and future-dated balance effects need financial invariant tests; repository `$transaction` call assertions alone do not prove this.
6. Cash/goal invalidation after contribution, withdrawal, benefit, correction and reversal needs focused client workflow coverage.
7. Annual daily cadence; period activity unknown-vs-zero; cross-context UTC/IST boundaries; rounding boundaries and goal currency policy lack established complete protection.
8. No automated architecture-purity/import or documentation-link/schema-consistency guard was found.
9. All code coverage metrics are **UNVERIFIED**. The 95% instruction is not enforced by inspected config thresholds.

### 8.3 Scope not fully inspected

This audit cannot certify complete repository coverage. Remaining inspection scope includes:

- Every client form/schema/selector, obsolete chart, table-column preference, state store and mutation interaction outside the cited reads.
- Complete live adapter parity for auth, taxonomy, locker, goals, account deletion, historical plan edits, category deletion and every DTO field.
- All SQL indexes/triggers/defaults/seeds and baseline-upgrade compatibility; actual deployed migration state.
- Full guard/strategy, session expiration, ownership and endpoint matrix, including live PostgreSQL rollback and isolation behavior.
- Complete test assertions, test run results, coverage, TypeScript diagnostics, bundle/build and lint status.
- Every chart in both themes and constrained dimensions, assistive-technology semantics, mouse/keyboard/touch behavior and responsive breakpoints.
- Complete static import/DI cycle graph, all pass-through/unused exports, remote CI and branch protection, product approval/deprecation provenance.

These remain **UNVERIFIED**, not implicitly passed. Any subsequent audit stage should target these bounded gaps rather than repeat the already traced investment engine.

## 9. Proposed minimal knowledge-base structure

All entries below are **PROPOSED**. Nothing has been created or restructured in the repository.

| Location | Purpose / authoritative knowledge | Reuse and required changes | Update responsibility / consumers |
|---|---|---|---|
| Existing README | Product orientation and runnable setup | Remove duplicated financial/deployment rules; correct Vite configuration guidance; link scope and docs index. | Contributor changing setup; all agents. |
| Existing docs index | Navigation, source hierarchy and document status | Replace long behavioral changelog with concise owner links/status. | Contributor changing knowledge layout; all agents. |
| Existing architecture document | Actual layers, DI, unit-of-work ownership, accepted exceptions, endpoint boundary map | Keep established structure; correct exceptions and move formulas to financial rules; link DTOs instead of copying every transport field. | Feature/architecture change owner; coding and review agents. |
| Existing data model/schema guide | Prisma + SQL constraint relationship, storage semantics, migrations and deployment sequence | Reconcile authority and missing upgrades; explain nullable schema vs trigger requirements and mixed timestamps/precision. | Persistence change owner; coding/review/Test Writer. |
| One new financial-rules/ownership document | Stable calculation IDs, formulas, scope, financial terminology, evidence/unknown behavior, consumers, owning tests and decisions | Consolidate section 4 and duplicated financial prose from index/architecture/standards. Do not copy entire implementation or all transport shapes. | Owner of changed financial capability; visualization skill and Test Writer. |
| One short product-scope location | Implemented capability map, glossary, approved future requirements and explicit exclusions | Prefer a bounded README section if short; otherwise one product-scope document. No duplicate product document in every feature. | Product approval owner plus implementing contributor; planning/review agents. |
| Existing visualization standards | Chart selection, theme/tooltip/accessibility, financial display integrity and acceptance evidence | Retain presentation rules; link formulas; separate normative status from rollout/acceptance gaps. | Visualization change owner; visualization skill. |
| Existing diagrams/ER | Derived summaries of runtime and persistence | Correct metadata arrows, boundary exceptions, preferences/goals and transport scope wording; link authoritative text/code. | Contributor changing underlying flow; all agents. |
| Existing test skill references | Test ownership and validation evidence | Keep procedures, add links to financial IDs, preserve no-execution-without-authorization; align agent and actual enforcement. | Test tooling/contract owner; Test Writer. |

Use source, DTOs and schema as executable authorities. A "single knowledge base" means one repository-native ownership map, not pretending all facts belong in one enormous file. No vector database, RAG service, external publishing or new knowledge platform is justified by this audit.

## 10. Future AI governance recommendations

### 10.1 Existing customization inventory

| File | Assessment and minimal action |
|---|---|
| [.github/copilot-instructions.md:1](../../../.github/copilot-instructions.md:1) | **Retain/Update.** Strong execution consent, reuse, financial atomicity, theme and evidence rules. Treat architecture as required pattern plus documented exceptions, not assumed universal current state. Link authoritative calculation registry instead of repeating every business formula. |
| [.github/skills/financial-visualization/SKILL.md:1](../../../.github/skills/financial-visualization/SKILL.md:1) | **Retain/Consolidate.** Appropriate specific purpose, no fabricated history or unapproved schema/dependencies, execution consent. Repository instructions repeat much presentation guidance; keep always-on invariants short and detailed workflow here/standards. Existing-chart references must not imply those charts passed acceptance. |
| [.github/skills/test-case-writing/SKILL.md:1](../../../.github/skills/test-case-writing/SKILL.md:1) | **Retain/Clarify.** Strong usage guard, contract ownership, financial tests and explicit execution permission. Coverage target is aspirational without measured/configured gates; retain clear separation of generation and authorization. Its no-build restriction should be understood as test-workflow scoped, not an undocumented global inability to validate implementation. |
| [.github/skills/test-case-writing/references/api-tests.md:1](../../../.github/skills/test-case-writing/references/api-tests.md:1) | **Retain.** Own HTTP boundary methodology; distinguish substituted guards/services from full app confidence. |
| [.github/skills/test-case-writing/references/financial-testing.md:1](../../../.github/skills/test-case-writing/references/financial-testing.md:1) | **Retain/Link.** Sound precision/date/identity/reconciliation/rollback rules; add registry links rather than another formula catalog. |
| [.github/skills/test-case-writing/references/react-vitest.md:1](../../../.github/skills/test-case-writing/references/react-vitest.md:1) | **Retain.** Behavior/financial-context emphasis is appropriate; focus invalidation/refresh regressions at client boundary, not duplicate server mathematics. Read selectively during audit. |
| [.github/skills/test-case-writing/references/server-unit-tests.md:1](../../../.github/skills/test-case-writing/references/server-unit-tests.md:1) | **Retain.** Existing narrow unit boundaries are appropriate; update examples/fixtures with workflow contract when relevant. |
| [.github/skills/test-case-writing/references/test-style.md:1](../../../.github/skills/test-case-writing/references/test-style.md:1) | **Retain.** Naming hierarchy authority. Existing nested transaction reporting route describe does not follow the prescribed flat route grouping; low priority compared with financial assertions. |
| [.github/agents/test-writer.agent.md:1](../../../.github/agents/test-writer.agent.md:1) | **Retain/Trim duplicates.** Delegates to test skill and preserves execution consent. Repeats skill coverage rules; no separate broad team of financial/architecture agents needed. |

No customization file was edited, generated or retired.

### 10.2 Minimum future safeguards

1. Keep one short always-on instruction file: source-first evidence, financial owner lookup, no unapproved data/schema changes, atomicity/currency/date integrity, and explicit test-execution consent.
2. If instruction length remains excessive after consolidation, use only client and server scoped instructions for implementation-specific rules. No per-widget instruction files.
3. Keep the two existing skills and one Test Writer agent. Do not generate a generic agent for each expert role in the audit prompt.
4. Establish lightweight approved architecture checks: services cannot import concrete adapters/Prisma except listed exceptions; per-holding engine cannot read clock/persistence; frontend components should not add direct API orchestration.
5. Add financial quality gates to existing tooling after approval: selected cross-provider fixtures, atomic failure/replay invariants, balance/wealth reconciliation, partial evidence, date and currency boundaries.
6. Configure measurable coverage policy for agreed owning scope; do not make test count, a mocked Prisma callback, or a passing build substitute for financial correctness.
7. Link each material rule change to its calculation ID and owning regression evidence. Label proposal, approved requirement, current implementation and runtime validation separately.
8. Preserve human approval for product policy, deployment, historical data corrections and financial model changes. Routine implementation conformity needs no new approval loop.

## 11. Prioritized remediation roadmap

All work below awaits approval. Complexity: S = small/local; M = several dependent paths; L = cross-provider/financial migration or substantial validation.

| Priority / work | Dependencies | Risk managed | Complexity |
|---|---|---|---|
| **P0: Repair stale workflow test fixtures and establish current evidence baseline** | Explicit authorization before execution; no need to change financial policy first | Prevent false confidence in obsolete tests; enable owning regression checks | M |
| **P0: Reconcile generic cash write invariants with reporting** | Decide amount/future-date/overdraft policy where genuinely unspecified; add focused owning tests | Successful writes producing invalid reporting or future-funded affordability | M |
| **P0: Fix standalone mock event atomicity and occurrence parity** | Existing event/workflow contracts; use shared fixtures, no new architecture | Partial writes, duplicate occurrence/payment state, misleading mock behavior | M |
| **P0: Bind affordability facts to existing financial write unit** | Agreed cash scope and regression baseline | Concurrent overspend/invalid available cash; transactional read/write mismatch | M-L |
| **P0: Resolve deployment knowledge and canonical schema relationship** | Confirm supported existing database paths and desired authority; do not run baseline upgrade | Missing SQL instructions and unsafe deployment assumptions | M-L |
| **P0: Establish authoritative financial registry and flag unknown behavior** | Review this assessment, approve canonical rule wording | Wrong engine/helper reuse; conflating proposal and fact | M |
| **P1: Complete cash/goal invalidation for financial mutations** | Map existing caches; no product decision needed | Stale balances/progress after successful operations | S-M |
| **P1: Reuse cadence calculator and metadata access** | Confirm generator retained/reachable; preserve provider contract | Duplicated date/classification behavior, mock DB dependency | M |
| **P1: Correct active insurance annualization and amount-evidence inconsistency** | Decide annualization convention; approve missing-amount policy | Misstated annual commitments and period activity | M |
| **P1: Close documented persistence boundary violations** | Minimal accepted exception list; use existing metadata/session contracts | Hidden concrete provider dependency and architecture drift | M |
| **P1: Review/remove proven obsolete alternate financial selectors** | Per-symbol production references and retention approval | Reintroduction of wrong financial calculations; dead tests | S-M |
| **P2: Consolidate docs and update diagrams/README** | Canonical financial/schema decisions | Duplicate truths, broken deployment links, stale rollout prose | M |
| **P2: Strengthen numeric/architecture/documentation gates** | Agreed scope and baseline; approved execution policy | Instruction-only safeguards with no enforcement | M |
| **P2: Repair chart monthly keyboard/touch access and verify responsive/themes** | Approved UX acceptance scope; browser session authorization as needed | Inaccessible/unreadable financial information | M |
| **P2: Restore type safety incrementally in touched financial pages/forms** | Targeted feature work and owning tests | Disabled type checking hides contract changes | M |
| **P3: Optimize measured reporting hot spots only** | Profiling or demonstrated latency/volume | Page enrichment currently makes 3 related reads per holding; complete-ledger reads scale with history | M, only if justified |
| **P3: Expand history/projections or infrastructure only on requirement** | Product approval and adequate data | Fabricated history, unapproved model/platform expansion | L / optional |

Recommended order: evidence baseline and financial write invariants first; provider parity and transaction scope next; financial/schema authority in parallel; active cache/reporting defects; then documentation/customization enforcement. No API splitting, new reporting repository, schema migration or new knowledge platform is justified merely by this audit's existence.

## 12. Decisions requiring product or architectural approval

Only unresolved policy/authority choices are listed. These are decision topics for review, not requests to approve routine fixes.

1. **Actual cash entry and affordability policy.** Establish whether future-dated actual transactions/contributions/withdrawals remain supported, and whether affordability means current-as-of, transaction-date, or all-recorded cash. Define treatment of zero/signed entries and whether transfers may overdraw. Existing behaviors differ; do not silently make them uniform.
2. **Schema/deployment authority and supported upgrade paths.** Decide how Prisma schema, SQL-only triggers and reviewed upgrade artifacts jointly govern existing installations; confirm which missing upgrade paths must be supplied. Actual deployed state requires separate authorized inspection.
3. **Financial precision/rounding contract.** Approve amount scale, rounding boundaries and any migration strategy before replacing Float fields or changing stored values.
4. **Incomplete period amount policy.** Choose explicit unavailable/partial activity versus the currently tested zero-fill behavior; preserve known zero. This changes reporting semantics, not just error text.
5. **Insurance annual cost meaning.** Choose normalized annual premium convention versus exact scheduled cost in a specified year, especially for daily/weekly intervals and finite plans.
6. **Cross-holding reinvestment and goal currency semantics.** Confirm whether these require stronger neutrality/currency/reservation guarantees than current event and goal links provide. Do not infer that existing Savings progress reserves current investment wealth.
7. **Normative status and acceptance scope.** Confirm the visualization standard's status and whether deferred responsive/keyboard/touch/theme acceptance is required for the next release. Current documents mix proposed rules and mandatory instructions.
8. **Legacy data remediation scope, if defects affect existing records.** Decide whether later work should only prevent new inconsistencies or also audit/correct historical records. Any correction, backfill, migration or bulk reclassification needs explicit approval and a safe deployment plan.

There is no need to approve a new architecture, new agent fleet, external knowledge system or document restructuring implementation as part of this assessment. None has begun.
