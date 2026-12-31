# Knowledge Index

This is the single entry point and task router for the My Financial knowledge base. Everything else in `docs/` is reached from here. It contains routing and ownership only; it states no business or architecture rules.

## Source of truth

| Evidence | Meaning |
|---|---|
| Source code (`server/src/`, `client/src/`) | Current implementation |
| `server/prisma/schema.prisma`, `server/prisma/sql/` | Persistence artifacts. Authority between them is open: [DEC-007](./DECISIONS.md#dec-007-schema-authority-and-deployment-path) |
| Approved rules and decisions ([FINANCIAL_RULES.md](./FINANCIAL_RULES.md), [DECISIONS.md](./DECISIONS.md)) | Intended behavior. A rule without a decision ID is `Approval Unverified` |
| Executed tests | Validation for one revision and environment only. Nothing has been executed with authorization in this revision |

Documentation explains the implementation and its constraints; it does not replace the source. When these disagree, do not silently pick one. Record the conflict in [KNOWN_GAPS.md](./KNOWN_GAPS.md) and ask only if the ambiguity changes the requested work.

## Status dimensions

Intent (`Approved`, `Approval Unverified`, `Proposed`, `Rejected`, `Superseded`), Implementation (`Observed`, `Partial`, `Absent`, `Unverified`) and Validation (`Not Run`, `Passed for Stated Scope`, `Failed`, `Blocked`) are independent. Finding state is `Open`, `Implemented — Validation Pending`, `Resolved`, `Accepted Limitation` or `Superseded`. Definition: [DEC-002](./DECISIONS.md#dec-002-independent-status-dimensions-and-approval-policy).

## Discovery procedure

**Substantial change** (new behavior, a financial calculation, a new class, service, repository, helper or API, a schema or contract change, a refactor across modules):

1. Classify the task in the table below.
2. Read the listed knowledge sections, not whole documents. Use headings and capability IDs (for example `## C06`).
3. Identify the capability IDs and their authoritative owners in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md#capability-lookup).
4. Inspect the actual owner source and its callers.
5. Check [DECISIONS.md](./DECISIONS.md) and [KNOWN_GAPS.md](./KNOWN_GAPS.md) for related IDs.
6. Decide reuse, extend or new before writing code ([reuse-first rule](./ARCHITECTURE.md#mandatory-rules)). Create a new component only for a verified gap.

**Small change** (typo, copy, styling, a narrow bug fix inside one owner): load only the row that applies and the one affected section. No evidence record is needed beyond one line.

**Evidence record** for a substantial change, placed in the PR description or final response (not a file):

```text
Task class:
Knowledge consulted: FINANCIAL_RULES#C06, ARCHITECTURE#<section>, KNOWN_GAPS F09
Owners and callers inspected: <repo path>#<symbol>; <callers>
Reuse decision: reused | extended <owner> | new (verified gap: ...)
Decisions and gaps affecting scope: none | DEC-xxx / Fxx
Validation: not run (not authorized) | <command, revision, environment, scope>
```

Approval is required for material changes to architecture, financial rules, persistence contracts or public API behavior. Routine implementation inside an established contract needs none. Executing tests, builds or migrations always needs explicit user authorization.

## Task router

Always read first: the architecture contract's [mandatory rules](./ARCHITECTURE.md#mandatory-rules). Skills are the existing [financial visualization](../.github/skills/financial-visualization/SKILL.md) and [test-case-writing](../.github/skills/test-case-writing/SKILL.md) skills only.

| Task | Mandatory | Conditional | Source to inspect | Skill |
|---|---|---|---|---|
| Financial calculation change | [FINANCIAL_RULES](./FINANCIAL_RULES.md) capability and cited policies; [KNOWN_GAPS](./KNOWN_GAPS.md) IDs | [DECISIONS](./DECISIONS.md) when intent is `Approval Unverified`; [DATA_MODEL](./DATA_MODEL_AND_SCHEMA.md) if persisted | The capability's owner and callers | test-case-writing when tests are written |
| Investment enhancement | C01–C15, C22–C26, C29–C33; [investment API contract](./ARCHITECTURE.md#investment-api-contract-changes) | P-07 workflow; [PRODUCT_SCOPE](./PRODUCT_SCOPE.md) exclusions | `InvestmentsService`, calculation engine, event/benefit/plan services | visualization for analytical UI |
| Transaction enhancement | C16–C21; [transaction contracts](./ARCHITECTURE.md#transaction-collection-contract) | F01, F03, DEC-006 | `TransactionsService`, `TransactionCalculationEngine`, financial-movement helpers | test-case-writing; visualization for reporting UI |
| Goal or account change | C16–C21, C27–C28 | DEC-012; [DATA_MODEL](./DATA_MODEL_AND_SCHEMA.md) goal section | Goal helper, account service, adapters | test-case-writing |
| New financial widget | [Visualization standards](./DATA_VISUALIZATION_STANDARDS.md); the metric's capability record | [Main Dashboard analytics](./ARCHITECTURE.md#main-dashboard-analytics) if data is missing | Existing server response, hook and selector, shared components | **financial visualization** |
| UI-only change | [Visualization standards](./DATA_VISUALIZATION_STANDARDS.md#implemented-screen-specifications) for the screen | Standards if chart, grid or KPI | Existing component, theme, formatters | visualization when applicable |
| Database or API change | [DATA_MODEL](./DATA_MODEL_AND_SCHEMA.md) (incl. upgrade script availability); [API contract locations](./ARCHITECTURE.md#api-contract-locations) | Capability records; DEC-007 | DTO, controller, port, both adapters, schema, SQL | test-case-writing |
| New service or class | [Extension points](./ARCHITECTURE.md#extension-points); [deviations](./ARCHITECTURE.md#existing-deviations-and-violations) | Capability records | The existing owner and its callers first | none |
| Refactoring | Contract in the affected capability and architecture sections | KNOWN_GAPS duplicates (D01–D08) | All production consumers | test-case-writing |
| Bug fix | Capability record and related findings; [DECISIONS](./DECISIONS.md) if expected behavior is ambiguous | KNOWN_GAPS | The narrow failing path and its owning tests | test-case-writing |
| Test creation | The subject's capability record; [test skill](../.github/skills/test-case-writing/SKILL.md) | KNOWN_GAPS F05, F12 | Subject, callers, fixtures, runner config | **test-case-writing** (Test Writer agent) |
| Architecture review | [Architecture contract](./ARCHITECTURE.md#architecture-contract) | [Diagrams](./reference/diagrams/README.md) | Imports, DI bindings, call paths in scope | none |
| Documentation update | The owning document in the matrix below | [Maintenance contract](#maintenance-contract) | Source, DTO, schema, not prose | none |

## Ownership matrix

| Knowledge | Single authority | Update when |
|---|---|---|
| Orientation, setup | [README](../README.md) | Setup or run commands change |
| Product scope, glossary, exclusions | [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md) | A capability is added, removed or materially changed; scope is approved or rejected |
| Financial rules, terms, calculation ownership (C01–C35) | [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) | A formula, treatment, evidence, date, currency, persistence or incomplete-data rule changes, or an owner or public method moves |
| Architecture contract, flows, extension points, deviations | [ARCHITECTURE.md](./ARCHITECTURE.md) | A boundary, flow, provider binding or shared extension point changes |
| API contract semantics | [ARCHITECTURE.md](./ARCHITECTURE.md#api-contract-locations); transport shapes in DTOs and types | A public contract changes |
| Persistence and deployment | [DATA_MODEL_AND_SCHEMA.md](./DATA_MODEL_AND_SCHEMA.md) | A schema, SQL constraint, upgrade path or derived-versus-persisted field changes |
| Visualization and screen behavior | [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md) | A display, interaction or layout contract changes |
| Decisions, approvals, supersession | [DECISIONS.md](./DECISIONS.md) | A decision is made or superseded |
| Findings, conflicts, limitations, deferred work | [KNOWN_GAPS.md](./KNOWN_GAPS.md) | A finding is found, changes state or is closed with evidence |
| Validation evidence | PR, review or CI record | Each authorized run |
| Diagrams and ER | [reference/](./reference/diagrams/README.md) | Underlying flow or relationship changes (derived views; never a rule authority) |
| Historical audit | [reference/audit/](./reference/audit/KNOWLEDGE_AUDIT_2026-12-31.md) | Never. Archive only, outside task routing |

## Maintenance contract

When a feature or fix is complete, the agent lists which rows of the matrix above appear affected (a capability record, calculation ownership, an architecture boundary, product scope, a persistence contract, an approved decision, a known finding, or visualization standards) and **waits for the user to confirm before editing any documentation**. Documentation is never changed in the same step as code unless the user asked for it. Once confirmed, update only the rows whose trigger fired.

- Routine internal changes that do not change a contract, owner or behavior need no documentation update. Do not refresh timestamps or restate unchanged rules.
- IDs (C, P, DEC, F, D, K, DEF, LIM) are stable and never reused. A removed capability keeps its ID, marked `Superseded` with a pointer to its replacement; a superseded decision points to its successor.
- Source references use repository-relative paths and symbols, never absolute paths or line numbers.
- A finding is `Resolved` only with an implementation reference and validation evidence for a stated revision. Merged code without executed validation is `Implemented — Validation Pending`.
- Write each rule in exactly one place and link to it. Do not duplicate audit findings; link their IDs.
- Validation is `Not Run` by default. Never record a pass without revision, command, environment and scope.
- Automated reference checking and CI enforcement are deferred to a separate approved tooling phase ([DEC-004](./DECISIONS.md#dec-004-audit-preservation-and-deferred-reference-tooling)).

## Documents

| Document | Purpose |
|---|---|
| [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md) | Vision, glossary, implemented capabilities, exclusions |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Mandatory contract, verified implementation, deviations, extension points, API contract semantics |
| [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) | Financial terms, shared policies, capability lookup and records |
| [DATA_MODEL_AND_SCHEMA.md](./DATA_MODEL_AND_SCHEMA.md) | Persistence, schema authority, deployment and upgrade availability |
| [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md) | Display standards and implemented screen specifications |
| [DECISIONS.md](./DECISIONS.md) | Decision history and pending decisions |
| [KNOWN_GAPS.md](./KNOWN_GAPS.md) | Active findings, documentation conflicts, deferred work, limitations |
| [Technical diagrams](./reference/diagrams/README.md) | System, domain and financial data-flow diagrams (derived) |
| [Investment ER diagram](./reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md) | Persisted relationship reference (derived) |
| [Financial visualization skill](../.github/skills/financial-visualization/SKILL.md) | Copilot workflow for visualization work |
| [Test-case-writing skill](../.github/skills/test-case-writing/SKILL.md) | Copilot workflow for test work; Test Writer agent uses it |
