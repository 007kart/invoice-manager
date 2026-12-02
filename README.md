# Ledgerly: invoices and expenses for small companies

A multi-tenant SaaS app. Each company signs up for its own workspace, invites an accountant, and then creates invoices (with PDF export), tracks expenses through an approval workflow, and reads a monthly report.

![Dashboard](docs/screenshots/dashboard.png)

| | |
| --- | --- |
| ![Invoice](docs/screenshots/invoice-detail.png) | ![Invoice PDF](docs/screenshots/invoice-pdf.png) |
| ![New invoice](docs/screenshots/new-invoice.png) | ![Expense approvals](docs/screenshots/expenses.png) |

[Sample invoice PDF](docs/sample-invoice.pdf) · [Architecture notes](docs/ARCHITECTURE.md)

## What it does

- **Workspaces.** Registering creates a company and its first admin. Everything a company stores is private to it.
- **Roles.** *Admin* and *accountant*. Both create customers and invoices and submit expenses. Only admins approve expenses, void invoices, manage the team and change company settings.
- **Invoices.** Draft, sent, paid or void. Line items with per-line tax, live totals while typing, due dates, notes. Numbers like `BW-0001` are assigned when an invoice is sent and never skip. Sent invoices are locked. The PDF download is generated on the server.
- **Expenses.** An accountant submits an expense and an admin approves or rejects it (a rejection needs a note). The submitter sees the note, fixes the expense and resubmits. Nobody approves their own expense, and approved expenses are locked.
- **Monthly report.** Revenue, expenses, net and money collected for any month, a 12-month chart (with a table version of the same numbers), expenses by category, what customers still owe and what is overdue, and a recent activity feed.
- **Accounts.** Sign-in lockout after five failed attempts in 15 minutes, hashed passwords, and an admin screen to add and remove team members.

## Try it

With `DEMO_MODE=true` the login page has one-click buttons for an admin, an accountant and an admin of a second company (to see that the two can't see each other's data). Or sign in as `priya@brightworks.example` with `demo-password-123`.

## Stack

Next.js 16 (App Router, Server Actions) · React 19 · JavaScript · PostgreSQL · Drizzle ORM · Zod · `jose` (signed session cookie) · `pdf-lib` · Tailwind CSS 4 · Vitest + Testing Library · Playwright · GitHub Actions.

## Run it locally

You need Node 20.9 or newer and PostgreSQL.

```bash
npm install
cp .env.example .env        # set DATABASE_URL and a random SESSION_SECRET
createdb invoice_manager
npm run db:migrate
npm run db:seed             # optional: demo companies with a year of data
npm run dev                 # http://localhost:3000
```

Set `DEMO_MODE=true` in `.env` to get the one-click demo buttons.

## Tests

| Command | What it covers |
| --- | --- |
| `npm test` | Unit and component tests (109): money maths, dates, status rules, validation, chart scaling, PDF output, the invoice form. No database needed. |
| `npm run test:integration` | Service layer against a real Postgres (55): tenant isolation, invoice numbering, concurrent sends, expense approval rules, team and sign-in rules. Uses `TEST_DATABASE_URL` (default `invoice_manager_test`). |
| `npm run test:e2e` | Browser tests in Playwright (16): registering, creating, sending and downloading an invoice, the full expense approval round trip, role restrictions, another company's data returning 404. Uses `E2E_DATABASE_URL` (default `invoice_manager_e2e`) and creates it if needed. |

CI runs lint, all three suites and a production build on every push, with a Postgres service container.

## Decisions worth knowing about

- **Tenant isolation in one place.** Every table has an `org_id`, and every service function takes the acting user's `{ userId, orgId, role }` and filters on it. Another company's record is reported as "not found", not "forbidden", so ids can't be probed. Integration tests try every read and write across two companies.
- **Money is integers.** Amounts are stored as minor units (paise or cents), tax as basis points, and rounded half-up per line, so totals on screen, in the database and in the PDF always agree. Database `CHECK` constraints back this up.
- **Gap-free invoice numbers.** The next number is taken with a single atomic `UPDATE` on the company row at send time, so two people sending at once never get the same number and drafts never use one up.
- **The session cookie holds only a user id.** Role and company are read from the database on every request, so removing a user or changing a role takes effect immediately.
- **Rules live in plain functions.** `src/lib/workflow.js` and `permissions.js` decide what is allowed. The UI uses them to hide controls, and the services use them to enforce the same rules.

## Project layout

```
src/app/            pages, route handlers (PDF, health), layouts
src/components/     forms, badges, the SVG month chart
src/lib/            pure code: money, dates, validation, workflow, permissions, PDF
src/server/         db schema, services (business rules), server actions, auth, seed
drizzle/            generated SQL migrations
tests/              unit, component and integration tests
e2e/                Playwright tests
scripts/            migrate, seed, screenshots
```

## Regenerating the screenshots

With a seeded instance running with `DEMO_MODE=true`: `BASE_URL=http://localhost:3000 node scripts/screenshots.mjs`.
