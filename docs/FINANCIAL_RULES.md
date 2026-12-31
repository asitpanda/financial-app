# Financial Rules and Calculation Ownership

This document is the single maintained home for financial rules, financial terms and calculation ownership (capabilities **C01–C35**). Formulas appear here and nowhere else. [ARCHITECTURE.md](./ARCHITECTURE.md), skills, agents and instructions link here instead of restating them.

## How to use this document

1. Find the capability in the [lookup table](#capability-lookup). It gives the owner symbol, the record link and related findings.
2. Read only that record (and any policy it cites). Open the owner's source and its callers before changing anything. Records describe the code at the audited revision; the source is the evidence.
3. If you need a rule the records do not state, do not invent one. Check [DECISIONS.md](./DECISIONS.md) and [KNOWN_GAPS.md](./KNOWN_GAPS.md), then ask.

### Conventions

- Paths are repository-relative. `path#Class.method` names a symbol. Line numbers are not used.
- **Approved rule:** none of the records below has an approval record. Every record has Intent `Approval Unverified` and carries an **Observed behavior** description instead (see [DEC-005](./DECISIONS.md#dec-005-ratification-of-observed-financial-behavior)). A record may only gain Intent `Approved` by citing a decision ID.
- **Status** uses independent dimensions: Intent (`Approved`, `Approval Unverified`, `Proposed`, `Rejected`, `Superseded`), Implementation (`Observed`, `Partial`, `Absent`, `Unverified`) and Validation (`Not Run`, `Passed for Stated Scope`, `Failed`, `Blocked`). Validation is `Not Run` everywhere in this revision because nothing was executed with authorization. A passing entry must name revision, command, environment and scope.
- **Tests** lists test files that exist and bear on the capability. Listing a file is not evidence that it passes or that it covers the rule.
- Records are audit-derived at revision `7208db5ee84ef48360a46ac98209140e85055936` and were checked only for the existence of the cited symbols.

## Financial terms

These definitions are owned here. [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md) links to them.

| Term | Meaning |
|---|---|
| Gross capital (C) | Confirmed opening balance plus contributions (plus premiums for savings insurance), up to the reporting date. Withdrawals do not reduce it. |
| Retained income (I) | Confirmed opening income credits and income credits kept in the product. Not capital and not an external receipt. |
| Receipts (R) | Confirmed principal withdrawals plus benefit receipts. |
| Net principal | Legacy stored net-capital meaning (see C05). |
| Remaining value (V) | The current valuation of a holding (snapshot, adjusted snapshot, or event estimate). |
| Observed value | A dated valuation snapshot. Zero is a valid observation. |
| Estimated value | A value derived from events or adjusted from a snapshot. Not an observed market or surrender value. |
| Profit/loss (P/L) | V + R − C, when evidence is sufficient (see C06). |
| Expected benefit | A future entitlement recorded but not received. Never actual wealth, cash or receipts. |
| Settled / closed holding | A holding with zero remaining value after verified settlement (see C07). |
| Recorded history | Current mutable facts dated up to a reporting cutoff. Not an immutable audit trail. |

## Shared policies

Capability records cite these by ID. Each policy is written once.

### P-01 Accounting treatments
Three treatments exist: `INVESTMENT`, `INSURANCE_SAVINGS`, `PROTECTION_EXPENSE`. Treatment resolves from the per-holding override, then the asset-category metadata default, then the asset-type metadata default; user taxonomy is an optional organizational bucket and never the authoritative source.

| Treatment | Premium is capital | Retained income in estimate | Snapshot adjusted by later activity | In wealth |
|---|---|---|---|---|
| INVESTMENT | No | Yes | Yes | Yes |
| INSURANCE_SAVINGS | Yes | No | No | Yes |
| PROTECTION_EXPENSE | No | No | No | No (excluded) |

Coverage and expected benefits never become wealth. Protection premiums are an expense, not capital.

### P-02 Evidence, as-of and confirmed activity
Actual calculations use only confirmed events and observations dated at or before the reporting cutoff. Scheduled/expected/pending events and future-dated facts are excluded. An explicit `asOf` is passed into per-holding calculation; callers own the cutoff.

### P-03 Unknown, zero and incomplete data
Zero is a valid value, not missing data. A missing or incomplete amount must produce an unavailable (null) result with a reason where the capability's contract carries one, never a silently substituted zero. Performance (P/L and return) is unavailable when capital evidence, amount evidence or settlement evidence is insufficient. A return percentage requires positive gross capital. Exceptions to this policy are recorded in the affected capability (see C11 and C16).

### P-04 Dates, periods and time zones
Investment calculations and recurring schedules use UTC date-only boundaries. Fiscal years run April to March: the internal fiscal start month is zero-based `3` and responses report `4`. Transaction and cash reporting use `Asia/Kolkata` and complete IST days for date-only boundaries. Browser-local date logic exists in some client trend helpers. A date-only snapshot covers its whole UTC day.

### P-05 Currency
No currency conversion exists. Mixed-currency aggregation is rejected or made unavailable. Accounts, goals and holdings do not convert implicitly. Goals have no currency field (see [DEC-012](./DECISIONS.md#dec-012-goal-currency-and-reservation-semantics)).

### P-06 Precision
Cash sums use fixed-precision decimal addition and convert to numbers. Several stored amounts are floating point and most investment arithmetic uses JavaScript numbers. No approved rounding policy exists (see [DEC-008](./DECISIONS.md#dec-008-monetary-precision-and-rounding)).

### P-07 Atomic workflows, replay and provider parity
- Holding create/update and contribution/withdrawal commands run in a provider-selected unit of work: a serializable Prisma transaction, or request-local staged stores in mock mode that publish only on success and reject conflicting edits. Mock stores are process-local and not durable.
- Event correction, benefit realization and valuation writes use adapter-level atomicity (a synchronous rollback helper in mock mode). The two mock mechanisms are not the same.
- Contributions and withdrawals accept an optional UUID `requestId`. Retries reuse the same ID and payload; confirmed events retain it in metadata. This does not protect holding creation or quick benefit creation, and no database unique constraint on it was established. An expected scheduled event for the occurrence is confirmed in place rather than duplicated.
- Investment creation saves the holding, opening activity, an initial valuation snapshot (an explicit one-time current value, including zero; a blank value creates none), expected benefits and an optional reviewed recurring plan together. `recurringPlan` carries a new reviewed plan; updates use `recurringPlanId` plus `recurringPlanUpdate`. The client does not compensate for a failed plan save by deleting the holding. Metadata updates cannot change ledger-owned principal, snapshot-owned valuation or investment currency; expected benefits are seeded only on creation and later changed through the benefit endpoints.
- Cash-linked activity is corrected from its investment event, not from the transaction. Amount, date and note corrections synchronize the transaction, goal effect and derived values atomically with account-balance checks. Deleting a confirmed scheduled payment reverses its cash/goal effect and reopens its original due date when that is earlier than the current next due date (or when no due date remains); other occurrences and plan status are unchanged. A historical due date that no longer matches an edited schedule cannot be reopened through deletion. After a reopened occurrence is paid or skipped, advancement bypasses later occurrences already confirmed or skipped, respecting cadence and end date. Pending, skipped and historical opening-import events are not deleted as scheduled payments, and editing an occurrence does not change the recurring template or its due date. Non-recurring cash-linked activity remains deletable atomically; benefit-linked activity belongs to the benefit workflow.
- Investment deletion is blocked when confirmed financial activity exists, including opening imports and future-dated confirmed activity; the service checks live history and the database adapter rechecks inside a serializable transaction. This does not add financial reversal.
- Matured investments cannot have contribution plans created, confirmed or reactivated; paused-plan maintenance, corrections and benefit receipts remain allowed.
- Mock and Prisma adapters must preserve one behavior contract. Known differences are recorded in [KNOWN_GAPS.md](./KNOWN_GAPS.md) (F02).

### P-08 History limits
Historical reports use current recorded facts dated through the cutoff. They are not an immutable reconstruction of what was known before later corrections. Unmatched internal transfers, late opening imports into tracked holdings and mutable corrections prevent complete-history certification. History quality is reported as `partial` or `unknown`, never complete.

### P-09 Closure and settlement
Maturity, actual receipt and closure are separate facts. A benefit-driven closure stores `closedAt` (the latest actual settlement component date) and `closingBenefitId` together with zero remaining value and paused active plans, atomically. Future closure or closure before confirmed activity is rejected. Legacy closures are not backfilled from valuation dates; their P/L and return are unavailable without closure evidence or capital events. Closed holdings contribute cash history, never current wealth.

## Capability lookup

The table lists identity and ownership only. Status is kept in each record.

| ID | Aliases | Owner symbol | Findings |
|---|---|---|---|
| [C01](#c01-treatment-resolution) | accounting treatment, product type behavior | `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine` (policy); resolution distributed | F04, D03 |
| [C02](#c02-flow-classification) | capital, receipts, retained income | `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.classifyFlows` | none |
| [C03](#c03-snapshot-valuation) | observed value, snapshot adjustment | `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolveValuation` | none |
| [C04](#c04-event-estimate-valuation) | funding estimate, fallback value | `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolveValuation` | none |
| [C05](#c05-net-principal) | stored net invested, legacy totalInvested | `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolvePosition` | none |
| [C06](#c06-holding-profit-and-return) | gain/loss, return percentage | `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolvePosition` | D04 |
| [C07](#c07-settlement-and-closure) | closed holding, settled zero | `server/src/investments/calculation/investment-calculation.engine.ts`; `server/src/investments/investments.service.ts#InvestmentsService.hasRecordedClosure` | none |
| [C08](#c08-investment-history-series) | performance history, dated points | `server/src/investments/investments.service.ts#InvestmentsService.getPerformance` | none |
| [C09](#c09-lifetime-portfolio-performance) | lifetime KPIs, recorded cohort | `server/src/investments/investments.service.ts#InvestmentsService.buildLifetimePerformance` | K05 |
| [C10](#c10-group-performance) | asset type/category/retirement rows | `server/src/investments/investments.service.ts#InvestmentsService.buildCategoryPerformanceRows` | none |
| [C11](#c11-period-activity) | capital deployment, new contributions | `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculate` | F09, F13 |
| [C12](#c12-period-portfolio-performance) | portfolio growth points | `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculate` | F13 |
| [C13](#c13-wealth-growth-bridge) | since onboarding, wealth waterfall | `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculateWealthGrowth` | none |
| [C14](#c14-bridge-attribution) | growth percentage, attribution | `server/src/investments/analytics/analytics.types.ts#reconcileWealthGrowth` | none |
| [C15](#c15-recorded-overall-wealth) | wealth progression, recorded history | `server/src/financial-accounts/financial-accounts.service.ts#FinancialAccountsService.getRecordedBalanceHistory`; `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculateRecordedWealthHistory` | none |
| [C16](#c16-current-account-balance) | current balance, available balance | `server/src/financial-accounts/financial-accounts.service.ts#FinancialAccountsService.withCurrentBalance` | F01, F03, D01 |
| [C17](#c17-cash-movement-classification) | debit/credit legs, transfers, non-cash | `server/src/transactions/financial-movement.ts#getAccountCashMovement` | none |
| [C18](#c18-ledger-running-balance) | balance after, as-of balances | `server/src/transactions/transaction-calculation.engine.ts#TransactionCalculationEngine` | D01 |
| [C19](#c19-cash-reporting) | transaction reporting, money in/out | `server/src/transactions/transaction-calculation.engine.ts#TransactionCalculationEngine.report` | none |
| [C20](#c20-dashboard-movement-summary) | monthly cash movement | `server/src/transactions/financial-movement.ts#calculateFinancialMovement` | none |
| [C21](#c21-balance-validation) | insufficient balance, correction check | `server/src/transactions/transactions.service.ts#TransactionsService` (`validateSourceAccountBalance`) | F01, F03, D01 |
| [C22](#c22-recurring-due-dates) | cadence, next due | `server/src/investment-contribution-plans/recurring-schedule-calculator.service.ts#RecurringScheduleCalculator` | D02 |
| [C23](#c23-schedule-progress-and-arrears) | cash needed, arrears, pending payments | `server/src/investments/investments.service.ts#InvestmentsService.buildContributionScheduleProgress` | none |
| [C24](#c24-historical-plan-onboarding) | recurring review, opening import | `server/src/investment-contribution-plans/investment-contribution-plans.service.ts#InvestmentContributionPlansService.confirmRecurringPlan` | D02 |
| [C25](#c25-cash-after-commitments) | projected cash, cash outlook | `server/src/dashboard/dashboard.service.ts#DashboardService.getDashboard` | none |
| [C26](#c26-retirement-bucket) | retirement wealth, planned funding | `server/src/investments/investments.service.ts#InvestmentsService.calculateDashboardPosition` | none |
| [C27](#c27-goal-funding-delta) | goal progress delta | `server/src/goals/goal-progress.ts#resolveGoalTransactionDelta` | D06 |
| [C28](#c28-goal-progress-and-health) | goal percent, health | `client/src/features/goals/goals.selectors.ts#getProgress` | D06 |
| [C29](#c29-insurance-position) | insurance coverage, annual premium | `client/src/features/investments/investments.selectors.ts#getInsurancePositionData` | F11 |
| [C30](#c30-expected-receipt-outlook) | maturity outlook, upcoming benefits | `client/src/features/investments/investments.selectors.ts#getUpcomingMaturitiesAndBenefits` | D05 |
| [C31](#c31-dashboard-expected-maturity) | upcoming maturity KPI | `server/src/investments/investments.service.ts#InvestmentsService.buildDashboardSummary` | D05 |
| [C32](#c32-benefit-realization) | receive benefit, quick realize | `server/src/investment-benefits/investment-benefits.service.ts#InvestmentBenefitsService` | none |
| [C33](#c33-derived-value-synchronization) | persisted current value, sync | `server/src/investments/repositories/investment-valuation.ts#syncInvestmentDerivedValues` | F02 |
| [C34](#c34-dates-currency-and-precision) | period generator, decimal sums | `server/src/investments/analytics/period-generator.ts#generatePeriods` | F13 |
| [C35](#c35-alternate-client-performance) | legacy KPI selectors | `client/src/features/investments/investments.selectors.ts#getInvestmentDashboardKpis` | F14, D04 |

## Capability records

Every record carries the status line: **Intent** `Approval Unverified`, **Implementation** as stated, **Validation** `Not Run`. Differences are called out.

### Family A: per-holding investment calculation (C01–C08)

Family scope: one holding, one explicit `asOf`, UTC. Runtime outputs unless stated. Confirmed events only. Currency is the holding's own currency. Owner class `InvestmentCalculationEngine` is input-driven: no persistence, no clock, no aggregation.

#### C01 Treatment resolution
- **Observed behavior:** [P-01](#p-01-accounting-treatments). Policy table is in the engine. The resolution (override, category, type) occurs where facts are mapped; no single owner was established.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine` (policy); fact mapping in `server/src/investments/repositories/investment-valuation.ts#syncInvestmentDerivedValues`, `server/src/investments/repositories/investment-mock-valuation.ts#syncMockInvestmentDerivedValues`, `server/src/investments/investments.service.ts#InvestmentsService.resolveCalculatedPosition`.
- **Contract:** holding facts (with treatment) → policy flags.
- **Persistence:** override and metadata are persisted; resolved treatment is runtime.
- **Consumers:** all valuation, position and synchronization paths.
- **Tests:** `server/src/investments/investments.service.test.ts`, `server/src/investments/repositories/investment-valuation.test.ts`, `server/src/investments/repositories/investment-mock-valuation.test.ts`.
- **Duplicates:** classification metadata lookups are repeated (D03).
- **Links:** F04, D03.
- **Implementation:** Observed (resolution Partial: distributed).

#### C02 Flow classification
- **Observed behavior:** from confirmed events dated ≤ `asOf`: capital = opening balance + contributions (+ premiums for savings insurance); retained income = opening income credit + income credit; receipts = principal withdrawals + benefit receipts. Protection capital is zero. New insurance payments are recorded as `PREMIUM` events; premium reports also recognize legacy insurance `CONTRIBUTION` and `OPENING_BALANCE` history without rewriting it. Withdrawals may exceed original contributions. When no capital event exists, a legacy fallback uses stored net principal plus withdrawals (ordinary investments only, unless capital history is flagged complete). Missing relevant amounts are counted and block dependent results.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.classifyFlows`.
- **Contract:** events, treatment, `asOf`, optional legacy net principal and completeness flag → capital, retained income, receipts, withdrawals, contributions, incomplete-amount count, capital-history flag.
- **Incomplete data:** incomplete amounts are counted; downstream valuation and P/L become unavailable ([P-03](#p-03-unknown-zero-and-incomplete-data)).
- **Consumers:** `resolvePosition`, `resolveValuation`, synchronization, analytics.
- **Tests:** no standalone engine test file; exercised through `server/src/investments/investments.service.test.ts`, `server/src/investments/analytics/analytics-engine.service.test.ts`, `server/src/investments/repositories/investment-mock-valuation.test.ts`.
- **Duplicates:** period activity re-classifies events for reporting buckets (C11).
- **Links:** none.
- **Implementation:** Observed.

#### C03 Snapshot valuation
- **Observed behavior:** the latest eligible snapshot (date, then ID; nonnegative, finite, ≤ `asOf`) is the observed value; zero is valid and negative or future-dated values are rejected on write. Policy snapshots are optional: without one, the funding-based estimate applies and no manual legacy policy value is used. For ordinary investments, confirmed contributions, retained income and receipts dated after the snapshot's whole UTC day adjust it (value + contributions − receipts + retained income, floored at zero) and the result is `estimated`; the original snapshot and observation date are preserved. Opening imports are not applied after an observation. Savings-insurance snapshots are not adjusted: premiums do not establish policy cash value. Protection has no value.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolveValuation`.
- **Contract:** holding facts (events, snapshots), `asOf` → valuation (value or null, source, quality, snapshot date, reasons).
- **Incomplete data:** incomplete later amounts → unavailable valuation with reason.
- **Consumers:** C06, C08, C10, C12, C13, C33.
- **Tests:** `server/src/investments/analytics/analytics-engine.service.test.ts`, `server/src/investments/repositories/investment-valuation.test.ts`, `server/src/investments/repositories/investment-mock-valuation.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C04 Event estimate valuation
- **Observed behavior:** with no eligible snapshot, ordinary estimate = max(0, C + I − R); savings-insurance estimate = max(0, C − R); protection is excluded. Estimates are not observed market or surrender values. No evidence at all (no capital, no events, no legacy principal, history not flagged complete) yields unavailable with `NO_VALUATION_EVIDENCE`.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolveValuation`.
- **Contract, consumers, tests:** as C03.
- **Links:** none. **Implementation:** Observed.

#### C05 Net principal
- **Observed behavior:** ordinary net principal = C − principal withdrawals; savings insurance = C; protection = 0. This preserves the legacy `totalInvested` meaning (net contributions, possibly negative after profit withdrawals). Benefit receipts are not subtracted from this field. Event-derived fallback values are floored at zero.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolvePosition` (`netInvested`).
- **Persistence:** persisted by C33 on writes.
- **Consumers:** synchronization; legacy `totalInvested` field consumers.
- **Tests:** as C03. **Links:** none. **Implementation:** Observed.

#### C06 Holding profit and return
- **Observed behavior:** P/L = V + R − C. Return % = P/L ÷ C × 100 only when C > 0. P/L is null when valuation is unavailable, the holding is protection, no capital history exists, an amount is incomplete, or the holding is closed without verified settlement. Retained income is not an external receipt. Holding lists, dashboard totals and group rows use the same gross-capital basis; responses expose `totalContributed` and `totalReceived` while `totalInvested` keeps its legacy meaning.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts#InvestmentCalculationEngine.resolvePosition`.
- **Contract:** holding facts + `asOf` → position (flows, valuation, net invested, P/L, return).
- **Consumers:** `InvestmentsService` page/detail/dashboard mapping, analytics, dashboard.
- **Tests:** as C03, plus `server/src/investments/investments.service.test.ts` (fixture drift, F05).
- **Duplicates:** alternate client formulas (C35, D04).
- **Links:** D04, F05. **Implementation:** Observed.

#### C07 Settlement and closure
- **Observed behavior:** [P-09](#p-09-closure-and-settlement). The engine returns zero remaining value for a holding settled as of the date and treats legacy closures without `closedAt` as settled for value, while withholding P/L unless settlement is verified. `hasRecordedClosure` requires closure ≤ `asOf`, a closing benefit and a linked confirmed receipt or withdrawal ≤ closure. New closures are written by the benefit adapters.
- **Owner:** `server/src/investments/calculation/investment-calculation.engine.ts` (value); `server/src/investments/investments.service.ts#InvestmentsService.hasRecordedClosure` (evidence); `server/src/investment-benefits/repositories/benefit.prisma.repository.ts#closeInvestment` and `server/src/investment-benefits/repositories/benefit.mock.repository.ts` (writes).
- **Tests:** `server/src/investment-benefits/investment-benefits.service.test.ts`, `server/src/investment-benefits/repositories/benefit.prisma.repository.test.ts`, `server/src/investment-benefits/repositories/benefit.mock.repository.test.ts`, `server/src/investments/investments.service.test.ts`.
- **Links:** none. **Implementation:** Observed (split evidence and workflow ownership).

#### C08 Investment history series
- **Observed behavior:** the detail history resolves each unique confirmed-event or valid-snapshot date independently and returns gross capital, value and nullable P/L. Future and unconfirmed facts are excluded. A missing valuation raises an explicit request error. Protection history is empty. `valuationMode=portfolio` is accepted for compatibility and no longer selects a different formula.
- **Owner:** `server/src/investments/investments.service.ts#InvestmentsService.getPerformance`; engine `resolveSeries` is exposed but the history uses the shared position mapper.
- **Consumers:** investment detail history. **Tests:** `server/src/investments/investments.service.test.ts`, `server/src/investments/investments.api.test.ts`.
- **Links:** none. **Implementation:** Observed.

### Family B: aggregation, period analytics and wealth history (C09–C15)

Family scope: user-scoped, single currency (mixed currencies are rejected or made unavailable, [P-05](#p-05-currency)), recorded history only ([P-08](#p-08-history-limits)), UTC with April fiscal years. Allocation and period widgets use open holdings; lifetime and wealth bridge include recorded closed history.

#### C09 Lifetime portfolio performance
- **Observed behavior:** over all recorded non-protection holdings (open and closed): sum remaining values, receipts and gross capital; aggregate P/L = V + R − C only if every included holding has performance; return only for positive C. Mixed currencies are rejected, including closed non-protection holdings; no conversion. No non-protection holdings → null object. History is partial; `unresolvedInvestmentIds` identifies evidence gaps; missing policy snapshots alone do not make performance unavailable.
- **Owner:** `server/src/investments/investments.service.ts#InvestmentsService.buildLifetimePerformance` (via `getDashboardAnalytics`).
- **Consumers:** Investments KPI cards; main Dashboard `financialPosition`.
- **Tests:** `server/src/investments/investments.service.test.ts`, `server/src/dashboard/dashboard.service.test.ts`.
- **Links:** K05. **Implementation:** Observed.

#### C10 Group performance
- **Observed behavior:** group open holdings by asset type, category and retirement bucket; sum engine-mapped capital, current value and nullable holding P/L. Group P/L and return are null if any included P/L is unavailable; return needs positive capital. Dated sparklines use the shared engine resolver and leave gaps where a value is missing; current valuation failures remain explicit errors.
- **Owner:** `server/src/investments/investments.service.ts#InvestmentsService.buildCategoryPerformanceRows`, `#buildCategorySubPerformanceRows`, `#calculateDashboardPosition`.
- **Consumers:** Asset Type Performance widget; Retirement bucket (C26).
- **Tests:** `server/src/investments/investments.service.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C11 Period activity
- **Observed behavior:** per fiscal/month period, confirmed non-protection events yield opening capital, opening income credit, new contributions, new premiums, withdrawals, benefit receipts and income credits. Opening imports and opening income are excluded from new contributions, premiums, income and net cash deployed. Net cash deployed = contributions + premiums − withdrawals − benefit receipts. `cumulativeInvested` uses gross capital. `cumulativeReceived` includes withdrawals and benefit receipts; `cumulativeWithdrawn` is withdrawals only. Cash-flow quality is `partial` when confirmed dated activity exists, else `unknown`.
- **Owner:** `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculate`.
- **Incomplete data:** a confirmed event with a missing amount is counted as zero in these sums. This departs from [P-03](#p-03-unknown-zero-and-incomplete-data) and is asserted by a test (F09, DEC-009).
- **Consumers:** Portfolio Growth, Capital Deployment (including monthly `capitalAdditions`).
- **Tests:** `server/src/investments/analytics/analytics-engine.service.test.ts`.
- **Duplicates:** re-classifies flows already classified by C02.
- **Links:** F09, F13, DEC-009. **Implementation:** Observed (Partial against P-03).

#### C12 Period portfolio performance
- **Observed behavior:** period portfolio value comes from the shared engine position resolver at the period end; cumulative gross capital and receipts accompany it; P/L = V + R − C. Incomplete positions make the aggregate unavailable. Period facts exclude future-dated events and snapshots, using the clock at load time. A holding starting in the future with no earlier confirmed activity does not affect earlier wealth.
- **Owner:** `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculate` (`resolvePortfolioValue`).
- **Consumers:** Portfolio Growth. **Tests:** `server/src/investments/analytics/analytics-engine.service.test.ts`.
- **Links:** F13. **Implementation:** Observed.

#### C13 Wealth growth bridge
- **Observed behavior:** the Since Onboarding bridge baseline is the closing wealth of the earliest eligible holding's recorded creation day (UTC, capped at now), not its investment start date. Later historical holdings enter at their onboarding-day closing wealth; same-day activity already in that value is not added again. Opening imports and historical premiums are not new funding. A later opening import into an already tracked holding leaves the bridge unavailable. Missing dated capital, snapshot or closure evidence gives nullable endpoints; current stored principal is never used to invent historical wealth. Savings premiums and actual withdrawals/benefits are cash activity; retained income, coverage, expected benefits and future activity are not. Net funding = contributions − receipts.
- **Owner:** `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculateWealthGrowth` (`buildWealthGrowthPeriod`); `server/src/investments/analytics/analytics.types.ts#reconcileWealthGrowth`.
- **Scope:** non-protection, single currency, includes verified settled holdings. History partial. Unlinked internal reinvestments cannot be eliminated ([DEC-011](./DECISIONS.md#dec-011-cross-holding-reinvestment-neutrality)).
- **Consumers:** Wealth Growth Breakdown. **Tests:** `server/src/investments/analytics/analytics-engine.service.test.ts`.
- **Links:** DEC-011. **Implementation:** Observed.

#### C14 Bridge attribution
- **Observed behavior:** growth = closing − opening − newly onboarded wealth; period P/L = growth − net funding; growth % divides by positive opening wealth; funding/P/L attribution percentages exist only when both are nonnegative and their sum is positive; otherwise signed amounts only. Estimated endpoints make performance estimated. Growth is not investment return.
- **Owner:** `server/src/investments/analytics/analytics.types.ts#reconcileWealthGrowth`.
- **Tests:** `server/src/investments/analytics/analytics-engine.service.test.ts`. **Links:** none. **Implementation:** Observed.

#### C15 Recorded overall wealth
- **Observed behavior:** overall recorded wealth = active-account cash at the date + dated investment wealth. The cash cohort starts at the closing day of the latest active-account onboarding (capped at now); points include monthly dates plus holding onboarding and settlement dates. Transfers between included accounts cancel. Missing values are gaps; mixed currencies are unavailable; future-dated cash makes the current endpoint unavailable. There is no opening-balance effective date or balance-history entity. The window does not certify earlier balances or deleted/inactive accounts.
- **Owner:** `server/src/financial-accounts/financial-accounts.service.ts#FinancialAccountsService.getRecordedBalanceHistory`; `server/src/investments/analytics/analytics-engine.service.ts#AnalyticsEngineService.calculateRecordedWealthHistory`; orchestration in `server/src/dashboard/dashboard.service.ts#DashboardService.getDashboard`.
- **Tests:** `server/src/financial-accounts/financial-accounts.service.test.ts`, `server/src/dashboard/dashboard.service.test.ts`, `server/src/investments/analytics/analytics-engine.service.test.ts`.
- **Links:** none. **Implementation:** Observed.

### Family C: cash, accounts and the ledger (C16–C21)

Family scope: transaction cash in IST; account currency; full user ledger. Two balance paths coexist: the legacy current balance (C16) and the as-of engine (C18). See [DEC-006](./DECISIONS.md#dec-006-actual-cash-entry-future-dates-and-affordability).

#### C16 Current account balance
- **Observed behavior:** opening balance + all matching incoming − all matching outgoing, with no date cutoff and no exclusion of linked non-cash event types. Used by account reads without `asOf` and by write validation. Missing amounts default to zero in the mock adapter. Future recorded transactions are included. Dashboard and reporting use C18 instead.
- **Owner:** `server/src/financial-accounts/financial-accounts.service.ts#FinancialAccountsService.withCurrentBalance`, `#getCurrentBalance`; `server/src/financial-accounts/repositories/financial-account.prisma.repository.ts` and `server/src/financial-accounts/repositories/financial-account.mock.repository.ts` (`sumTransactionFlows`).
- **Persistence:** not stored; computed per read.
- **Tests:** `server/src/financial-accounts/financial-accounts.service.test.ts`, `server/src/financial-accounts/repositories/financial-account.prisma.repository.test.ts`, `server/src/financial-accounts/repositories/financial-account.mock.repository.test.ts`.
- **Duplicates:** parallel to C18 (D01).
- **Links:** F01, F03, D01, DEC-006. **Implementation:** Observed (Partial against P-02).

#### C17 Cash movement classification
- **Observed behavior:** source side is a debit for EXPENSE, TRANSFER, INVESTMENT; destination side is a credit for INCOME, TRANSFER, INVESTMENT. Opening balance, opening income credit and income credit events are non-cash. New investment withdrawals credit the holding's linked account as `INVESTMENT`, not ordinary income; existing withdrawal transactions are not reclassified. Classification: internal transfer, investment funding/receipt, insurance premium/benefit, ordinary income, expense, non-cash, unverified.
- **Owner:** `server/src/transactions/financial-movement.ts#getAccountCashMovement`, `#isNonCashInvestmentActivity`, `#classifyFinancialMovement`, `#sumCashAmounts`.
- **Tests:** `server/src/transactions/financial-movement.test.ts`, `server/src/transactions/transaction-calculation.engine.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C18 Ledger running balance
- **Observed behavior:** full-ledger running balances ordered by date then ID, independent of search, category, type, sort or pagination. Account balance starts from the opening balance. `balancesAt` supports before-start and inclusive-close balances; no balance is given before onboarding; undated cash activity or negative movement amounts make affected history unavailable; cross-currency is unavailable. In the All Accounts view a transfer shows both legs, with zero external row debit/credit and a null scalar balance.
- **Owner:** `server/src/transactions/transaction-calculation.engine.ts#TransactionCalculationEngine` (`balancesAt`, `resolveRow`). Input-only: immutable copied facts, no clock or I/O.
- **Persistence:** none; corrections change later balances on next read.
- **Tests:** `server/src/transactions/transaction-calculation.engine.test.ts`.
- **Duplicates:** parallel to C16 (D01).
- **Links:** D01. **Implementation:** Observed.

#### C19 Cash reporting
- **Observed behavior:** opening balance before the inclusive start, money in/out, net movement, closing balance, bucketed flow points (daily ≤ 62 days; monthly ≤ 3×366 days; otherwise fiscal year) and breakdown percentages (null for zero or unavailable totals). A selected account includes its transfer legs; consolidated reporting excludes them. A requested opening before account onboarding stays null. Periods resolve in IST; shortcuts cannot accompany explicit boundaries; future-only or inverted ranges are rejected.
- **Owner:** `server/src/transactions/transaction-calculation.engine.ts#TransactionCalculationEngine.report`; `server/src/transactions/transaction-reporting-period.ts#resolveTransactionPeriod`, `#getTransactionReportingPeriods`.
- **Tests:** `server/src/transactions/transaction-calculation.engine.test.ts`, `server/src/transactions/transaction-reporting-period.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C20 Dashboard movement summary
- **Observed behavior:** this month, last month and all-time income, expense, investment funding, investment receipts, internal transfers and net external movement, in IST month boundaries capped at the reporting instant. Net = income + investment receipts − expenses − investment funding. Internal transfers cancel; future activity, opening balances and retained income are not cash flows. Missing dates, amounts, links or incompatible currencies make totals null; an invalid date invalidates every period.
- **Owner:** `server/src/transactions/financial-movement.ts#calculateFinancialMovement` (called from `server/src/transactions/transactions.service.ts`).
- **Tests:** `server/src/transactions/financial-movement.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C21 Balance validation
- **Observed behavior:** an EXPENSE or INVESTMENT request greater than the source account's legacy current balance is rejected; TRANSFER is not checked; a nonpositive requested amount skips the check; an edit adds back the prior eligible debit. Event correction recomputes the linked account balance and rejects results below −0.005. The two checks use different tolerances.
- **Owner:** `server/src/transactions/transactions.service.ts#TransactionsService` (`validateSourceAccountBalance`); `server/src/investment-events/repositories/event.prisma.repository.ts` and `server/src/investment-events/repositories/event.mock.repository.ts` (`assertAccountBalance`).
- **Scope:** the generic check reads the balance through `FinancialAccountsService.findOne`, outside the workflow session.
- **Tests:** `server/src/transactions/transactions.service.test.ts` (fixture drift, F05), `server/src/investment-events/repositories/event.prisma.repository.test.ts`, `server/src/investment-events/repositories/event.mock.repository.test.ts`.
- **Duplicates:** balance formulas in C16 and C18 (D01).
- **Links:** F01, F03, F05, D01, DEC-006. **Implementation:** Observed (concurrency Unverified).

### Family D: schedules and recurring plans (C22–C24)

Family scope: UTC date-only. Schedules are expectations, not cash; no automatic deduction exists. Expected events are not realized until confirmed.

#### C22 Recurring due dates
- **Observed behavior:** positive integer interval; day, week, month, quarter, year cadences; month-based advancement clamps the original anchor day to month end and restores it in later months; end date respected; confirmed or skipped due dates are bypassed. Generating expected events updates only generation metadata and does not advance the next payment due date.
- **Owner:** `server/src/investment-contribution-plans/recurring-schedule-calculator.service.ts#RecurringScheduleCalculator` (`calculateDueDates`, `firstDueDateOnOrAfter`, `firstUnsettledDueDate`, `advance`).
- **Duplicates:** `advanceByCadence` in `server/src/investment-contribution-plans/repositories/contribution-plan.prisma.repository.ts` and `server/src/investment-contribution-plans/repositories/contribution-plan.mock.repository.ts` (D02).
- **Tests:** `server/src/investment-contribution-plans/recurring-schedule-calculator.service.test.ts`, `server/src/investment-contribution-plans/repositories/contribution-plan.prisma.repository.test.ts`, `server/src/investment-contribution-plans/repositories/contribution-plan.mock.repository.test.ts`.
- **Links:** D02, DEC-016. **Implementation:** Observed. No production caller of the expected-event generator (`InvestmentContributionPlansService#generateDueRecurringInvestmentEvents`) was located; its automatic operation is Unverified.

#### C23 Schedule progress and arrears
- **Observed behavior:** reporting month in IST; due dates from the stored `nextDueDate` cursor (or reporting start), retaining shifted dates and, for month or longer cadences, replacing that month's anchor installment. Confirmed occurrence-linked payments and explicit skips/cancellations reconcile dues. Remaining = max(scheduled − paid, 0); paid is capped; overpayment is separate. Cash needed = current balance + arrears. Missing confirmed amounts make the schedule incomplete. Next-month scheduled funding excludes current arrears and deducts recorded advance payments. Responses include `pendingPayments`, `nextMonthPayments` and `currentPayments`. Historical obligations before the cursor are not reconstructed using today's amount, and legacy contributions without occurrence links do not imply missing amounts. Paused plans have no dues; opening imports and skipped/cancelled dates are excluded.
- **Owner:** `server/src/investments/investments.service.ts#InvestmentsService.buildContributionScheduleProgress`; `server/src/investment-contribution-plans/investment-contribution-plans.service.ts#InvestmentContributionPlansService.findScheduledOccurrencesByInvestmentIds`.
- **Tests:** `server/src/investments/investments.service.test.ts`, `server/src/investment-contribution-plans/investment-contribution-plans.service.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C24 Historical plan onboarding
- **Observed behavior:** preview and confirm support only `OPENING_BALANCE` and `TRACK_FROM_TODAY`. Reviewed history or explicit opening principal and income become opening events dated today; they are not bank movements and need no matching bank balance; no wealth-only onboarding workflow exists. Confirmation applies only to owned, non-closed, non-matured holdings. Broad adapter errors are mapped by message, otherwise to an internal error.
- **Owner:** `server/src/investment-contribution-plans/investment-contribution-plans.service.ts#InvestmentContributionPlansService.previewRecurringPlan`, `#confirmRecurringPlan`; adapters `createPlanWithHistoricalEvents`.
- **Tests:** `server/src/investment-contribution-plans/investment-contribution-plans.service.test.ts`, `server/src/investment-contribution-plans/repositories/contribution-plan.prisma.repository.test.ts`.
- **Links:** F04, D02. **Implementation:** Observed.

### Family E: main Dashboard orchestration (C25–C26)

Family scope: `GET /api/dashboard`, one common reporting `asOf`, active-account cohort, single currency.

#### C25 Cash after commitments
- **Observed behavior:** projected cash = current active-account cash − the complete current-month cash needed (arrears counted once), only when cash, schedule and currency evidence are complete; otherwise unavailable. It assumes all outstanding scheduled payments are funded from current cash, not future income. Negative results are shortfalls, not clamped. Expected maturities and next-month needs are separate fields and never enter the projection. The optional primary investment account is not proof of an occurrence's funding source.
- **Owner:** `server/src/dashboard/dashboard.service.ts#DashboardService.getDashboard`.
- **Tests:** `server/src/dashboard/dashboard.service.test.ts`.
- **Links:** none. **Implementation:** Observed.

#### C26 Retirement bucket
- **Observed behavior:** the open holdings of the RETIREMENT asset-type bucket (not lifetime retirement performance and not a projection). Corpus, invested capital and P/L reuse C10. Monthly planned funding sums full next-calendar-month scheduled contributions for the bucket's holdings (bank and external), without subtracting paid amounts; missing identifiers or amounts give null, no scheduled rows gives zero. Share of wealth = corpus ÷ overall financial wealth × 100, requiring a known nonnegative corpus, positive finite denominator and compatible currencies; zero corpus gives zero. Planned funding and expected receipts never increase corpus or the denominator.
- **Owner:** `server/src/investments/investments.service.ts#InvestmentsService.calculateDashboardPosition`; `server/src/dashboard/dashboard.service.ts#DashboardService.getDashboard`.
- **Tests:** `server/src/dashboard/dashboard.service.test.ts`, `server/src/investments/investments.service.test.ts`.
- **Links:** none. **Implementation:** Observed. No approved retirement projection exists.

### Family F: goals (C27–C28)

Family scope: user goals with persisted `currentAmount`. Goals have no currency field ([DEC-012](./DECISIONS.md#dec-012-goal-currency-and-reservation-semantics)).

#### C27 Goal funding delta
- **Observed behavior:** SAVINGS mode: an expense subtracts, every other transaction type adds. PURCHASE mode: an expense adds, an income refund subtracts, transfers and investment transactions are zero. Persisted progress = opening amount + sum of linked transaction deltas. A direct change to `currentAmount` is rejected. Only SAVINGS goals accept contribution linkage; benefit payouts cannot carry a goal; payouts do not reduce reserved goal progress. The rebuild is not as-of limited.
- **Owner:** `server/src/goals/goal-progress.ts#resolveGoalTransactionDelta`; rebuild in `server/src/goals/repositories/goal.prisma.repository.ts#GoalPrismaRepository.update`; reused by transaction adapters and event corrections.
- **Tests:** `server/src/goals/goal-progress.test.ts`, `server/src/goals/repositories/goal.prisma.repository.test.ts`, `server/src/goals/repositories/goal.mock.repository.test.ts`.
- **Links:** D06, DEC-012. **Implementation:** Observed.

#### C28 Goal progress and health
- **Observed behavior:** client progress is the rounded percentage clamped to 0–100 (zero target → 0); health compares progress with elapsed time against the deadline with a 40% fallback; completed, overdue and due-within-7-days states. Dashboard progress is bounded and an invalid or nonpositive target gives null (no fabricated zero). Totals of saved and target amounts are not clamped.
- **Owner:** `client/src/features/goals/goals.selectors.ts#getProgress`, `#getGoalHealth`, `#getGoalInsights`; `server/src/dashboard/dashboard-overviews.ts#getGoalsOverview`.
- **Tests:** `client/src/features/goals/goals.selectors.test.ts`, `server/src/dashboard/dashboard-overviews.test.ts`.
- **Duplicates:** progress rule in client and server (D06).
- **Links:** D06, DEC-012. **Implementation:** Observed.

### Family G: insurance, receipts and benefits (C29–C32)

Family scope: expected benefits are outlook only, never actual wealth or receipts.

#### C29 Insurance position
- **Observed behavior:** aggregates active policy coverage, paid premiums (server `premiumsPaid`), expected benefits and urgency. Annualized premium: year = amount ÷ interval, month × 12, quarter × 4, week × 52; any other unit (including day) returns one installment unchanged and is labeled per year. Paused plans give zero. Coverage is not wealth.
- **Owner:** `client/src/features/investments/investments.selectors.ts#getInsurancePositionData` (private `getAnnualizedPremium`).
- **Tests:** `client/src/features/investments/investments.selectors.test.ts`, `client/src/features/investments/components/InsurancePositionWidget.test.tsx`. Daily-cadence coverage is Unverified.
- **Links:** F11, DEC-010. **Implementation:** Partial (daily cadence).

#### C30 Expected receipt outlook
- **Observed behavior:** explicit `EXPECTED` benefits; same-date maturity reminders are suppressed when a maturity benefit exists; date-only maturities show "amount not recorded" and are excluded from totals; received, cancelled and realized-event benefits are excluded; zero is a valid amount; repeated benefit IDs are deduplicated per holding. Buckets 30/90/180 days (first includes overdue). Annual outlook covers the remaining current year plus five or ten years or all known; death and surrender benefits stay near-term but are excluded from annual totals. Never infers payouts from value or capital.
- **Owner:** `client/src/features/investments/investments.selectors.ts#getExpectedMaturitiesAndBenefits`, `#getUpcomingMaturitiesAndBenefits`, `#getExpectedReceiptSummary`, `#getAnnualMaturityOutlook`.
- **Tests:** `client/src/features/investments/investments.selectors.test.ts`, `client/src/features/investments/components/UpcomingMaturitiesBenefitsCard.test.tsx`.
- **Duplicates:** eligibility partly repeated by C31 (D05).
- **Links:** D05. **Implementation:** Observed.

#### C31 Dashboard expected maturity
- **Observed behavior:** sum of recorded `EXPECTED` maturity benefits due from today through day 90 for active or matured non-protection holdings; date-only maturities have no inferred amount and are counted separately as unrecorded; partial totals are labelled; zero stays zero. Not valuation-based.
- **Owner:** `server/src/investments/investments.service.ts#InvestmentsService.buildDashboardSummary` (maturity fields; the rest of the method is legacy-broad).
- **Tests:** `server/src/investments/investments.service.test.ts`.
- **Links:** D05. **Implementation:** Observed.

#### C32 Benefit realization
- **Observed behavior:** allowed components are only `BENEFIT_RECEIPT`, `WITHDRAWAL_PRINCIPAL` and `INCOME_CREDIT`; the benefit must be expected; component amounts must sum to the benefit amount within 0.000001; actual dates cannot be future (expected dates may be); quick realization defaults the date to now. Optional payout transactions must be type INVESTMENT, cannot specify a source account or goal, and are forbidden for retained income; the effective destination (component, then benefit, then investment account) must be owned and currency-compatible. Received benefits cannot have financial fields changed or be deleted; notes stay editable on open investments. Correction or reversal of received benefits is not implemented. Expected benefits can be edited, cancelled or deleted while open; `RECEIVED` requires realization. An actual payout is one cash-bearing event (do not record both a withdrawal and a benefit receipt). Closure follows [P-09](#p-09-closure-and-settlement). Mock realization creates the requested linked payout transactions and shared events, updates actual benefit details and investment values and pauses active schedules on closure; transaction reads expose live investment links, which prevents independent transaction edits and preserves withdrawal reporting classification.
- **Owner:** `server/src/investment-benefits/investment-benefits.service.ts#InvestmentBenefitsService` (`assertRealizable`, `realize`, `quickRealize`); adapters `server/src/investment-benefits/repositories/benefit.prisma.repository.ts`, `server/src/investment-benefits/repositories/benefit.mock.repository.ts`.
- **Tests:** `server/src/investment-benefits/investment-benefits.service.test.ts`, `server/src/investment-benefits/investment-benefits.api.test.ts`, `server/src/investment-benefits/dto/realize-investment-benefit.dto.test.ts`, the two adapter tests.
- **Links:** none. **Implementation:** Observed. Mock rollback is synchronous (P-07).

### Family H: synchronization and cross-cutting (C33–C35)

#### C33 Derived value synchronization
- **Observed behavior:** on financial writes, both providers load the holding, its confirmed as-of ledger and latest eligible snapshot inside the caller's transaction, call the engine, and persist `netInvested`, current value, source and date. A complete empty ledger yields zero; a valuation-only write preserves legacy capital when no events exist; missing amounts fail so the surrounding transaction can roll back; closed or missing holdings are untouched. Read-time estimates are not persisted by reading; synchronization persists engine-derived values on writes. Existing persisted values recalculate on the next write; no bulk migration exists. Explicit zero snapshots are preserved; a blank one-time current value creates no snapshot.
- **Owner:** `server/src/investments/repositories/investment-valuation.ts#syncInvestmentDerivedValues`; `server/src/investments/repositories/investment-mock-valuation.ts#syncMockInvestmentDerivedValues`.
- **Tests:** `server/src/investments/repositories/investment-valuation.test.ts`, `server/src/investments/repositories/investment-mock-valuation.test.ts` (provider comparison uses a mocked Prisma transaction, not a live database).
- **Links:** F02. **Implementation:** Observed.

#### C34 Dates, currency and precision
- **Observed behavior:** [P-04](#p-04-dates-periods-and-time-zones), [P-05](#p-05-currency) and [P-06](#p-06-precision). `generatePeriods` builds UTC month and fiscal periods (optional default `now`); transaction reporting reuses it through an IST-shift wrapper.
- **Owner:** `server/src/investments/analytics/period-generator.ts#generatePeriods`, `#getFiscalYearStart`; `server/src/transactions/transaction-reporting-period.ts`; `server/src/transactions/financial-movement.ts#sumCashAmounts`.
- **Tests:** `server/src/investments/analytics/period-generator.test.ts`, `server/src/transactions/transaction-reporting-period.test.ts`.
- **Links:** F13, DEC-008. **Implementation:** Partial (distributed policy, no single owner).

#### C35 Alternate client performance
- **Observed behavior:** legacy client builders compute current value minus stored invested value and repeat category/time-series formulas. This ignores receipts and uses a net basis that can be wrong after payouts. `getInvestmentDashboardKpis` has a definition and tests but no production reference was located; reachability of the other builders is Unverified. Do not reuse them for new work.
- **Owner:** none authoritative (the engine and server aggregates are authoritative). Source: `client/src/features/investments/investments.selectors.ts`.
- **Tests:** `client/src/features/investments/investments.selectors.test.ts`.
- **Links:** F14, D04. **Implementation:** Unverified (candidate obsolete code; removal needs approval).

## Coverage and unresolved ownership

- C01–C35 are all represented; no owner was invented. Where no single authoritative owner exists the record says so (C01, C34, C35).
- Capabilities not established as implemented: foreign-exchange conversion, tax- or inflation-adjusted returns, XIRR or time-weighted returns, immutable as-known-at-the-time reconstruction, complete historical arrears reconstruction, retirement sufficiency or projection, and received-benefit reversal. These have no owner and are not requested.
- Unreviewed in the audit: see audit section 8.3 in [reference/audit/](./reference/audit/KNOWLEDGE_AUDIT_2026-12-31.md).
