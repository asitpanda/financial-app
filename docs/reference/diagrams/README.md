# Architecture and Business at a Glance

Start here for a visual introduction to My Financial. GitHub renders these Mermaid diagrams directly in Markdown; no separate viewer or generated image is needed.

These are simplified, derived views, not independent rules or evidence of runtime validation. Business behavior is observed, not approved product policy; see [product status](../../PRODUCT_SCOPE.md#status-of-this-document).

## 1. What the app does

Arrows show how recorded information supports the user's financial overview, not navigation order or database relationships.

```mermaid
flowchart TD
    USER["User"]
    CASH["Everyday money<br/>Accounts and transactions"]
    PRODUCTS["Long-term products<br/>Investments and insurance policies"]
    GOALS["Goals<br/>Targets and linked transaction progress"]
    ACTIVITY["Recorded product activity<br/>Contributions, premiums and receipts"]
    VALUE["Dated valuation snapshots"]
    EXPECTED["Plans and expected benefits<br/>Commitments and outlook, not actual cash"]
    DASH["Dashboard<br/>Cash, portfolio and overall wealth<br/>Movement, outlook, accounts and goals"]
    OTHER["Supporting screens<br/>Categories, Locker and Settings"]

    USER --> CASH
    USER --> PRODUCTS
    USER --> GOALS
    USER --> OTHER
    PRODUCTS --> ACTIVITY
    PRODUCTS --> VALUE
    PRODUCTS --> EXPECTED
    CASH --> DASH
    ACTIVITY --> DASH
    VALUE --> DASH
    EXPECTED -->|outlook only| DASH
    GOALS -->|separate progress overview| DASH
```

**Reading boundaries:** Goals are separate from investment ownership. Locker is not a financial calculation source. Overall wealth requires compatible currencies and sufficient recorded data; expected payments and benefits are not current wealth. History is partial, and there is no currency conversion or live-market tracking.

Details: [product scope and vocabulary](../../PRODUCT_SCOPE.md), [domain relationships](./domain-overview.md), [financial capability owners](../../FINANCIAL_RULES.md#capability-lookup).

## 2. How the app is built

This is the **mandatory dependency shape**, not a claim that every existing feature complies. Arrows represent requests and dependencies; responses return through the same layers.

```mermaid
flowchart TD
    USER["Browser user"]
    subgraph CLIENT["React client"]
        UI["Screens and shared components"]
        HOOK["Hooks, query cache and selectors"]
        API["Feature API modules and Axios"]
        UI --> HOOK --> API
    end
    subgraph SERVER["NestJS API"]
        HTTP["Controller<br/>Authentication and DTO validation"]
        SERVICE["Service<br/>Workflow orchestration and fact retrieval"]
        CALC["Authoritative calculation owners<br/>Financial rules"]
        REPO["Stable repository"]
        PORT["Datasource port"]
        DI{"Provider binding<br/>Module dependency injection"}
        PRISMA["Prisma adapter"]
        MOCK["Mock adapter"]
        HTTP --> SERVICE
        SERVICE --> CALC
        SERVICE --> REPO --> PORT --> DI
        DI -->|postgres or supabase| PRISMA
        DI -->|mock| MOCK
    end
    DB[("PostgreSQL")]
    STORE[("Process-local mock stores<br/>Non-durable")]
    USER --> UI
    API --> HTTP
    PRISMA --> DB
    MOCK --> STORE
```

**Reading boundaries:** Provider selection changes persistence, not the feature-facing contract; it does not synchronize mock data with a database. Services orchestrate calculations rather than duplicating their formulas. Known boundary violations and provider differences remain open; see [architecture deviations](../../ARCHITECTURE.md#existing-deviations-and-violations).

Details: [architecture contract](../../ARCHITECTURE.md#architecture-contract), [full application wiring](./application-wiring.md), [atomic financial commands](./financial-flow.md#atomic-investment-commands).

## Choose the next diagram

| Question | Visual reference |
|---|---|
| How are the major business areas connected? | [System context](./system-context.md) |
| How do accounts, holdings, events, goals and benefits relate? | [Domain overview](./domain-overview.md) |
| What happens for contributions, premiums, benefits, valuation and closure? | [Financial flows](./financial-flow.md) |
| How does a screen reach the API, calculations and storage? | [Application wiring](./application-wiring.md) |
| How are investment records related in persistence? | [Investment ER diagram](../er-diagrams/INVESTMENT_ER_DIAGRAM.md) |

## Authority and limitations

The written owners remain [architecture](../../ARCHITECTURE.md), [financial rules](../../FINANCIAL_RULES.md), [product scope](../../PRODUCT_SCOPE.md) and [persistence](../../DATA_MODEL_AND_SCHEMA.md). Update these derived views when the underlying flow or relationship changes; do not introduce new policy here.

Existing detailed-diagram limitations are tracked in [known gaps](../../KNOWN_GAPS.md#documentation-conflicts): K05 (lifetime/currency wording in system context), K13 (scheduled-event generator and mock standalone-event differences) and K14 (ER omissions). The diagrams do not establish an automatic scheduler, automatic deduction, complete historical reconstruction or resolved schema authority.

Source anchors for the overview: [screen registry](../../../client/src/routing/screenRegistry.tsx), [Dashboard composition](../../../server/src/dashboard/dashboard.service.ts), [provider binding](../../../server/src/database/db-provider.ts) and [workflow repository](../../../server/src/financial-workflows/financial-workflow.repository.ts). Source inspection only; no runtime or GitHub rendering validation was performed.
