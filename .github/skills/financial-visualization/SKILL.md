---
name: financial-visualization
description: Select, implement, modify and review financial charts, KPIs, dashboards, analytical widgets and actionable grids in My Financial. Use for frontend visualization work, financial reporting changes, chart selection, drill-down, responsive layouts and visualization code reviews. Preserve aggregate wealth monitoring, existing financial architecture and theme.
---
# Financial visualization workflow
1. Read `docs/DATA_VISUALIZATION_STANDARDS.md` from the repository root before making changes. If absent, stop and request it; do not invent project standards.
2. Inspect existing components, chart library, theme tokens, calculation services, data contracts and relevant architecture documentation. Reuse them. Do not add dependencies or change schemas without justification and approval.
3. Identify the financial question, metric scope, unit, time grain, source, aggregation and whether values are observed, estimated, expected or missing.
4. Select the simplest approved visualization using the standards. Explain the choice briefly. Prefer existing widgets over duplicates.
5. Implement using existing theme tokens, responsive grid, local period controls and accessible interactions. Preserve CRUD and direct contribution actions. Do not introduce global date filters on Dashboard or Investments.
6. Validate financial reconciliation, zero versus missing values, closed investment history, internal transfers, currency, empty/error states and responsive behavior. Run tests with representative edge cases and existing test tooling only when explicitly authorized by the user; otherwise report that tests were not run.
7. Report changed files, chart rationale, tests run, unresolved data gaps and any proposed model changes. Never claim tests passed unless executed.

Do not add live trading, NAV/unit tracking, daily expense capture requirements or new navigation modules. Do not fabricate historical values. Keep Goals separate; retirement projections require separate approved requirements.
