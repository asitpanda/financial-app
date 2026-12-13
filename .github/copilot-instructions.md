# Project Instructions

- Do not run tests or individual test cases while analyzing, editing, generating, or otherwise working on this project unless the user explicitly asks you to run them. This includes test scripts, test runners, and focused test commands. Writing, reading, or discussing tests is allowed; executing them requires explicit user authorization.

## Implementation and documentation

- Start with the [documentation index](../docs/INDEX.md) and consult the relevant [architecture](../docs/ARCHITECTURE.md), [data model and schema](../docs/DATA_MODEL_AND_SCHEMA.md), and feature documentation before implementing changes.
- Verify documentation against the relevant implementation and contracts. Report conflicts or missing data rather than assuming a documented proposal is implemented. Update directly affected documentation when behavior or contracts change.
- Search for existing components, services, hooks, selectors, validation, formatters, and error-handling helpers before adding new logic. Reuse shared behavior instead of duplicating it.
- Keep feature-specific code within its feature. Extract shared abstractions only when genuinely reusable across features; do not introduce unnecessary wrappers or configuration.

## Client implementation

- Derive all UI and chart colors from the [shared color definitions](../client/src/colors.ts) and the [app theme](../client/src/theme/createAppTheme.ts). Do not hardcode hex/RGB values, introduce feature-local palettes, or bypass shared colors with literal CSS/Tailwind color utilities. Add genuinely new semantic colors centrally with light and dark mode support.
- Reuse [common UI components](../client/src/components/common/), [dialogs](../client/src/components/dialogs/), and [drawers](../client/src/components/drawers/) before creating new widgets. Extend existing components where appropriate instead of duplicating buttons, fields, cards, tables, or interaction patterns.
- For every new or updated [SectionCard](../client/src/components/common/SectionCard.tsx), always provide explanatory text through the `info` prop, never through `subtitle` or a subtitle-like caption inside the card. Keep meaningful data/status labels and controls visible; move descriptive scope and period explanations into the title-adjacent info tooltip.
- Use theme spacing, typography, and existing layout conventions. Reuse shared [currency](../client/src/utils/currency.ts) and [date](../client/src/utils/date.ts) formatters and respect saved display preferences.
- Keep financial calculations in existing calculation services/selectors, not duplicated in presentation components. Components consume hooks and selectors rather than calling Axios or feature API modules directly.
- Preserve accessible labels, keyboard interactions, responsive layouts, and meaningful loading, empty, error, and disabled states. Reuse existing validation and error-notification patterns.

## Server implementation

- Preserve the architecture: Controller -> Service -> Stable Repository -> Datasource Port -> Prisma/Mock Adapter. Controllers handle HTTP concerns; services own application workflows and depend on stable repositories, never directly on Prisma or mock adapters.
- Reuse existing financial calculation, validation, and domain helpers. Equivalent metrics must use consistent scope and formulas across APIs and client views; do not duplicate business rules in controllers or persistence adapters.
- Select providers through module dependency injection, not provider conditionals inside services. Preserve the same feature-facing shape and behavior contract for mock and database-backed adapters. Report provider limitations explicitly rather than returning misleading success.
- Preserve DTO validation, authentication, user/tenant scoping, and existing API contracts. Use repository-standard exceptions, error normalization, and request-aware logging; do not silently swallow errors or return success-shaped fallbacks.
- Keep related financial writes atomic, including linked events, transactions, balances, and derived values. Reuse existing transaction boundaries and deduplication mechanisms to prevent duplicate cash movements.
- For persistence changes, keep the [Prisma schema](../server/prisma/schema.prisma), applicable [SQL scripts](../server/prisma/sql/), API contracts, and relevant documentation consistent. Do not introduce schema changes merely to fill missing reporting data without approval.

## Financial visualization

For any task creating, changing or reviewing financial charts, KPIs, dashboards, analytical widgets or grids, read [Data visualization standards](../docs/DATA_VISUALIZATION_STANDARDS.md) and follow the [Financial visualization skill](skills/financial-visualization/SKILL.md). Apply the financial integrity and accessibility checks before completing the task. Reuse existing theme, components and calculation services. If required data is missing, report the gap rather than inventing values or introducing unapproved schema changes.