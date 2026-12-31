# My Financial

My Financial is a full-stack personal finance application for bringing everyday money management and long-term financial products into one place.

It helps a user:

- track income, expenses, transfers, and financial accounts;
- organize financial goals and spending categories;
- track investments, policies, contributions, premiums, valuations, and future benefits;
- distinguish cash movement from investment activity and observed valuation;
- view portfolio, expense, cashflow, and net-worth data from a consistent financial model.

The repository contains the React client, NestJS server, Prisma/PostgreSQL persistence layer, mock provider, and technical documentation for the system.

## Project Status

The current repository is an active engineering codebase with a defined client/server architecture. The technical documentation describes the implementation that exists today and the conventions new code should follow.

## Tech Stack

### Client

- React 19 + TypeScript
- TanStack Query
- Zustand
- MUI + Tailwind
- React Hook Form + Zod

### Server

- NestJS + TypeScript
- Prisma ORM
- PostgreSQL
- JWT auth
- Swagger

## Provider Modes

`DB_PROVIDER` supports:

- `mock`: returns data from mock adapters
- `postgres`: uses Prisma adapters against PostgreSQL
- `supabase`: also uses Prisma adapters (database-backed path)

Provider normalization and binding live in server/src/database/db-provider.ts.

## Backend Data Access Pattern

```text
Controller
  -> Service
    -> Stable Repository (<feature>.repository.ts)
      -> DataSource Port (<feature>.datasource.port.ts)
        -> Prisma Adapter (<feature>.prisma.repository.ts)
        -> Mock Adapter (<feature>.mock.repository.ts)
```

Provider selection happens at module DI binding time, not inside services.

## Documentation Map

Start with the [knowledge index](docs/INDEX.md): it is the single entry point and task router.

- [Product scope](docs/PRODUCT_SCOPE.md)
- [Technical architecture](docs/ARCHITECTURE.md)
- [Financial rules and calculation ownership](docs/FINANCIAL_RULES.md)
- [Data model and schema guide](docs/DATA_MODEL_AND_SCHEMA.md)
- [Data visualization standards](docs/DATA_VISUALIZATION_STANDARDS.md)
- [Decisions](docs/DECISIONS.md)
- [Known gaps](docs/KNOWN_GAPS.md)
- [Financial visualization skill](.github/skills/financial-visualization/SKILL.md)
- [Technical diagrams](docs/reference/diagrams/)
- [ER diagram](docs/reference/er-diagrams/INVESTMENT_ER_DIAGRAM.md)

### Recent Schema/Behavior Updates

- `investment_asset_taxonomy` is now user-owned (`userId` FK) and all read/write paths are tenant scoped.
- Recurring investment scheduler model is part of canonical schema (`investment_contribution_plans` + recurring metadata in `investment_events`).
- Baseline schema SQL and alter SQL are both updated in `server/prisma/sql/`.
- Investment cash reporting separates gross contributions, actual receipts and observed valuations. Zero valuations are valid; expected benefits are not cash or wealth. See the [financial rules](docs/FINANCIAL_RULES.md) and [known gaps](docs/KNOWN_GAPS.md#deferred-work-and-deployment-boundaries).
- Investment creation/update and contribution/withdrawal commands use an internal provider-selected financial workflow boundary. Database writes use serializable transactions; mock writes use staged, process-local stores. This does not synchronize data between providers.
- Benefit-driven closures record nullable `closedAt` and `closingBenefitId` evidence. Existing databases require the [closure metadata upgrade](server/prisma/sql/add_investment_closure_metadata.sql); it has been prepared, not applied. See [deployment guidance](docs/DATA_MODEL_AND_SCHEMA.md#investment-closure-evidence).

## Project Structure

```text
my-financial/
  client/
    src/
      features/
      components/
      store/
      api/
  server/
    src/
      auth/
      categories/
      financial-accounts/
      financial-workflows/
      goals/
      transactions/
      investments/
      investment-asset-taxonomy/
      investment-events/
      investment-contribution-plans/
      valuation-snapshots/
      database/
      common/
      domain/
      mockdata/
    prisma/
      schema.prisma
  docs/
    INDEX.md
    PRODUCT_SCOPE.md
    ARCHITECTURE.md
    FINANCIAL_RULES.md
    DATA_MODEL_AND_SCHEMA.md
    DATA_VISUALIZATION_STANDARDS.md
    DECISIONS.md
    KNOWN_GAPS.md
    reference/
      audit/
      diagrams/
      er-diagrams/
```

## Quick Start

### 1) Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 2) Configure environment

Create server `.env`:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/myfinancial"
DB_PROVIDER="mock"
JWT_SECRET="change-me"
JWT_EXPIRES_IN="7d"
PORT=5000
FRONTEND_URL="http://localhost:5173"
```

`FRONTEND_URL` (or `FRONTEND_URLS`) sets the allowed CORS origin; `http://localhost:5173` is Vite's default dev server origin, so adjust it if you configure another port.

The client needs no `.env` for the API: it calls a relative `/api` path (`client/src/api/client.ts`), which the Vite dev server proxies to `http://localhost:5000` (`client/vite.config.ts`).

### 3) Prepare an existing database

For `postgres` or `supabase`, apply the
[closure metadata upgrade](server/prisma/sql/add_investment_closure_metadata.sql)
once before running this schema-dependent server, if the columns are not already
present. Review and authorize database changes separately; startup does not apply
the script. It does not backfill old closure dates or correct historical financial
records. Fresh databases initialized from the current baseline SQL already include
the additions. Mock mode needs no database upgrade.

### 4) Run server and client

Server:

```bash
cd server
npm run prisma:generate
npm run start:dev
```

Client:

```bash
cd client
npm start
```

## Server Scripts

Run these commands from `server/`:

| Script | Description |
| --- | --- |
| `npm run build` | Compile the NestJS server. |
| `npm run test` | Run all unit and API tests once with Vitest. |
| `npm run test:unit` | Run unit tests, excluding controller and API tests. |
| `npm run test:api` | Run controller and API tests. |
| `npm run test:coverage` | Run all tests and generate coverage reports. |
| `npm run test:unit:coverage` | Run unit tests and generate unit coverage reports. |
| `npm run test:api:coverage` | Run controller and API tests and generate API coverage reports. |
| `npm run start` | Start the NestJS server. |
| `npm run start:dev` | Start the server in watch mode. |
| `npm run start:debug` | Start the server in debug and watch mode. |
| `npm run start:prod` | Run the compiled server from `dist/main`. |
| `npm run prisma:generate` | Generate the Prisma client from the schema. |
| `npm run prisma:push` | Push the Prisma schema to the configured database. |
| `npm run prisma:migrate` | Create and apply a Prisma development migration. |
| `npm run prisma:studio` | Open Prisma Studio for the configured database. |
| `npm run lint` | Run ESLint with automatic fixes on matching TypeScript files. |
| `npm run format` | Format source TypeScript files with Prettier. |

## Client Scripts

Run these commands from `client/`:

| Script | Description |
| --- | --- |
| `npm start` | Start the Vite development server. |
| `npm run build` | Build production assets with Vite. |
| `npm test` | Run Vitest; interactive terminals use watch mode. |
| `npm run test:coverage` | Run tests once and generate a coverage report. |
| `npm run type-check` | Run TypeScript checks without emitting files. |

## User Preferences

Settings saves light/dark theme, symbol/code currency display, and date format per
authenticated user. Save applies the server response; Cancel discards the local draft. Login and
session startup load saved preferences, including when a user profile is cached.
The header theme shortcut saves immediately through the same persistence path.
Theme changes apply after successful saves, and failed saves preserve the previous
appearance. Settings and the header share a save lock to prevent overlapping writes.

The upgrade scripts named below are **not present in this checkout** (only `add_investment_closure_metadata.sql` exists; see [known gap F10](docs/KNOWN_GAPS.md#architecture-and-financial-integrity-findings) and [Upgrade script availability](docs/DATA_MODEL_AND_SCHEMA.md#upgrade-script-availability)). Do not assume they have been applied; supply or confirm them before upgrading an existing database.

For an existing PostgreSQL/Supabase database:

1. If currency preferences have not been installed, apply
  `server/prisma/sql/add_user_preferences.sql` once.
2. Apply `server/prisma/sql/add_theme_preferences.sql` once. It adds `themeMode`
  with a light default for existing rows.
3. Apply `server/prisma/sql/add_user_preferences_timestamps.sql` once to add
  creation and last-update timestamps. Existing rows receive the upgrade time;
  their original creation and update times were not recorded.
4. Apply `server/prisma/sql/add_date_format_preferences.sql` once to add
  `dateFormat`, defaulting existing rows to `DD_MM_YYYY` (`DD/MM/YYYY`).
5. Regenerate Prisma bindings with `npm run prisma:generate` in server before
  deploying the updated server.

Fresh databases include all preference fields in `server/prisma/sql/core_schema.sql`
and do not need these upgrade scripts. No upgrade changes monetary records. Mock
mode stores preferences in memory for the server process lifetime, like the other
mock data. Browser `app-theme-mode` values are no longer read or imported; the
anonymous/logged-out theme is light.

Persisted preferences include timezone-aware `createdAt` and `updatedAt` fields;
Prisma maintains `updatedAt` on writes. Direct SQL updates must set it explicitly.
These timestamps are persistence metadata and are not included in preference API responses.

- `GET /api/users/me/preferences` returns resolved preferences.
- `PATCH /api/users/me/preferences` accepts `currencyDisplay` (`symbol` or `code`),
  `themeMode` (`light` or `dark`), and/or `dateFormat`, updates only supplied fields, and returns
  the complete saved object.
- Login/register responses include `preferences`; `/api/auth/me` includes it
  alongside the public profile.

Supported date format values:

| API Value | Display Pattern | Example |
| --- | --- | --- |
| `DD_MM_YYYY` (default) | `DD/MM/YYYY` | `30/10/2026` |
| `MM_DD_YYYY` | `MM/DD/YYYY` | `10/30/2026` |
| `YYYY_MM_DD` | `YYYY-MM-DD` | `2026-10-30` |
| `DD_MMM_YYYY` | `DD MMM YYYY` | `30 Oct 2026` |

Date format applies to full-date displays and MUI date-picker inputs after saving.
English month names, relative labels, and compact month/year chart labels remain
unchanged. Date-only strings are displayed as calendar dates without UTC conversion;
timestamps retain local-time display. API serialization, stored financial dates,
sorting, filters, and recurring schedules are unchanged. This is not a timezone or
language preference.

These preferences change presentation only. They do not choose a default currency,
convert amounts, or add language/region settings. Record currency is retained where
available; currency-less displays keep their existing INR context. Existing
mixed-currency home-dashboard aggregation limitations remain a separate financial
correctness task.

## Runtime Logging And Error Contract

- Request/response logging with `x-request-id` is configured globally.
- Validation errors are flattened with `field` + `details` payload.
- Prisma and HTTP exceptions are normalized by a global exception filter.
- Set `LOG_FORMAT=json` for JSON log output.

## API Docs

Swagger is available at:

- http://localhost:5000/api/docs

## Notes

- `mock` mode must remain non-breaking and shape-compatible with DB-backed modes.
- `postgres` and `supabase` intentionally share the same Prisma-backed adapter path.
