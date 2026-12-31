# Product Scope

This is the single maintained home for product vision, the product glossary, implemented capabilities, approved requirements and exclusions. Financial rules and financial terms belong to [FINANCIAL_RULES.md](./FINANCIAL_RULES.md); this document links to them.

## Status of this document

- Capabilities below describe **observed** behavior at revision `7208db5ee84ef48360a46ac98209140e85055936`, taken from routes, services and screens. No test, build or browser check was run, so acceptance is `Not Run` and visual behavior is **Unverified**.
- No approval record for product behavior exists in the repository. Capabilities and exclusions therefore carry Intent `Approval Unverified`. Only governance decisions are approved; see [DECISIONS.md](./DECISIONS.md). Open product questions are `Proposed` there.
- Change this document when a capability is added, removed or materially changed, or when scope is approved or rejected. Do not edit it for internal refactors.

## Vision

My Financial is a full-stack personal finance application that brings everyday money management and long-term financial products into one place. It helps a user:

- track income, expenses, transfers and financial accounts;
- organize financial goals and spending categories;
- track investments, insurance policies, contributions, premiums, valuations and future benefits;
- keep cash movement, investment activity and observed valuation separate;
- see portfolio, cash flow and wealth from one consistent financial model.

Product direction (monitor aggregate wealth, historical onboarding, manual valuation, manual confirmation of contributions) is stated in [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md#product-scope). Setup and orientation are in the [README](../README.md).

## Navigation screens

Seven authenticated screens are registered in `client/src/routing/screenRegistry.tsx`: Dashboard, Transactions, Goals, Categories, Investments, Locker and Settings. Financial accounts, valuation snapshots, events, contribution plans, benefits and taxonomy are reached from those screens and have no navigation entry of their own.

## Glossary

One-line product vocabulary. Financial terms point to their owner.

| Term | Meaning |
|---|---|
| Account | A place where money is held or moved. Owned by one user. |
| Transaction | Actual cash movement between accounts or to/from outside. |
| Category | User classification of transactions (and a goal's category). |
| Goal | A financial objective with a target, tracking mode (savings or purchase) and progress. Separate from investment ownership. |
| Investment (holding) | The common aggregate for long-term products: investments, savings insurance and protection policies. |
| Investment event | Recorded activity on a holding (contribution, premium, withdrawal, benefit receipt, opening import, income credit). |
| Valuation snapshot | A dated, observed value of a holding. |
| Contribution plan | An expected recurring payment schedule that can generate expected events. |
| Benefit | An expected or received entitlement (for example maturity). |
| Taxonomy bucket | A user-owned organizational bucket for holdings. Optional; not the source of accounting behavior. |
| Historical onboarding | Bringing existing holdings into the application with opening balances or reviewed history. |
| Locker | User-owned configurable records with defined fields. Not a financial calculation source. |
| Provider mode | `mock`, `postgres` or `supabase`; selects the persistence adapters. |
| Accounting treatment, gross capital, retained income, receipts, observed/estimated value, P/L, expected benefit, recorded history | Defined in [Financial terms](./FINANCIAL_RULES.md#financial-terms). |

## Implemented capabilities

| Module | Observed capability | Boundaries |
|---|---|---|
| Authentication | Registration, identifier login, JWT, current profile. | Provider-specific registration paths differ; see F04. |
| Preferences | Currency display (symbol/code), light/dark theme, date format. | Presentation only: no conversion, financial timezone or language. |
| Dashboard | Overall wealth, cash, portfolio value and P/L KPIs; wealth progression, cash outlook, movement summary, retirement bucket, accounts and goals overviews; recent transactions and quick actions. | Recorded, partial history; single-currency; responsive coding deferred. |
| Transactions | Authenticated CRUD, paginated collection with full-ledger balances, independent cash reporting, investment contribution and withdrawal commands. | See C16–C21 and F01. |
| Financial accounts | CRUD, opening balances, current and as-of balances, recorded history. | Two balance paths; see C16 and C18. |
| Goals | Savings and purchase goals, progress, health, contribution history. | No goal currency; see DEC-012. |
| Categories | Owned CRUD classification. | Full edit/delete behavior not audited. |
| Investments | Paginated holdings, create/edit, detail and history, activity, valuation, recurring review and settlement; seven analytics widgets. | Single-currency analytics; no live market tracking. |
| Investment taxonomy | Hierarchical user buckets with default classification hints. | Optional organization only. |
| Insurance | Savings and protection policies, coverage, premiums, expected benefits. | An investment treatment and widget, not a separate module; see F11. |
| Investment events | Record, correct and delete activity. | Received-benefit events cannot be reversed independently. |
| Contribution plans | Cadence, pause/activate, preview and confirm, schedule reporting, skip. | No automatic bank deduction; generator caller not found (DEC-016). |
| Benefits | Expected entitlement CRUD, realization, quick realization, explicit closure. | No reversal of received benefits. |
| Valuation snapshots | Owned observed-value CRUD. | Dated observations, not cash flows. |
| Locker | Configurable field definitions and records. | No encryption-at-rest certification claimed. |

## Approved requirements

No product requirement has recorded approval beyond the governance decisions in [DECISIONS.md](./DECISIONS.md). Product behavior above is `Approval Unverified`; ratification is [DEC-005](./DECISIONS.md#dec-005-ratification-of-observed-financial-behavior).

## Exclusions and non-goals

Stated in repository instructions and the visualization skill (`Approval Unverified` as product decisions):

- live trading or market tracking, and units or NAV tracking;
- mandatory daily expense capture and automatic deductions;
- new navigation modules;
- a retirement projection (the Dashboard retirement widget shows a classified open-holding bucket only);
- Goals are kept separate from investments and retirement wealth.

Also not established as implemented: currency conversion, tax or inflation-adjusted returns, time- or money-weighted returns, an immutable as-known-at-the-time history, complete historical arrears reconstruction, and reversal of received benefits. They have no owner and are not requested; see [FINANCIAL_RULES.md](./FINANCIAL_RULES.md#coverage-and-unresolved-ownership).

## Open product questions

All are tracked as pending decisions: [DEC-005](./DECISIONS.md#dec-005-ratification-of-observed-financial-behavior), [DEC-006](./DECISIONS.md#dec-006-actual-cash-entry-future-dates-and-affordability), [DEC-010](./DECISIONS.md#dec-010-meaning-of-annual-insurance-premium), [DEC-011](./DECISIONS.md#dec-011-cross-holding-reinvestment-neutrality), [DEC-012](./DECISIONS.md#dec-012-goal-currency-and-reservation-semantics), [DEC-013](./DECISIONS.md#dec-013-normative-status-of-visualization-standards), [DEC-016](./DECISIONS.md#dec-016-intent-of-the-expected-event-generator).
