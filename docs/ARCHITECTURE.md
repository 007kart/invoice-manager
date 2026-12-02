# Architecture

Ledgerly is one Next.js app (App Router) in front of one PostgreSQL database. Pages, Server Actions and the PDF route all call the same service layer, so a business rule exists in exactly one place.

```mermaid
flowchart LR
  Browser["Browser"] -->|HTML, Server Actions| Pages["Pages and Server Actions<br/>src/app, src/server/actions"]
  Browser -->|GET| PDF["PDF route<br/>src/app/api/invoices/[id]/pdf"]
  Pages --> Services
  PDF --> Services
  subgraph Services["Service layer (src/server/services)"]
    Invoices["invoices: draft, send, pay, void"]
    Expenses["expenses: submit, review"]
    Reports["reports: monthly figures"]
    Team["users, organization, customers"]
  end
  Invoices --> DB[("PostgreSQL<br/>Drizzle ORM")]
  Expenses --> DB
  Reports --> DB
  Team --> DB
  Rules["Pure rules (src/lib)<br/>money, workflow, permissions, validation"] -. used by .-> Pages
  Rules -. used by .-> Services
```

## Layers

| Layer | Path | Rule |
| --- | --- | --- |
| Pure rules | `src/lib` | No framework or database imports. Money maths, status transitions, who may do what, Zod schemas, chart scaling, PDF drawing. Cheap to unit test, and the UI reuses them to decide which controls to show. |
| Services | `src/server/services` | All business logic and database access. Each function takes a context `{ userId, orgId, role }`, checks the permission, and filters by `orgId`. |
| Entry points | `src/app`, `src/server/actions` | Thin. Parse input with Zod, call a service, turn a `ServiceError` into a form message or an HTTP status. |
| Database | `src/server/db`, `drizzle/` | Drizzle schema and generated SQL migrations applied with `npm run db:migrate`. |

`src/proxy.js` sends signed-out visitors to `/login`, but only as a convenience. Every page and action still loads the user itself, so nothing depends on the proxy for security.

## Multi-tenancy

A company is a row in `organizations`. Every other table carries an `org_id`, and every service query includes it. There is no way to ask a service for a record without the acting user's context.

- A record from another company is reported as **not found**, never as forbidden, so ids can't be used to discover what exists elsewhere.
- Ids that aren't valid UUIDs are also "not found", rather than a database error.
- The session cookie (a signed JWT) holds only the user id. Role and company are loaded from the database on each request, so removing a member or changing a role takes effect at once.
- `tests/integration/tenancy.test.js` builds two companies and tries every read and write from the wrong side.

## Data model

```mermaid
erDiagram
  organizations ||--o{ users : employs
  organizations ||--o{ customers : has
  organizations ||--o{ invoices : issues
  organizations ||--o{ expenses : records
  customers ||--o{ invoices : "billed on"
  invoices ||--|{ invoice_items : contains
  users ||--o{ invoices : creates
  users ||--o{ expenses : submits
  organizations ||--o{ activity_log : logs

  organizations {
    uuid id PK
    text currency
    text invoice_prefix
    int next_invoice_number
  }
  users {
    uuid id PK
    text email UK
    enum role "admin, accountant"
  }
  invoices {
    uuid id PK
    enum status "draft, sent, paid, void"
    int number "null while draft"
    bigint total "minor units"
  }
  invoice_items {
    uuid id PK
    bigint unit_price "minor units"
    int tax_rate_bps "basis points"
  }
  expenses {
    uuid id PK
    enum status "pending, approved, rejected"
    bigint amount "minor units"
  }
```

`login_attempts` (not shown) records failed sign-ins per email for the lockout.

## Invoices

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> sent: send (gets a number)
  sent --> paid: mark paid
  sent --> void: void (admin only)
  draft --> [*]: delete
```

- Only drafts can be edited or deleted. Sending freezes the invoice.
- The number is assigned at send time with one atomic `UPDATE organizations SET next_invoice_number = next_invoice_number + 1 ... RETURNING`, inside the same transaction as the status change. Concurrent sends can't collide, and a draft never uses a number. If the transaction rolls back the number is released with it.
- Overdue is derived (`sent` and past the due date), not stored, so it can't go stale.
- Amounts are integer minor units. Tax is in basis points and rounded half-up per line, so the lines always add up to the stored totals. `CHECK` constraints enforce `total = subtotal + tax` and `due_date >= issue_date`.

## Expenses

```mermaid
stateDiagram-v2
  [*] --> pending: accountant submits
  [*] --> approved: admin submits (auto-approved)
  pending --> approved: admin approves
  pending --> rejected: admin rejects with a note
  rejected --> pending: submitter edits and resubmits
  pending --> [*]: submitter withdraws
```

Nobody approves their own expense. An expense entered by an admin is approved automatically on entry (there is no one above an admin to ask), and its review note says so. Approved expenses can't be edited.

## Reports

`monthlyReport(ctx, month)` returns everything the dashboard shows, computed in SQL:

- **Revenue**: sent and paid invoices by issue month.
- **Collected**: paid invoices by the month they were paid.
- **Expenses**: approved expenses by expense date.
- **Owed and overdue**: as of today, whatever month is on screen.
- **Trend**: the 12 months ending at the chosen month, with empty months filled in.

The chart is SVG drawn on the server and has a table version of the same numbers for screen readers and anyone who prefers it.

## PDF export

`GET /api/invoices/[id]/pdf` loads the invoice through the same service (so the same company check applies), then `renderInvoicePdf` draws it with `pdf-lib`: standard fonts, long descriptions wrapped, and extra pages when the lines don't fit. Text outside Latin-1 is replaced rather than crashing the render.

## Testing strategy

| Level | Tooling | What it is for |
| --- | --- | --- |
| Unit | Vitest | Pure code: money rounding, date handling, status rules, validation, chart scaling, PDF output. |
| Component | Vitest + Testing Library | The invoice form: live totals, adding and removing lines, what is submitted. |
| Integration | Vitest + real Postgres | Services and the database together: tenant isolation, numbering under concurrency, approval rules, constraints. |
| End to end | Playwright | A real browser against a production build with seeded data. |
