# Known Gaps

This is the single register of active findings, conflicts and limitations. It owns the **state** of each finding. Rules, formulas and decisions are owned by [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) and [DECISIONS.md](./DECISIONS.md); this document links to them and does not restate them.

## Reading this register

- **Finding states:** `Open`, `Implemented — Validation Pending`, `Resolved`, `Accepted Limitation`, `Superseded` (see [DEC-002](./DECISIONS.md#dec-002-independent-status-dimensions-and-approval-policy)).
- A finding becomes `Resolved` only with an implementation reference and validation evidence for a stated revision and scope. Merged code alone is `Implemented — Validation Pending`.
- IDs are stable. `F` are architectural and financial-integrity findings, `D` duplicate business logic, `K` documentation conflicts, `LIM` evidence limitations. The first three families come from the [historical audit](./reference/audit/KNOWLEDGE_AUDIT_2026-12-31.md), audited at revision `7208db5ee84ef48360a46ac98209140e85055936`. Each entry below is a summary with a source pointer; the audit holds the full evidence narrative.
- Severity is the audit's potential-impact estimate, not a measured incident. Every source observation is **source-verified, not runtime-reproduced**; no test, build or runtime command was executed.
- Evidence uses repository-relative paths and symbols. Line numbers are deliberately omitted.
- Do not close a finding by editing prose. Closing requires the implementation and evidence named in its closure condition.

## Summary

| Family | IDs | State at migration |
|---|---|---|
| Architecture and financial integrity | F01–F14 | All Open |
| Duplicate business logic | D01–D08 | All Open |
| Documentation conflicts | K01–K16 | See [Documentation conflicts](#documentation-conflicts) |
| Evidence limitations | LIM-01–LIM-08 | Accepted Limitation until validated |
| Deferred work | DEF-01–DEF-07 | All Open |

## Architecture and financial-integrity findings

### F01: Transaction write and reporting amount contracts disagree
- **State:** Open. **Severity:** High. **Capabilities:** C16, C18, C19, C21. **Decisions:** DEC-006, DEC-014.
- **Evidence:** `server/src/transactions/dto/create-transaction.dto.ts` (amount has no sign constraint); `server/src/transactions/repositories/transaction.prisma.repository.ts` (`assertValidReferences` does not check amount sign); `server/src/transactions/transaction-calculation.engine.ts` (`append` treats negative movement amounts as invalid). Generic create also accepts future dates.
- **Closure:** the owning write boundary and reporting agree on the amount invariant per DEC-006, with regression evidence at the owning layer.

### F02: Mock event creation differs from Prisma
- **State:** Open. **Severity:** High. **Capabilities:** C33. **Related:** D02.
- **Evidence:** `server/src/investment-events/repositories/event.prisma.repository.ts` (`create` confirms or rejects the scheduled occurrence inside a serializable transaction); `server/src/investment-events/repositories/event.mock.repository.ts` (`create` appends then synchronizes, with no rollback wrapper and no occurrence lookup). The standalone endpoint (`server/src/investment-events/investment-events.controller.ts`) is not inside a parent staged workflow. DTO `server/src/investment-events/dto/create-investment-event.dto.ts` leaves amount optional.
- **Closure:** both providers share one creation contract covering occurrence confirmation, duplicate rejection and failure atomicity.

### F03: Affordability check reads outside the write transaction
- **State:** Open. **Severity:** High. **Capabilities:** C16, C21. **Decisions:** DEC-006.
- **Evidence:** `server/src/transactions/transactions.service.ts` (`validateSourceAccountBalance` calls `FinancialAccountsService.findOne` without the workflow session; the balance is the all-time legacy figure, including future recorded cash). Concurrent safety is **Unverified**; no concurrent run was performed.
- **Closure:** the balance fact read and the invariant check share the write's unit of work, under the policy chosen in DEC-006.

### F04: Documented service boundaries have actual deviations
- **State:** Open. **Severity:** Medium. **Capabilities:** C01, C24. **Decisions:** DEC-015.
- **Evidence:**
  - `server/src/auth/auth.service.ts` injects Prisma and branches on provider.
  - `server/src/investment-asset-taxonomy/investment-asset-taxonomy.service.ts` queries metadata through Prisma directly, including in mock mode.
  - `server/src/investment-contribution-plans/investment-contribution-plans.service.ts` (`assertOwnedInvestment`) queries a passed Prisma transaction handle.
  - `server/src/user-preferences/user-preferences.service.ts` injects the datasource directly with no stable repository.
- **Note:** the preferences shape is a structural difference, not by itself a financial defect. See the classification in [ARCHITECTURE.md](./ARCHITECTURE.md#existing-deviations-and-violations).

### F05: Critical service test fixtures predate workflow injection
- **State:** Open. **Severity:** High (quality). **Capabilities:** C21, C27, C32, C33.
- **Evidence:** `server/src/investments/investments.service.test.ts` and `server/src/transactions/transactions.service.test.ts` construct services with a Prisma-shaped object where production expects `FinancialWorkflowRepository` (`read`, `run`). `server/src/transactions/repositories/transaction.prisma.repository.test.ts` asserts a `$transaction` call shape that production no longer uses. These are source-proven fixture drift; no test result was observed.
- **Closure:** fixtures match the current constructor contract, with validation evidence from an authorized run.

### F06: Cash and goal cache invalidation is incomplete
- **State:** Open. **Severity:** Medium. **Capabilities:** C16, C27. **Related:** D07.
- **Evidence:** `client/src/features/investments/hooks/useContributionPlans.ts`, `useInvestmentBenefits.ts`, `useInvestments.ts` and `client/src/features/transactions/components/TransactionCreateDrawer.tsx` each keep their own invalidation list; several omit `financial-accounts` or goals, while `client/src/features/transactions/useTransactions.ts` includes them. Stale-window duration was not reproduced.

### F07: Frontend component and API boundary is not consistently followed
- **State:** Open. **Severity:** Medium. **Decisions:** DEC-015.
- **Evidence:** `client/src/features/transactions/components/TransactionCreateDrawer.tsx` imports investment API calls and owns query orchestration; `TransactionsAddEditDrawer.tsx` and `client/src/features/accounts/components/FinancialAccountFormDrawer.tsx` import API modules; `client/src/features/auth/Login.tsx` calls the auth API directly.

### F08: Monthly Portfolio Growth lacks keyboard access in the reference chart
- **State:** Open. **Severity:** Medium. **Decisions:** DEC-013.
- **Evidence:** `client/src/features/investments/components/PortfolioGrowthChart.tsx` renders focusable point targets only in the yearly view. Touch behavior is **Unverified**. No browser verification was performed; the audit makes no claim that any existing tooltip complies.

### F09: Period activity zero-fills missing amounts
- **State:** Open. **Severity:** Medium. **Capabilities:** C11, C12. **Decisions:** DEC-009.
- **Evidence:** `server/src/investments/analytics/analytics-engine.service.ts` (`calculate`, `Number(event.amount ?? 0)`); `server/src/investments/analytics/analytics-engine.service.test.ts` asserts that behavior. Engine positions and the wealth bridge preserve unknown.

### F10: Missing upgrade scripts and conflicting schema authority
- **State:** Open. **Severity:** High (deployment knowledge). **Decisions:** DEC-007, DEC-014. **Related:** K02, K03.
- **Evidence:** only `server/prisma/schema.prisma`, `server/prisma/sql/core_schema.sql` and `server/prisma/sql/add_investment_closure_metadata.sql` exist. Documents reference `add_goal_tracking.sql`, `rename_equity_asset_type_label.sql`, `add_user_preferences.sql`, `add_theme_preferences.sql`, `add_user_preferences_timestamps.sql` and `add_date_format_preferences.sql`, none of which is present. Classification references are nullable in the Prisma schema and SQL columns, with trigger validation in `core_schema.sql`.
- **Do not:** apply the baseline SQL over an existing database to compensate. The deployed state is **Unverified**.

### F11: Daily insurance cadence is not annualized
- **State:** Open. **Severity:** Medium. **Capabilities:** C29. **Decisions:** DEC-010.
- **Evidence:** `client/src/features/investments/investments.selectors.ts` (`getAnnualizedPremium` returns one installment for an unhandled unit); `server/src/investment-contribution-plans/recurring-schedule-calculator.service.ts` accepts daily cadence; `client/src/features/investments/components/InsurancePositionWidget.tsx` labels the figure per year.

### F12: Enforcement does not match stated quality policy
- **State:** Open. **Severity:** Medium. **Capabilities:** none.
- **Evidence:** `server/vitest.config.mts` and `client/vite.config.ts` set no numeric coverage thresholds; `server/package.json` unit and API scripts use `--passWithNoTests`; no tracked CI workflow exists. The 95% policy in `.github/skills/test-case-writing/SKILL.md` and `.github/agents/test-writer.agent.md` is therefore not enforced by inspected configuration. External CI or branch protection is **Unverified**.

### F13: Reporting purity and clock context are only partial
- **State:** Open. **Severity:** Medium. **Capabilities:** C11, C12, C34.
- **Evidence:** `server/src/investments/analytics/analytics-engine.service.ts` (`loadFacts` reads `new Date()`); `server/src/investments/analytics/period-generator.ts` (`generatePeriods` defaults its clock). The per-holding engine itself is clock-free. This is a reproducibility concern, not a demonstrated wrong output.

### F14: Disabled type checking and alternate selectors obscure active authorities
- **State:** Open. **Severity:** Low to Medium. **Capabilities:** C35.
- **Evidence:** `// @ts-nocheck` appears in major Dashboard, Investments, Goals and drawer files; `client/src/features/investments/investments.selectors.ts` keeps alternate performance formulas (`getInvestmentDashboardKpis` has a definition and tests but no production reference was located).

## Duplicate business logic

| ID | State | Summary | Evidence (owners and duplicates) | Capabilities | Decisions |
|---|---|---|---|---|---|
| D01 | Open | Cash balance and affordability computed by parallel formulas | `server/src/financial-accounts/financial-accounts.service.ts` (`withCurrentBalance`) and both `sumTransactionFlows` adapters; `server/src/transactions/transaction-calculation.engine.ts`; `assertAccountBalance` in the event repositories | C16–C21 | DEC-006 |
| D02 | Open | Cadence arithmetic duplicated | `recurring-schedule-calculator.service.ts` versus `advanceByCadence` in the plan Prisma and mock repositories | C22 | DEC-016 |
| D03 | Open | Classification metadata validation repeated | `server/src/financial-workflows/financial-workflow.prisma.repository.ts`; `investment-asset-taxonomy.service.ts`; `InvestmentsService.assertInvestmentCrudRules` | C01 | DEC-015 |
| D04 | Open | Alternate client performance formulas | `investments.selectors.ts` (`getInvestmentDashboardKpis`, category/time-series builders) versus engine and service aggregates | C35 | none |
| D05 | Open | Expected-receipt eligibility in two places | `investments.selectors.ts` (`getExpectedMaturitiesAndBenefits`, `getAnnualMaturityOutlook`) versus `InvestmentsService.buildDashboardSummary` | C30, C31 | none |
| D06 | Open | Goal percentage rule duplicated with different zero/unknown outputs | `client/src/features/goals/goals.selectors.ts` (`getProgress`) versus `server/src/dashboard/dashboard-overviews.ts` (`getGoalsOverview`) | C28 | DEC-012 |
| D07 | Open | Query invalidation lists duplicated | see F06 | C16, C27 | none |
| D08 | Implemented — Validation Pending | Knowledge duplicated across README, index, architecture, data guide and standards | Addressed by this documentation migration: rules moved to [FINANCIAL_RULES.md](./FINANCIAL_RULES.md); the index became a router. Static check only; semantic review pending. | all | DEC-001 |

## Documentation conflicts

| ID | State | Conflict | Evidence | Disposition |
|---|---|---|---|---|
| K01 | Implemented — Validation Pending | Valuation, capital, receipts, P/L and settlement rules repeated across documents | audit §7.2 | Rules relocated to [FINANCIAL_RULES.md](./FINANCIAL_RULES.md). Residual API-contract prose in [ARCHITECTURE.md](./ARCHITECTURE.md) points to capability IDs. |
| K02 | Open | Classification references called required in the data guide; nullable in `schema.prisma` and SQL, with a validating trigger. SQL-canonical versus Prisma-canonical wording | `docs/DATA_MODEL_AND_SCHEMA.md`, `docs/reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md`, `server/prisma/schema.prisma`, `server/prisma/sql/core_schema.sql` | Wording clarified to state the observed schema; the authority choice remains DEC-007. |
| K03 | Open | Referenced upgrade scripts do not exist | see F10 | Documents now state the script is absent from this checkout. Supplying scripts needs DEC-007. |
| K04 | Open | Visualization standard "proposed" versus mandatory instructions; responsive deferral | `docs/DATA_VISUALIZATION_STANDARDS.md`, `.github/copilot-instructions.md` | DEC-013. |
| K05 | Open | Lifetime scope and currency-grouping wording differs between diagrams and behavior | `docs/reference/diagrams/system-context.md`; `InvestmentsService.getDashboardAnalytics` rejects mixed currencies | Diagram not changed because the intended policy is undecided; see C09, DEC-012. |
| K06 | Implemented — Validation Pending | No calculation ownership/test/consumer registry | audit §7.2 | [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) created. Coverage statement is there. |
| K07 | Implemented — Validation Pending | No concise product scope and exclusions | audit §7.2 | [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md) created. Approval of listed exclusions is `Approval Unverified`. |
| K08 | Open | Historical validation and phase statements lack command, date or source | audit §7.2 | Such statements were not carried forward as validation claims; all C records start at validation `Not Run`. Historical claims may remain in git history. |
| K09 | Implemented — Validation Pending | "Runtime estimates are never persisted" conflicts with write-time derived-value synchronization | `server/src/investments/repositories/investment-valuation.ts` | Data guide now separates read-time estimates (not persisted) from write-time derived values (persisted). |
| K10 | Implemented — Validation Pending | README used `REACT_APP_API_URL` and port 3000 while the client uses a relative `/api` path through the Vite proxy | `client/src/api/client.ts`; `client/vite.config.ts` | README corrected to the observed client configuration. |
| K11 | Implemented — Validation Pending | Domain overview diagram routed taxonomy to accounting treatment; treatment resolves from override, category metadata, then type metadata, and taxonomy is an optional organizational bucket | `docs/DATA_MODEL_AND_SCHEMA.md`; `server/src/investments/calculation/investment-calculation.engine.ts` | Diagram corrected. |
| K12 | Implemented — Validation Pending | Application wiring diagram described the target flow as universal and kept a stale forthcoming-migration sentence | `docs/reference/diagrams/application-wiring.md` | Diagram annotated to link the deviation table and the stale sentence replaced; see F04. |
| K13 | Open | Financial flow diagram omits the expected-event generator's missing production caller and the mock standalone-create difference | `docs/reference/diagrams/financial-flow.md` | See DEC-016, F02. |
| K14 | Open | ER reference omits goal tracking fields and user preferences | `docs/reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md` versus `server/prisma/schema.prisma` | Not corrected in this phase. |
| K15 | Implemented — Validation Pending | Visualization standard states both lower Dashboard rows are 380px and later that the fourth row is 480px | `docs/DATA_VISUALIZATION_STANDARDS.md` | Reconciled to the observed layout (third row 380px, fourth row the shared 480px default). |
| K16 | Open | Unique prose in superseded long-form index was condensed when relocated; original wording exists only in git history | previous `docs/INDEX.md` in version control | Accepted condensation risk; review the moved text against the previous revision if exact wording matters. |

## Deferred work and deployment boundaries

Carried over from the former documentation index. These are limitations and unimplemented items, not approved backlog. Each has `Open` status, with no remediation in this phase.

| ID | State | Item |
|---|---|---|
| DEF-01 | Open | The closure metadata upgrade `server/prisma/sql/add_investment_closure_metadata.sql` is prepared, not applied. An existing database lacking the columns needs it once before the schema-dependent server runs; fresh baseline SQL already includes them. It does not backfill closure evidence or correct historical records. Deployed state is Unverified (F10). |
| DEF-02 | Open | Received-benefit financial correction or reversal, complete historical reconstruction and a wealth-only onboarding workflow are not implemented. The wealth bridge is evidence-gated recorded-history reporting, not complete-history certification or an audit trail. |
| DEF-03 | Open | Portfolio Growth does not include currently closed holdings historically; internal-transfer elimination and complete-history certification remain pending. Unlinked internal reinvestments and transfers cannot be reliably eliminated (DEC-011). |
| DEF-04 | Open | The expected-benefit eligibility rules for insurance are unaudited. Premium-plan end dates and investment maturity dates already exist separately. |
| DEF-05 | Open | FD/RD interest and maturity estimates are deferred. No renewal or transfer linkage and no automatic goal-progress reduction on withdrawals exist. |
| DEF-06 | Open | Optional historical withdrawal reclassification and bulk stale-value refresh have not been performed (DEC-014). |
| DEF-07 | Open | Account history has no explicit opening-balance effective date or balance-history entity. Future-dated transactions currently participate in account KPI balances; the wealth chart leaves its current cash endpoint unavailable if such records exist (DEC-006). |

## Evidence limitations

| ID | State | Limitation |
|---|---|---|
| LIM-01 | Accepted Limitation | No tests, builds, lint, migrations or runtime commands were executed in the audit or in the documentation migration. All validation is `Not Run`. |
| LIM-02 | Accepted Limitation | Code coverage is unmeasured. No numeric figure may be quoted. |
| LIM-03 | Accepted Limitation | The deployed database schema and stored data were not inspected. |
| LIM-04 | Accepted Limitation | No browser, theme, contrast, responsive, keyboard or touch verification was performed. All visualization acceptance is **Unverified**. |
| LIM-05 | Accepted Limitation | Remote CI, branch protection and organization policies were not consulted. |
| LIM-06 | Accepted Limitation | The audit was not a line-by-line review of the 668 tracked files; audit §8.3 lists areas not fully inspected. |
| LIM-07 | Accepted Limitation | No approval provenance exists in the repository for observed financial behavior (see DEC-005). |
| LIM-08 | Accepted Limitation | Import and dependency-injection cycles were not proven absent. |
