# Data Model And Schema Guide

## Source Of Truth Order

Data shape and relationships are governed in this order:

1. server/prisma/schema.prisma
2. feature-owned `*.types.ts` files (for example `investments/investment.types.ts`, `investment-events/investment-event.types.ts`, `valuation-snapshots/valuation-snapshot.types.ts`, `investment-contribution-plans/investment-contribution-plan.types.ts`)
3. server/src/mockdata/\*.ts

Rules:

- Prisma is the canonical persistence schema for application types, with additional constraints (for example a metadata validation trigger) present only in SQL under `server/prisma/sql/`. The ER reference states the opposite precedence (SQL canonical). The authority between them is an open decision: [DEC-007](./DECISIONS.md#dec-007-schema-authority-and-deployment-path), [K02](./KNOWN_GAPS.md#documentation-conflicts).
- Feature-owned record types must mirror Prisma field names and nullability for the models that feature owns.
- Mock data must stay shape-compatible with feature-owned record types.
- `server/src/domain/types.ts` is a shared-core placeholder only; do not add feature-owned record shapes there.

## Upgrade script availability

Only three persistence artifacts exist in this checkout: `server/prisma/schema.prisma`, `server/prisma/sql/core_schema.sql` (fresh baseline) and `server/prisma/sql/add_investment_closure_metadata.sql` (prepared, not applied). There is no migration directory. Sections of this guide and the README reference six further upgrade scripts that are **not present**: `add_goal_tracking.sql`, `rename_equity_asset_type_label.sql`, `add_user_preferences.sql`, `add_theme_preferences.sql`, `add_user_preferences_timestamps.sql` and `add_date_format_preferences.sql`. The deployed schema state is Unverified. Do not run the fresh baseline over an existing database as an upgrade. See [F10](./KNOWN_GAPS.md#architecture-and-financial-integrity-findings), [K03](./KNOWN_GAPS.md#documentation-conflicts) and [DEC-007](./DECISIONS.md#dec-007-schema-authority-and-deployment-path).

## Active Models

Current core models:

- User
- Category
- FinancialAccount
- Transaction
- Goal
- Investment
- AppMetaConfigRef
- InvestmentAssetTaxonomy
- InvestmentEvent
- InvestmentBenefit
- InvestmentContributionPlan
- ValuationSnapshot
- UserPreferences
- LockerEntity
- LockerRecord

- User owns categories, accounts, transactions, goals, investments, and valuation snapshots.
- User owns investment asset taxonomy nodes (`investment_asset_taxonomy.userId`).
- Category classifies transactions and goals.
- Paginated Transaction rows derive nullable `categoryName`, `categoryIcon` and `categoryColor` from the owner's current Category for presentation. These are response-only projections, not persisted or historical snapshots; `categoryLabelSnapshot` is preserved. Mock Category CRUD and transaction page enrichment share a process-local live category store. No schema change is required.
- Goal is optionally linked from transactions.
- FinancialAccount can be source/destination for transactions and is the optional primary account on an investment (`investment.accountId`); it does not directly fund investment events or contribution plans.
- `AppMetaConfigRef` is a self-referencing, shared reference table (`module`/`configType`/`parentId`) that is the source of truth for investment `assetType`/`assetCategory` classification; `investment.assetTypeMetaId`/`assetCategoryMetaId` are foreign keys into it. They are declared nullable in `schema.prisma` and in the SQL columns; the investment create path requires a classification (`InvestmentsService.assertInvestmentCrudRules`), and `server/prisma/sql/core_schema.sql` carries a trigger that validates the referenced metadata. Whether classification is required at the storage layer is part of the open schema-authority decision ([DEC-007](./DECISIONS.md#dec-007-schema-authority-and-deployment-path), K02).
- The `EQUITY` asset type displays as **Market**. Its code, reference ID, child categories and accounting treatment remain unchanged. For existing databases, `server/prisma/sql/rename_equity_asset_type_label.sql` is the referenced upgrade; it is not present in this checkout (see [Upgrade script availability](#upgrade-script-availability)). Fresh SQL seeds and mock metadata use the new label. This does not rename user-owned taxonomy nodes or Private Equity.
- Investment can reference primary account, required asset type/category meta refs, and optional taxonomy, and owns events, plans, snapshots and benefits.
- `Investment.closingBenefitId` is a nullable unique FK to `InvestmentBenefit.id`, separate from the benefit's owning `investmentId`. It identifies final settlement evidence and uses restricted deletion.
- Asset taxonomy is hierarchical (`parentId` self-reference), tenant-scoped by user, and remains an optional organizational bucket; it can carry optional `defaultAssetTypeMetaId`/`defaultAssetCategoryMetaId` hints into `AppMetaConfigRef` but is never the authoritative source of asset classification.
- Transaction and investment event have a one-way optional link: `investment_event.linkedTransactionId` (unique) references `transaction.id`; there is no reverse FK on transaction.
- Investment events support recurring orchestration fields (`recurringPlanId`, `dueDate`, `status`, `eventSource`, `sequenceNumber`).
- Investment contribution plans support recurring history mode and scheduler metadata (`historicalImportMode`, `lastGeneratedDueDate`); supported modes are `OPENING_BALANCE` and `TRACK_FROM_TODAY`.
- Schedule reporting uses the stored `nextDueDate` (or reporting start when absent), retaining shifted due dates and prior unpaid occurrences from that cursor as arrears. It does not reconstruct older obligations using current plan amounts or treat unlinked legacy contributions as missing amounts. Full historical reconstruction requires reliable historical schedule and settlement evidence; no schema or live-data correction is introduced.

## Referential Integrity

### Goal Progress

`Goal.trackingMode` uses the database `GoalTrackingMode` enum (`SAVINGS`, `PURCHASE`).
`openingAmount` represents progress before linked transactions; `currentAmount` is
the maintained total, not an editable balance. Goal edits recalculate it from the
opening amount and linked transaction history.

Main Dashboard `widgets.goalsOverview` reads this persisted `currentAmount`
through GoalsService. Its counts, ordered three-row projection and nullable
bounded progress are runtime reporting only; Dashboard does not reconstruct
funding from transactions or add retirement wealth to goal balances.

- Savings and Purchase modes apply different linked-transaction effects; the rules are owned by [C27](./FINANCIAL_RULES.md#c27-goal-funding-delta). Transaction creation, correction, reassignment and deletion apply the same mode-aware effects in both database and mock repositories.

For existing databases, `server/prisma/sql/add_goal_tracking.sql` is referenced as the upgrade (see [Upgrade script availability](#upgrade-script-availability): it is not present in this checkout), followed by `npx prisma generate` from `server`. Per the referenced upgrade design, it preserves stored totals and infers opening amounts under the previous Savings rules; existing goals default to Savings, and changing mode recalculates the total without rewriting transactions.

Common on-delete behavior:

- owner links often use `Cascade`.
- optional references often use `SetNull`.
- required domain references (for example transaction category) use `Restrict`.

This balance preserves historical records while preventing invalid hard deletes.

Additional ownership rule:

- `investment_asset_taxonomy.userId` is a required FK to `users.id` with cascade delete.
- `investment.assetTypeMetaId`/`assetCategoryMetaId` use `Restrict` on delete since a valid classification is required; `app_meta_config_ref.parentId` and taxonomy default meta FKs use `SetNull`.

## Indexing Strategy

Schema indexes are present on high-traffic filter dimensions such as:

- `userId`
- date fields (`date`, `snapshotDate`, `nextDueDate`)
- common relationship keys (`categoryId`, `goalId`, `investmentId`, `accountId`, `sourceAccountId`)
- type/status dimensions where used by feature queries

Notable recent indexes:

- `investment_asset_taxonomy_userId_idx`
- `investments_assetTypeMetaId_idx`
- `investments_assetCategoryMetaId_idx`
- `investment_asset_taxonomy_defaultAssetTypeMetaId_idx`
- `investment_asset_taxonomy_defaultAssetCategoryMetaId_idx`
- `investment_events_recurringPlanId_idx`
- `investment_events_dueDate_idx`
- `investment_events_status_idx`

## Provider Behavior And Schema

Provider mode does not change schema shape:

- `mock` returns mock adapter data using schema-compatible records.
- `postgres` and `supabase` both use Prisma over PostgreSQL.

Investment derived-value synchronization uses `InvestmentCalculationEngine` in both Prisma and mock adapters. Adapters provide complete confirmed as-of event facts and the latest eligible snapshot, then persist current value and net principal within existing write boundaries. Mock is a schema-compatible datasource, not a separate financial calculation policy. Savings-insurance values without snapshots use the same funding estimate in both providers. This changes subsequent synchronization only; no seed rewriting, schema migration or bulk correction is performed.

Adapters preserve the feature-facing record contracts. Atomicity of investment writes, mock staging and replay behavior is owned by [P-07](./FINANCIAL_RULES.md#p-07-atomic-workflows-replay-and-provider-parity); the architectural boundary is in [ARCHITECTURE.md](./ARCHITECTURE.md#architecture-contract). Mock atomicity is not durable storage or cross-process isolation and does not copy data between providers.

## Investment Closure Evidence

`Investment.closedAt` and `Investment.closingBenefitId` are nullable. New
benefit-driven closures persist the latest actual settlement component date and
the final received benefit atomically with zero remaining value and paused plans.
The unique final-benefit foreign key uses restricted deletion so settlement
evidence cannot be silently removed. Closure cannot be future-dated or precede
confirmed activity. These fields are controlled by settlement commands, not
investment-edit inputs.

Existing closed rows remain null: `lastValuationAt` is not reliable closure
evidence and is not used to backfill them. Closure and performance semantics are
owned by [P-09](./FINANCIAL_RULES.md#p-09-closure-and-settlement) and
[C07](./FINANCIAL_RULES.md#c07-settlement-and-closure).

For existing databases, apply `server/prisma/sql/add_investment_closure_metadata.sql`
before deploying the updated Prisma client. The upgrade adds nullable columns,
a unique index and a foreign key only; it performs no historical data backfill.
The fresh baseline schema includes the same additions. This upgrade has been
prepared but not executed as part of the implementation.

The new date column is `TIMESTAMP(3)` (without time zone), matching the new Prisma
`DateTime` field and the standalone upgrade; it does not change older timestamp
columns. Apply this upgrade once to an existing database lacking the columns,
with separate deployment approval, then regenerate the Prisma client and rebuild.
Do not run the fresh baseline over an existing database as an upgrade. Mock mode
requires no SQL execution.

## Investment Financial Data Semantics

This section states what is persisted and what is derived. Financial meaning is owned by [FINANCIAL_RULES.md](./FINANCIAL_RULES.md).

- `totalInvested` is a persisted legacy field with net-capital meaning for ordinary investments ([C05](./FINANCIAL_RULES.md#c05-net-principal)). It may be negative after profit payouts.
- Summary `totalContributed` and `totalReceived`, period opening/receipt fields, maturity coverage counts, `lifetimePerformance`, `widgets.wealthGrowthBreakdown`, the Dashboard recorded wealth history and the transaction reporting projections are **derived response fields, not persisted columns**. No database entities, artificial snapshots or additional manual inputs back them. Missing dated evidence is unavailable ([C13](./FINANCIAL_RULES.md#c13-wealth-growth-bridge), [C15](./FINANCIAL_RULES.md#c15-recorded-overall-wealth)).
- **Read versus write persistence:** reading never persists estimated values. Financial writes synchronize persisted derived values (`currentValue`, net principal, source and date) through the calculation engine ([C33](./FINANCIAL_RULES.md#c33-derived-value-synchronization)). The original snapshot is never modified. Future facts are excluded from current calculations.
- Zero is a valid snapshot value. Withdrawals created now use `INVESTMENT` transactions; old income-classified withdrawals and stale stored values are not bulk-rewritten by the closure upgrade and refresh on subsequent activity or valuation writes ([C33](./FINANCIAL_RULES.md#c33-derived-value-synchronization), DEC-014).
- Legacy account balance reads used by write validation are unchanged and unbounded by date ([C16](./FINANCIAL_RULES.md#c16-current-account-balance)); the as-of Dashboard cash path reuses `TransactionCalculationEngine` ([C18](./FINANCIAL_RULES.md#c18-ledger-running-balance)). The opening account balance is cash present at account creation, with no effective-date entity (DEF-07 in [KNOWN_GAPS.md](./KNOWN_GAPS.md#deferred-work-and-deployment-boundaries)).

See the [API contract changes](./ARCHITECTURE.md#investment-api-contract-changes) for response nullability, history coverage and calculation scope.

## Transaction cash reporting projections

Transaction reporting and paginated financial columns are runtime projections of existing accounts and transactions. `accountBalancesAfter`, classification, period KPIs, chart buckets and breakdown percentages are not persisted fields. Grid balance entries include nullable per-account `debitAmount` and `creditAmount` from the existing account cash-movement helper; these support signed movement sublabels, including both internal-transfer legs, without changing consolidated external totals. Historical balance reads retain their balance-only shape. Linked event types and resolved investment accounting treatment supply classification evidence without adding the event amount a second time. Savings/protection premiums remain distinct from consumption expenses; ordinary investment benefit receipts remain investment receipts, not insurance benefits or ordinary income.

All Accounts retains the owned-account cohort, including inactive accounts; Dashboard cash uses active accounts. Consolidated transfers retain their recorded transaction amount but contribute zero external debit/credit and expose both independently calculated balances. A selected account includes its applicable transfer movement. Source/destination account deletion uses the existing `SetNull` relationships, so a deleted link can leave historical balances or currency unverifiable; reporting does not infer a replacement account. Unsupported pre-onboarding balances, missing facts and unconverted currencies remain unavailable. No schema, SQL script, reporting table or manual-entry changes are required.

## Sync Checklist For Schema Changes

`User.preferences` is an optional one-to-one relation to `UserPreferences`
(`user_preferences`). The preferences row uses `userId` as its primary/foreign
key, cascades on user deletion, and stores typed `CurrencyDisplay` (`symbol` or
`code`, default `symbol`), `ThemeMode` (`light` or `dark`, default `light`), and
`DateFormat` (`DD_MM_YYYY`, `MM_DD_YYYY`, `YYYY_MM_DD`, or `DD_MMM_YYYY`, default
`DD_MM_YYYY`) enums. Existing users are backfilled by `server/prisma/sql/add_user_preferences.sql`;
apply `server/prisma/sql/add_theme_preferences.sql` afterward to add the theme
column with its default. Then apply
`server/prisma/sql/add_user_preferences_timestamps.sql` to add timezone-aware
`createdAt` and `updatedAt` columns. Both default to `now()`; Prisma maintains
`updatedAt` on writes, while direct SQL updates must set it explicitly. Existing
rows receive the timestamp upgrade time, not reconstructed historical times.
Apply `server/prisma/sql/add_date_format_preferences.sql` to add `dateFormat`
with its default for existing users. This field controls UI formatting only;
financial date values, API serialization, and scheduling remain unchanged.
Fresh baseline schemas already include all these fields. The referenced upgrade scripts named above (`add_user_preferences.sql`, `add_theme_preferences.sql`, `add_user_preferences_timestamps.sql`, `add_date_format_preferences.sql`) are not present in this checkout; see [Upgrade script availability](#upgrade-script-availability). The
service also resolves defaults when a legacy user has no row. These values never
alter ledger currency or amounts.

When changing schema:

1. Update server/prisma/schema.prisma.
2. Run `npm run prisma:generate` in server.
3. Apply schema to DB (`npm run prisma:push` or migration flow).
4. Update the owning feature's `*.types.ts` if field signatures changed.
5. Update mock fixtures in server/src/mockdata as needed.
6. Verify repository adapters map fields correctly.
7. Rebuild server (`npm run build`).

## ER Diagram

The canonical ER diagram lives in:

- [docs/reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md](./reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md)

Use that file for relationship visualization and high-level entity inventory.

## API Error Implications

Schema-level violations are normalized by global exception handling:

- Unique violations (`P2002`) -> `CONFLICT`
- FK violations (`P2003`) -> `INVALID_REFERENCE`
- Missing record (`P2025`) -> `NOT_FOUND`

Consumers should rely on normalized `code` and `message` rather than raw Prisma errors.
