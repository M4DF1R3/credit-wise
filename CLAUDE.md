# Credit Wise

Personal-finance web app: users upload credit card statements (CSV) from Canadian
banks and get a dashboard of spending insights. Data is sensitive financial data —
treat privacy and security as first-class requirements, not polish.

## Current status

- Landing page, Google sign-in (Supabase Auth), protected `/dashboard`, admin-only `/admin`.
- Look: purple theme, light and dark, tokens at the top of `app/globals.css` as `light-dark(light, dark)`, plain CSS. Use a token
  or `light-dark()` for every new colour. Follows the device until the visitor picks with `ThemeToggle.tsx` (`theme` cookie, `lib/theme.ts`). Inter via `next/font`,
  inline icons in `app/components/Icon.tsx` (no icon library). Cards are drawn by `app/components/BankCard.tsx`.
- Page frame for every page in the root layout (`app/components/AppNav.tsx`, trail logic in `lib/breadcrumbs.ts`):
  signed in, a sidebar (a drawer below 960px) and a top bar; signed out, a plain header. Pages should not render their own header.
- Top-bar search (`app/components/TransactionSearch.tsx`) filters the month's loaded transactions in the browser.
  Never put search text in a URL or send it to the server: it's merchant names.
- One-time setup steps (Supabase, Google OAuth, Vercel, granting admin) are in `docs/SETUP.md`.
- `/upload`: a client-side CSV preview (parsed in the browser, nothing uploaded or
  saved yet). Parser registry, a generic config-driven adapter
  (`lib/parsers/generic.ts`) and adapters for RBC, CIBC, TD, Canadian Tire
  Triangle and MBNA.
- Card picker on `/upload` (signed-in users): one list of the user's cards
  ("TD Visa •••• 1234") from `public.cards` (issuer, network, last 4 only; RLS own rows),
  preselected from the CSV's bank + last 4, with "Add a new card". Logic in `lib/cards.ts`.
- `/cards` (signed-in): add, edit and delete cards (server actions in `app/cards/actions.ts`,
  shared form in `app/components/CardForm.tsx`). Migration `0003_cards_edit.sql` allows updates.
- Saving (steps 4–5): "Looks right, save these" on `/upload` calls the `saveStatement` server action
  (`app/upload/actions.ts` → `lib/transactions/save.ts`). Schema in `supabase/migrations/0005_transactions.sql`:
  `transactions`, `user_keys` (wrapped DEKs), `import_batches` (also the 20 saves/hour limit),
  `merchant_overrides`, `merchant_category_cache` (service role only, keyed by HMAC, no merchant text).
  Crypto in `lib/crypto.ts`; categorization in `lib/categorize/` (rules, pipeline, `claude.ts`);
  each row gets a `kind` (purchase, refund, payment, fee, interest, reward) so card payments and
  cash back aren't counted as refunds. Deleting a card deletes its transactions.
- RLS policies must not query their own table (Postgres: "infinite recursion detected in policy");
  count through a `security definer` function instead, as `my_card_count()` and `my_recent_import_count()` do.
- `/dashboard` (`?month=yyyy-mm&card=<id>`, opens on the latest month with data; month/year dropdowns in `DashSelect.tsx` list only periods with transactions on the chosen card, `pickPeriod()` falls back to the nearest earlier one): welcome banner, KPI tiles,
  12-month spend line, the user's cards, recent transactions, spending breakdown ring, top merchants, recurring charges and that month's transactions
  (with a Card column in the All cards view). KPI tiles: month spend, daily average, recurring, year to date.
  Numbers come from `lib/insights/dashboard.ts` (pure, tested); rows are loaded and decrypted, a calendar year at a time, in
  `lib/transactions/insights.ts`. "Spend" = purchases + fees + interest − refunds; payments and cash
  back are excluded. Recurring charges = merchants in the Subscriptions category charged in the
  last 45 days (add/remove one by changing a transaction's category). Charts are plain SVG with CSS hover (no chart library): `SpendChart.tsx`
  (geometry in `lib/insights/curve.ts`, tested) and `SpendingBreakdown.tsx`.
- Switching month, year, view or card on the dashboard makes no request (target: under 100 ms). `page.tsx` sends only the calendar
  years the opened view needs, plus a small list of which months have data; the client component `Dashboard.tsx` holds those rows and works out every view
  from the address (`lib/insights/view.ts`, pure, tested). `useTransactions.ts` then fetches the neighbouring years in the background from
  `/dashboard/rows?year=yyyy` (`yearsToPreload`), and any other year only when someone opens it. Decrypted rows stay in memory: never put them in browser storage.
  Link within the dashboard with `DashLink` or `navigateInPlace()` (`navigate.tsx`), which change the address with `history.pushState`; a plain `Link` goes back to the server.
  A saved edit is applied to the rows in the browser through `useTransactionEdits()` (`app/components/transactionEdits.ts`), so every view follows.
  Use the month names in `app/dashboard/format.ts`, not `Intl`: server and browser can spell them differently.
- Yearly view: `/dashboard?view=year&year=yyyy&card=<id>` (Month | Year switch in `app/dashboard/ViewSwitch.tsx`,
  URLs in `app/dashboard/links.ts`). `YearView.tsx` uses the year and the one before: KPI tiles, a 2026-vs-2025 monthly line, category table with change, by card, how the total adds up,
  top merchants. Numbers from `lib/insights/year.ts` (pure, tested). A year still in progress is counted to its
  latest transaction and compared with last year over the same dates.
- Changing a category: the picker in `app/components/TransactionTable.tsx` (dashboard and the upload
  result) calls `changeCategory` (`app/transactions/actions.ts` → `lib/transactions/recategorize.ts`).
  It upserts the user's `merchant_overrides` row and moves every saved purchase/refund from that
  merchant; future uploads pick the override up as step 1 of the pipeline. Payments, cash back,
  fees and interest keep fixed labels.
- Notes: each transaction can carry a private note ("Add note" in `TransactionTable`), encrypted with the
  user's DEK in `note_ct/iv/tag` (migration `0007_transaction_notes.sql`); `changeNote` → `lib/transactions/notes.ts`.
  Uncategorized pickers get a yellow border.
- Categories: `lib/categorize/categories.ts` + rows in `public.categories` (new ones need a migration first, e.g. `0008_clothes_category.sql` for Clothes; FK on `transactions.category_id`).
  To retire one, add it to `MERGED_CATEGORIES` (saved rows are read as the category that took over) and write a migration that moves the rows and
  deletes it, run after the deploy (`0010_merge_categories.sql`: gas → transportation; home, alcohol, gifts → shopping).
- Deleting a transaction: "Delete" → inline "Delete? Yes / No" in `TransactionTable` (dashboard and upload result)
  calls `deleteTransaction` (RLS own rows). Re-uploading a statement that contains it brings it back (dedup hash is gone).
- Net worth: `/net-worth` (tiles, chart, accounts) and `/net-worth/[id]` (update balance, upload a CSV, edit, delete), plus a one-line
  link on the dashboard (`NetWorthStrip.tsx`, hidden without accounts). Migration `0009_net_worth.sql`: `accounts`, `account_balances`,
  `account_transactions`; names, balances and descriptions are encrypted. An account's value = its latest saved balance (which counts its own
  day) + the transactions after it (`lib/networth/compute.ts`, pure, tested; reads/writes in `store.ts`). Tracking starts at the first balance.
  - Credit card debt is deliberately **not** counted: a card bill lowers net worth when the payment leaves the bank account.
  - Only chequing and savings take CSVs. Investments are one typed value each until the stock portfolio viewer exists. CAD only.
  - Bank account adapters are in `lib/parsers/accounts/` with their own registry, because TD uses one layout for cards and chequing. They
    reuse `defineCsvAdapter` (positive = money out); `parseAccountStatement` flips it, so `account_transactions.amount` is positive = money **in**.
    Wealthsimple files have no running balance, so their value comes only from the set balance and later transactions.
  - If any account can't be read, show an error, never a partial total.
- See "Build order" below for what comes next.

## Stack

- **Framework:** Next.js (App Router) + TypeScript, deployed on **Vercel** (free tier,
  `*.vercel.app` subdomain for now; custom domain later).
- **Auth:** Google sign-in only, via **Supabase Auth** (Google provider). No passwords.
- **Database:** **Supabase Postgres**, Canada region if available.
  **Row-Level Security on every table** — a user can only ever read/write their own rows.
  New tables also need explicit `grant`s to `authenticated` (Supabase no longer adds them).
- **Charts:** Recharts (or Tremor) for the dashboard.
- **Categorization:** Anthropic Claude API (`claude-haiku-5-5`), server-side only.
- **Package manager:** npm.

## Auth and roles

- Supabase clients: `lib/supabase/client.ts` (browser), `lib/supabase/server.ts` (server-only),
  `lib/supabase/proxy.ts` + root `proxy.ts` (Next 16's middleware) refresh the session and
  redirect signed-out users away from `/dashboard`, `/cards`, `/net-worth` and `/admin`.
- Always identify users with `supabase.auth.getClaims()` (verified), never `getSession()` on the server.
- Roles live in `public.user_roles` (`user` | `admin`, see `supabase/migrations/`). New users get
  `user` via trigger. Roles change only via SQL editor / service role — no write policies.
- Use `requireUser()` / `requireAdmin()` from `lib/auth.ts` in pages. Admin pages 404 for non-admins.
- **Admins never get access to other users' financial data.** Financial-table RLS is
  own-rows-only for everyone; `public.is_admin()` is for app-management tables only.

## Security rules (non-negotiable)

1. **Never store raw CSV files.** Parse in memory, save normalized transactions,
   discard the file.
2. **App-level encryption** on top of Supabase's disk encryption:
   - Envelope encryption: each user has a random data key (DEK); the DEK is stored
     encrypted with a master key (KEK) held in an environment variable
     (`ENCRYPTION_MASTER_KEY`), never in the database.
   - AES-256-GCM via Node's `crypto`. Store `iv` + `authTag` with each ciphertext.
   - Encrypt: merchant descriptions, notes, any free text. Amounts, dates and
     category IDs stay plaintext so aggregation works in SQL.
3. **Secrets live only in env vars** (`.env.local` locally, Vercel project settings
   in prod). Never import a secret into client components. `ANTHROPIC_API_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` and `ENCRYPTION_MASTER_KEY` are server-only.
4. **Never ask for bank login credentials.** CSV upload only.
5. Users can **delete their account and all their data** (PIPEDA expectation).
6. Validate and size-limit uploads; rate-limit upload and categorization routes.

## CSV ingestion

- One **adapter per bank** in `lib/parsers/<bank>.ts`, normally a
  `defineCsvAdapter({...})` config (see `generic.ts`); headerless exports are supported (RBC, TD, BMO, Scotiabank,
  CIBC, Amex Canada, Tangerine, Desjardins, National Bank, …).
- Each adapter exports `detect(headers, sampleRows): boolean` and
  `parse(rows): Transaction[]`. A registry picks the adapter by header detection.
- Normalize to:
  ```ts
  type Transaction = {
    date: string;          // ISO yyyy-mm-dd
    amount: number;        // positive = spend, negative = payment/refund
    description: string;   // raw merchant text (encrypted at rest)
    bank: string;
    cardLast4?: string;
  };
  ```
- Watch for: varied date formats, sign conventions, separate debit/credit columns,
  French text and file encodings (UTF-8 vs Windows-1252), header/footer junk rows.
- **Dedup** with a hash of `date + amount + normalized description` per user, so
  overlapping statements can be re-uploaded safely.
- Show a **preview** of parsed rows for the user to confirm before saving.
- Every adapter gets unit tests with a small anonymized sample CSV in
  `lib/parsers/__fixtures__/`. Never commit real statements.

## Categorization pipeline

Resolve each transaction's category in this order, stopping at the first hit:

1. User's own override for this merchant
2. Cached `merchant → category` mapping (global or per user)
3. Keyword rules (e.g. `TIM HORTONS` → Dining)
4. Claude API — only for what's still unknown

Claude API rules:
- Send **only unique merchant description strings** — no dates, amounts, card
  numbers or user identifiers.
- Batch 50–100 merchants per request, with the fixed category list in the prompt;
  use tool use / structured output to get JSON back.
- Cache every result so each merchant is sent at most once.
- Server-side only (route handler or server action).
- Privacy notice must tell users merchant names are sent to Anthropic for
  categorization.

## Dashboard insights (planned)

Monthly spend, spend by category, top merchants, month-over-month change,
recurring subscription detection.

## Build order

1. ✅ Project skeleton + landing page
2. ✅ Google sign-in (Supabase) + empty authenticated dashboard + roles (Vercel deploy: see docs/SETUP.md)
3. ✅ Upload page + first bank adapter (with tests)
4. ✅ Database schema, RLS policies, encryption helpers (`lib/crypto.ts`)
5. ✅ Categorization pipeline + Claude API integration, with user category overrides
6. ✅ Dashboard charts (overview grid)
7. Remaining bank adapters
8. Account + data deletion, privacy page

## Conventions

- TypeScript strict mode. No `any` without a comment explaining why.
- Server-only modules import `"server-only"` so they can't leak into the client bundle
  (Vitest aliases it to `test/server-only-stub.ts`, so they can still be unit tested).
- Keep parsing, crypto and categorization as pure functions in `lib/` with unit tests.
- Commands: `npm run dev`, `npm run build`, `npm run lint`, `npm test` (Vitest).
