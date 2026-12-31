# My Financial — Data Visualization Standards

Status: proposed repository standard, based on agreed product direction. MUST denotes required behavior; SHOULD denotes a default that may be changed with a documented rationale. Module mappings are design defaults, not schema contracts.

## Product scope
MUST preserve aggregate personal wealth monitoring, historical onboarding, manual valuations and manual contribution confirmation. Reuse existing architecture and theme. No live market tracking, units/NAV, mandatory daily expense capture, or new navigation modules. Goals remain separate.

## Chart selection
| Financial question / data | Preferred visualization | Rule |
|---|---|---|
| Single current value | KPI | Show scope and amount |
| Balance changes over time | Line | Chronological observations; distinguish estimates |
| Accumulated wealth | Area or line | Subtle fill; zero baseline for area |
| Compare categories | Horizontal bar | Common zero baseline; exact amounts |
| Compare period flows | Vertical bar | Sum confirmed flows per period |
| Parts of a total | Donut | Nonnegative additive parts; preferably 2–6; total and percentages |
| Compare related series | Grouped bar | Common unit and scale; preferably 2–3 series |
| Composition by period | Stacked bar | Mutually exclusive additive components |
| Opening-to-closing bridge | Waterfall | All movements reconcile to closing |
| Signed performance | Diverging bar | Common zero axis; explicit signs |
| Actual versus target | Progress bar | Actual, target, percent; show overachievement |
| Scheduled payment states | Segmented progress | Paid, overdue, upcoming reconcile to schedule |
| Dated future events | Timeline or stacked bars | Expected versus actual clearly labeled |
| Exact records and actions | Data grid | Search, sort, filters, appropriate CRUD |
| Compact trend | Sparkline | Only with sufficient valid historical observations |

Avoid 3D, radar, gauges, candlesticks, decorative sparklines and dual axes by default. Other chart types require a distinct business question and justification.

## Financial integrity (mandatory)
- Use shared financial services; equivalent metrics MUST reconcile across screens.
- Balances are point-in-time stocks: use latest valid as-of value, never sum snapshots over time. Flows are period sums. Cumulative flows are running totals.
- Zero is valid; missing, failed, estimated, stale and observed values are distinct. Do not fabricate history or interpolate missing observations as fact. Carry-forward values must be labeled estimated/stale when applicable.
- Show invested capital and monetary P/L with simple return where relevant. P/L = current value + eligible receipts - contributed capital, with complete history and consistent scope. Return = P/L / contributed capital; unavailable for zero or unknown denominator. Include closed investments in lifetime performance, not current allocation. Savings-linked insurance requires appropriate premium-based treatment.
- Since-onboarding P/L = current value + subsequent receipts - opening wealth - subsequent contributions. Later onboarding introduces tracked wealth, not gains. Internal reinvestment is not new external capital. Do not double count retained income or valuation changes.
- Wealth Growth Breakdown additionally separates newly onboarded wealth: closing wealth = opening wealth + newly onboarded wealth + contributions - receipts + period P/L. Its recorded-history baseline is first-onboarding-day closing wealth in UTC; later historical onboarding adds wealth at its entry date, not original principal or a later observation. Growth = closing - opening - newly onboarded, and its percentage uses positive opening wealth, not a return denominator. Show partial coverage and estimated endpoints/P/L explicitly; unsupported endpoints or flows remain unavailable. Use signed funding/P/L instead of percentage attribution whenever either component is negative or their combined amount is not positive.
- Scheduled contributions and expected receipts do not affect actual balances. Deduplicate maturity and benefit events. Do not count insurance coverage as wealth. Separate protection premiums from invested capital.
- Do not classify investment withdrawals as ordinary income or contributions as consumption expenses. Respect external funding and internal transfers. Do not aggregate currencies without valid conversion.
- Do not calculate historical cash/wealth, plan completion or projections without adequate supporting data; show unavailable or partial coverage instead.

### Accounting Treatment

Investment detail and performance history use the calculation engine with or without `valuationMode=portfolio`. P/L and percentage may be null; tooltips show unavailable context with shared muted colors. Missing valuation evidence produces an explicit history-read error instead of fabricated points. Default detail consumers use server-provided gross capital, P/L and return; they do not recompute performance from stored net capital.

Asset-type, category and retirement group P/L comes from each holding's engine result, including actual receipts. If any included holding lacks performance evidence, group P/L and return remain unavailable, not a partial sum or a current-value-minus-capital estimate. Known zero P/L remains zero; zero contributed capital has an unavailable percentage. Category/holding drill-down and Retirement Wealth retain known value and capital while displaying unavailable performance with neutral styling.

The engine-backed Investments APIs and main Dashboard estimate ordinary (`INVESTMENT`) holdings without snapshots as `MAX(0, capital + opening retained income + subsequent retained income - actual receipts)`. Widget KPI, performance, growth and onboarding bridge values, grid rows, detail/history and recorded main Dashboard investment wealth use that same rule. Retained income is not contributed capital or an external receipt. Savings-linked insurance retains the funding-only fallback. Incomplete current valuation evidence is reported as an API error rather than zero; unsupported recorded wealth history remains unavailable.

| Treatment | Funding and actual receipts | Current wealth | P/L |
|---|---|---|---|
| `INVESTMENT` | Include | Include known observed or estimated value | Calculate with sufficient evidence |
| `INSURANCE_SAVINGS`, valued | Include | Include recorded policy value, including zero | Calculate with sufficient capital/settlement evidence |
| `INSURANCE_SAVINGS`, no snapshot | Include | Investments-only runtime funding estimate | Calculate with sufficient capital/settlement evidence |
| `PROTECTION_EXPENSE` | Insurance widget only | Exclude | Exclude |

The Investments workspace, detail/history and main Dashboard financial analytics use `InvestmentCalculationEngine` with valid latest snapshots, including zero, for every non-protection holding. Without a snapshot, ordinary estimates equal `MAX(0, contributions + opening retained income + subsequent retained income - actual withdrawals - actual benefit receipts)`; savings-insurance estimates remain funding-only. Settled holdings have zero remaining value. Label estimates explicitly; they are not observed market or guaranteed surrender values. Do not include expected benefits, coverage or future/unconfirmed activity. Prisma-backed and mock derived-value synchronization use the same engine during subsequent writes; recorded snapshots are unchanged and no bulk correction is performed. Missing capital/settlement evidence makes P/L unavailable. Incomplete current valuation evidence produces an explicit API error; unsupported recorded wealth endpoints remain gaps. Charts MUST preserve genuine nulls and MUST NOT shade unknown performance as gains or losses. Expected benefits remain outlook data, not actual receipts.

## Presentation and interaction
- Use existing theme tokens; no hardcoded new palette. Reserve gain/loss semantics for actual performance, not capital movements. Signed transaction-grid credits/debits may reuse the standard income/expense success/error colors to indicate cash direction, never as a P/L claim. Use signs, labels and accessible contrast in addition to color.
- All charts across all features MUST derive multi-category/series colors from shared helpers or palettes in `client/src/colors.ts`. Use `getStableSeriesColorMap` for categorical series without financial semantics; do not define feature-local palettes or generate colors inside chart components. Match legend and plot colors by stable series key rather than display label. Retain dedicated shared semantic colors for gains/losses, funding/current value and status, and theme colors for neutral text, axes and gridlines. This requirement covers existing and future charts; adopting the rule is not verification that every existing chart complies.
- Chart colors MUST consider the active app theme and remain readable against their surfaces in both light and dark modes. Verify series, fills, labels, legends, axes and tooltips in both modes. Put required mode-specific series adjustments in shared color helpers or palettes rather than chart-local overrides; preserve series identity and financial semantics. Shared chart-tooltip colors may retain their intentionally opaque surface in both modes when contrast is adequate.
- Use Indian currency formatting where applicable, consistent rounding and explicit units. Compact labels may use L/Cr; tooltips and grids should provide exact amounts. Label period, scope, valuation basis and projection status.
- Chart value tooltips use shared `CHART_TOOLTIP_COLORS` for their opaque surface, border, title, series values and muted context, including Financial Wealth Progression. Keep card-info tooltip styling separate; preserve keyboard and touch access and constrain tooltip width to the viewport.
- Use zero baselines for bars and filled areas; chronological axes and truthful time spacing. No misleading smoothing. Use accessible labels, keyboard interactions, text alternatives and touch-friendly tooltips.
- Charts MUST fit their container's available width without forced minimum widths or horizontal scrolling. Follow the Portfolio Growth X-axis pattern: retain the first and last labels and selectively skip intermediate labels according to the available width, without dropping data points. Prevent label overlap and clipping; preserve exact period/value access through accessible tooltips and existing drill-down interactions.
- Charts MUST use the available card content width and remaining height after headers, controls, legends and axis labels. Avoid fixed plot sizes or excessive padding that leave substantial unused card space. Preserve readable labels and truthful scales across desktop and mobile layouts; do not change shared card heights merely to enlarge a chart.
- Essential information visible without clicks. Prefer inline category expansion and master-detail historical charts; preserve context and existing drill-down functionality. Use local period selectors, not global date filters on Dashboard or Investments.
- Use responsive 12-column grid: col-3 KPIs, col-4 compact analytics, col-6 major charts, col-8 complex operational widgets, col-12 detailed grids. Adjust spans to content and viewport; stack on narrow screens. SectionCard's optional `height` defaults to 480px with a fixed header and internal content scrolling; `height="auto"` preserves natural layout. The current rollout uses the default for Investments workspace widgets and the Dashboard's wealth/accounts row. The Dashboard's cash/movement/goals and recent-transactions/retirement/quick-actions rows use a shared configurable 380px height with SectionCard-owned internal scrolling; both lower rows use a desktop 4:4:4 split. Other existing consumers explicitly use `auto`, and compact KPIs retain their own sizing. Dashboard responsive coding remains deferred. Avoid extending equal heights elsewhere without a workflow requirement, and avoid redundant widgets.
- Preserve direct contribution/premium actions and grid CRUD; reuse existing forms. No automatic deductions. Show meaningful empty, loading and error states.

## Module defaults

Investments color rollout is scoped to the charts/widgets rendered by `Investments.tsx` and `InvestmentsDashboardView.tsx`. Allocation, insurance coverage and expected-receipt categories use shared stable-key colors with active-mode lightness; category identity does not change when filtering or switching theme. Portfolio value/funding retain shared financial series colors with centralized dark-mode variants. Wealth Growth remains neutral because it includes funding; only investment P/L uses gain/loss colors. Its waterfall, insurance coverage and annual outlook value tooltips use opaque shared tooltip tokens, viewport-constrained widths and focus/touch access. This rollout is not certification of other screens or visual/browser acceptance.

Wealth Growth Breakdown's waterfall distinguishes opening wealth, newly onboarded wealth and receipts with shared stable-key categorical colors; funding and current wealth use the shared investment series colors. The funding attribution segment matches the funding bar. Aggregate wealth growth remains neutral, and P/L alone retains gain/loss semantics.

Portfolio Growth uses a non-scrolling content layout within the default card height: keep the legend and monthly back control visible and size the plot to the remaining width and height. Do not use a width-driven SVG aspect ratio that can overflow the card on wide screens.

Dashboard fourth-row sizing override: Recent Transactions, Retirement Wealth and Quick Actions use SectionCard's default 480px height with internal scrolling. Only the cash/movement/goals row retains the shared configurable 380px height.

Main Dashboard financial analytics are served by `GET /api/dashboard`: top-level `financialPosition` feeds the KPI strip, and exactly six response nodes feed `financialWealthProgression`, `cashAvailabilityOutlook`, `retirementWealth`, `financialMovementSummary`, `accountOverview` and `goalsOverview`, with no aliases. Movement periods are precomputed server-side and selected locally; account distributions and goal progress consume server projections rather than client financial calculations. Wealth lines use shared stable series-key colors with the active theme; Retirement uses the shared mode-aware current-value color. Mouse tooltips follow the cursor while keyboard/touch tooltips use the focused point. Card sizing, Recent Transactions and Quick Actions are unchanged. Browser contrast, layout and interaction acceptance remains separate from static implementation review.

| Module / widget | Visualization |
|---|---|
| Dashboard wealth, cash, investment value, P/L | KPIs |
| Dashboard overall wealth progression | Line/area, only if reliable history |
| Dashboard investment snapshot | Allocation + invested/value/P/L comparison |
| Dashboard accounts | Compact list or bars |
| Dashboard cash flow | Compact metrics or period bars; spending categories lower priority |
| Dashboard goals / attention / recent transactions | Progress / actionable list / compact grid |
| Investments portfolio growth | Value and funding baseline lines/area |
| Investments asset performance | Donut + expandable category grid with monetary P/L |
| Investments assets | Full-width CRUD grid |
| Investments upcoming contributions | Segmented progress + actionable grid |
| Investments insurance position | Coverage KPIs + premium distribution |
| Investments capital deployment | Annual bars with monthly master-detail |
| Investments wealth growth breakdown | Waterfall |
| Investments maturity and benefit outlook | Annual stacked bars; contextual receipt action |
| Investments valuation health | Compact actionable indicator |
| Transactions | Period KPIs, optional grouped bars, records grid |
| Goals (pending separate review) | Progress bars; historical lines; projections only after approval |

Transactions server reporting provides four cash KPIs, an as-of balance line dataset, grouped period inflows/outflows and two classified movement distributions. Account/Period scope is separate from the paginated grid; reporting totals must never be reconstructed from grid pages. Missing balances and mixed-currency totals remain null with explicit context. The first balance point is a before-start opening value; remaining points are period closings. The client presents the requested eight containers: four cash KPIs, two half-width trend cards, the full-width records grid and the full-width movement breakdown. The reporting widgets share one scope-only reporting request, independent of grid filtering/sorting/pagination. They render the server's balance points, flow buckets, net cash movement and movement percentages without financial re-aggregation. Nulls remain gaps/unavailable states and mixed currencies are never combined. Cash series use centralized mode-aware financial colors, not gain/loss coloring; chart tooltips use shared opaque tokens with exact amounts and viewport constraints. Light-mode charts were inspected in the authenticated browser. Complete responsive, dark-mode, keyboard/touch and financial reconciliation acceptance is not certified by the production build or editor diagnostics.

## Acceptance checklist

The Transactions grid combines balance and movement in one Balance After column rather than separate Amount, Debit or Credit columns. Balances use neutral primary text; smaller signed credit/debit sublabels reuse the existing theme `success.main` (green) and `error.main` (red), with no new helper or palette. The original amount remains available in transaction details and the API. Internal transfers show both named account balances and their corresponding account-level movements without implying external cash flow. Missing movements/balances remain unavailable, not zero. Ordinary rows stay compact; transfer rows expand only enough to fit both account blocks.

- [ ] Financial question and chart choice documented; no redundant widget.
- [ ] Source, scope, time grain, units and aggregation verified against existing code.
- [ ] Zero, missing, stale, estimated, expected and error states tested.
- [ ] Closed loss, historical onboarding, internal reinvestment, withdrawal and benefit cases reconcile where relevant.
- [ ] Actual versus planned amounts and currency treatment correct.
- [ ] Labels, signs, tooltips, keyboard access and contrast verified.
- [ ] Responsive layout and existing actions/drill-down verified.
- [ ] Chart fills available card content space; X-axis labels fit without overlap, clipping or horizontal scrolling, with endpoint labels and all data points preserved.
- [ ] Existing theme, components and services reused; no unnecessary model or dependency changes.
- [ ] Tests executed only with explicit user authorization and results reported; otherwise disclose that tests were not run. Unresolved data gaps disclosed.
