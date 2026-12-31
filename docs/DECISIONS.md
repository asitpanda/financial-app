# Decisions

This is the single record of decision history, approval provenance and supersession. It owns **why and by whom** something was decided. Current rules stay in their owning document; entries here link to them and do not restate them.

## How to use this register

- IDs (`DEC-nnn`) are stable and never reused. A superseded decision keeps its ID and points to its successor.
- **Intent** values: `Approved`, `Approval Unverified`, `Proposed`, `Rejected`, `Superseded`. Observed behavior with no approval record is `Approval Unverified`; it is never promoted to `Approved` by inference.
- A `Proposed` entry marked **Decision required** is an open question. It stays open until the repository owner records an outcome.
- Implementation and validation status are not tracked here. They belong to the affected capability record in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) or to the finding in [KNOWN_GAPS.md](./KNOWN_GAPS.md).
- Add an entry when a decision changes financial rules, architecture boundaries, persistence contracts, public API behavior or product scope. Routine implementation choices inside an established contract need no entry.

Approval provenance for the first four entries is the repository owner's written instructions in the 2026-12-31 knowledge-architecture discussion. No other approval record exists in the repository.

## Register

| ID | Topic | Intent | Decision required | Affects |
|---|---|---|---|---|
| DEC-001 | Docs-first knowledge architecture | Approved | No | All documents |
| DEC-002 | Independent status dimensions and approval policy | Approved | No | All documents |
| DEC-003 | Reuse-first governance and approval boundary | Approved | No | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| DEC-004 | Audit preservation and deferred reference tooling | Approved | No | [reference/audit/](./reference/audit/KNOWLEDGE_AUDIT_2026-12-31.md) |
| DEC-017 | Change-scope discipline for agents | Approved | No | [copilot-instructions.md](../.github/copilot-instructions.md), [INDEX.md](./INDEX.md#maintenance-contract) |
| DEC-018 | Responsive UI is a separate confirmed phase | Approved | No | [copilot-instructions.md](../.github/copilot-instructions.md), [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md) |
| DEC-005 | Ratification of observed financial behavior | Proposed | Yes | All C records |
| DEC-006 | Actual cash entry, future dates and affordability | Proposed | Yes | C16, C18, C21; F01, F03 |
| DEC-007 | Schema authority and deployment path | Proposed | Yes | [DATA_MODEL_AND_SCHEMA.md](./DATA_MODEL_AND_SCHEMA.md); F10, K02, K03 |
| DEC-008 | Monetary precision and rounding | Proposed | Yes | C34 |
| DEC-009 | Incomplete period amounts: zero-fill versus unavailable | Proposed | Yes | C11, C12; F09 |
| DEC-010 | Meaning of annual insurance premium | Proposed | Yes | C29; F11 |
| DEC-011 | Cross-holding reinvestment neutrality | Proposed | Yes | C13, C14 |
| DEC-012 | Goal currency and reservation semantics | Proposed | Yes | C27, C28 |
| DEC-013 | Normative status and acceptance scope of visualization standards | Proposed | Yes | [DATA_VISUALIZATION_STANDARDS.md](./DATA_VISUALIZATION_STANDARDS.md); F08 |
| DEC-014 | Scope of legacy data remediation | Proposed | Yes | F01, F10 |
| DEC-015 | Classification of existing architectural deviations | Proposed | Yes | F04, F07 |
| DEC-016 | Intent of the expected-event generator | Proposed | Yes | C22, C24; D02 |

## Approved decisions

### DEC-001: Docs-first knowledge architecture
- **Intent:** Approved. **Date:** 2026-12-31.
- **Decision:** `docs/` is the authoritative project knowledge base. [INDEX.md](./INDEX.md) is the only entry point and task router. Financial rules and calculation ownership live together in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md). Architecture contracts and reusable extension points live in [ARCHITECTURE.md](./ARCHITECTURE.md). Product scope, decisions and known gaps have their own documents.
- **Rejected alternatives:** a separate `.ai/knowledgebase/` directory, a second router document, a general component registry, and additional skills or agents. These were rejected for now, not forbidden permanently. Add one only after a demonstrated gap.
- **Consequences:** existing Copilot instructions, the financial visualization skill, the test-case-writing skill and the Test Writer agent are unchanged by this decision.

### DEC-002: Independent status dimensions and approval policy
- **Intent:** Approved. **Date:** 2026-12-31.
- **Decision:** Status is recorded on four independent dimensions. A single combined status is not used.

| Dimension | Values |
|---|---|
| Intent | Approved, Approval Unverified, Proposed, Rejected, Superseded |
| Implementation | Observed, Partial, Absent, Unverified |
| Validation | Not Run, Passed for Stated Scope, Failed, Blocked |
| Finding | Open, Implemented — Validation Pending, Resolved, Accepted Limitation, Superseded |

- **Evidence rules:** source code is evidence of current implementation. Approved rules and decisions define intended behavior. Executed tests establish validation for one revision and environment. When these disagree, record the conflict in [KNOWN_GAPS.md](./KNOWN_GAPS.md); do not silently choose one.
- **Validation default:** `Not Run`. A `Passed for Stated Scope` entry must name the revision, command, environment and scope. Full execution evidence stays in the review, PR or CI record.

### DEC-003: Reuse-first governance and approval boundary
- **Intent:** Approved. **Date:** 2026-12-31.
- **Decision:** Before creating a class, method, service, repository, helper or API, verify that no existing responsibility satisfies the need. Extend the authoritative owner where appropriate. Do not add parallel financial calculations, speculative abstractions, unnecessary wrappers, unrelated refactoring or duplicate business logic.
- **Approval boundary:** explicit approval is required for material changes to architecture, financial rules, persistence contracts or public API behavior. Routine implementation details inside an established contract need no separate approval.
- **Contract text:** [ARCHITECTURE.md](./ARCHITECTURE.md#architecture-contract).

### DEC-004: Audit preservation and deferred reference tooling
- **Intent:** Approved. **Date:** 2026-12-31.
- **Decision:** One immutable copy of the completed audit is kept under `docs/reference/audit/`. It is historical evidence, not a living specification, and is outside normal task routing. Automated reference-checking scripts and CI changes are deferred to a later approved tooling phase.

### DEC-017: Change-scope discipline for agents
- **Intent:** Approved. **Date:** 2026-12-31 (repository owner's instruction, prompted by repeated observed agent behavior).
- **Decision:** a code request does not authorize tests, documentation, architecture, decision, instruction, skill or agent changes. Tests are written only on request and run only with explicit authorization. Documentation is read-only knowledge during code generation; agents ask for confirmation when it is missing, ambiguous or conflicting, and after code work list affected knowledge and wait for confirmation before editing it.
- **Consequence:** supersedes the earlier maintenance-contract wording that had agents update affected documents as part of completing a change.

### DEC-018: Responsive UI is a separate confirmed phase
- **Intent:** Approved. **Date:** 2026-12-31 (repository owner's instruction; confirmed as building UI for multiple breakpoints).
- **Decision:** when generating UI code, do not build for multiple breakpoints in the same step. Deliver the requested behavior, plan responsive work as a next phase and ask for confirmation. Existing responsive behavior is preserved. This matches the documented deferral of Dashboard responsive coding.

## Pending decisions (decision required)

Each entry states the question and the conflicting evidence. None of them has an outcome. Documentation and code must not behave as if one has been chosen.

### DEC-005: Ratification of observed financial behavior
- **Intent:** Proposed.
- **Question:** which observed behaviors should the repository owner ratify as approved business policy, and by what process?
- **Evidence:** no approval records were found for the behavior documented in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md). Every C record therefore carries Intent `Approval Unverified`. Candidates for ratification include the three accounting treatments, gross-capital profit/loss, evidence-gated wealth bridge, and the single-currency/no-conversion scope.

### DEC-006: Actual cash entry, future dates and affordability
- **Intent:** Proposed.
- **Question:** are future-dated actual transactions, contributions and withdrawals supported? What does "affordable" mean (current, as-of transaction date, or all recorded cash)? May transfers overdraw? Are zero or signed amounts valid?
- **Evidence:** C16 includes future recorded cash while C18 and Dashboard balances use an as-of cutoff; generic transaction validation accepts signed amounts that reporting treats as invalid (F01); the affordability read is outside the write transaction (F03).

### DEC-007: Schema authority and deployment path
- **Intent:** Proposed.
- **Question:** how do `schema.prisma`, SQL-only constraints and reviewed upgrade artifacts jointly govern existing installations? Which missing upgrade scripts must be supplied?
- **Evidence:** the data guide names Prisma canonical; the ER reference names SQL canonical; six referenced upgrade scripts do not exist in this checkout (F10, K02, K03). The deployed schema state is unverified.

### DEC-008: Monetary precision and rounding
- **Intent:** Proposed.
- **Question:** what scale, rounding boundary and migration strategy apply to stored and calculated money?
- **Evidence:** events, plans, benefits and account opening balances use fixed-precision decimals; transaction, investment, goal and snapshot amounts use floating point; reductions use JavaScript numbers (C34).

### DEC-009: Incomplete period amounts
- **Intent:** Proposed.
- **Question:** should a confirmed period event with a missing amount become unavailable activity, or remain zero?
- **Evidence:** period analytics coerces a missing amount to zero and a test asserts that; position and wealth-bridge calculations preserve unknown (F09).

### DEC-010: Meaning of annual insurance premium
- **Intent:** Proposed.
- **Question:** is the figure a normalized annualization or the exact scheduled cost in a stated year, and how are daily and weekly cadences handled?
- **Evidence:** the client annualizes year, month, quarter and week; a daily cadence falls through to one installment labeled yearly (F11).

### DEC-011: Cross-holding reinvestment neutrality
- **Intent:** Proposed.
- **Question:** must withdrawals that are reinvested into another holding be matched and treated as neutral to external funding?
- **Evidence:** retained income is separated from external receipts, but redemption/reinvestment chains are not matched; the wealth bridge calls this a history limitation (C13).

### DEC-012: Goal currency and reservation semantics
- **Intent:** Proposed.
- **Question:** is a goal single-currency by assumption, and does Savings progress reserve investment value or only record linked funding?
- **Evidence:** the goal model has no currency field; progress is the sum of linked transaction deltas (C27).

### DEC-013: Normative status of visualization standards
- **Intent:** Proposed.
- **Question:** is the standard normative, and which acceptance checks (responsive, keyboard, touch, light/dark) are required for the next release?
- **Evidence:** the standard calls itself proposed while repository instructions require compliance; responsive coding is documented as deferred (F08, K04).

### DEC-014: Scope of legacy data remediation
- **Intent:** Proposed.
- **Question:** should later work only prevent new inconsistencies, or also audit and correct existing records? Any correction, backfill or reclassification needs explicit approval.
- **Evidence:** legacy closures are not backfilled; legacy signed amounts, if present, are unassessed. No stored data was inspected.

### DEC-015: Classification of existing architectural deviations
- **Intent:** Proposed.
- **Question:** which current deviations from the mandatory flow become approved exceptions, which stay violations to correct, and which are intended compatibility shapes?
- **Evidence:** see the deviation table in [ARCHITECTURE.md](./ARCHITECTURE.md#existing-deviations-and-violations). No deviation is approved today.

### DEC-016: Intent of the expected-event generator
- **Intent:** Proposed.
- **Question:** is automatic generation of expected scheduled events intended (wire, retain or remove)?
- **Evidence:** `generateDueRecurringInvestmentEvents` has a service definition and tests but no production caller was located. See D02 and C24.

## Superseded decisions

None.
