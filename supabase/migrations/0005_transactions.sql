-- Saved transactions, encryption keys and categorization.
-- Run once in the Supabase SQL editor (or with `supabase db push`), after 0001–0004.
--
-- Own rows only, for everyone (admins included): no policy here uses is_admin().
-- Merchant descriptions are stored encrypted by the app (AES-256-GCM with a
-- per-user data key, see lib/crypto.ts). Amounts, dates and category ids are
-- plaintext so spending can be summed in SQL. The raw CSV is never stored.
-- Deleting a user (auth.users) deletes everything below for them.

-- ---------------------------------------------------------------------------
-- Categories: a fixed list, matching lib/categorize/categories.ts.
-- ---------------------------------------------------------------------------
create table public.categories (
  id   text primary key check (id ~ '^[a-z_]{2,30}$'),
  name text not null,
  sort smallint not null
);

alter table public.categories enable row level security;
revoke all on public.categories from anon;

create policy "signed-in users read categories"
  on public.categories for select
  to authenticated
  using (true);

insert into public.categories (id, name, sort) values
  ('groceries', 'Groceries', 1),
  ('dining', 'Restaurants & cafés', 2),
  ('transportation', 'Transportation', 3),
  ('gas', 'Gas & fuel', 4),
  ('travel', 'Travel', 5),
  ('shopping', 'Shopping', 6),
  ('home', 'Home & garden', 7),
  ('entertainment', 'Entertainment', 8),
  ('subscriptions', 'Subscriptions', 9),
  ('utilities', 'Bills & utilities', 10),
  ('health', 'Health & pharmacy', 11),
  ('personal_care', 'Personal care', 12),
  ('education', 'Education', 13),
  ('alcohol', 'Alcohol', 14),
  ('pets', 'Pets', 15),
  ('gifts_donations', 'Gifts & donations', 16),
  ('insurance', 'Insurance', 17),
  ('government', 'Government & taxes', 18),
  ('fees_interest', 'Fees & interest', 19),
  ('other', 'Other', 20);

-- ---------------------------------------------------------------------------
-- Per-user data keys, stored wrapped (encrypted) with the master key, which
-- lives only in the ENCRYPTION_MASTER_KEY environment variable.
-- ---------------------------------------------------------------------------
create table public.user_keys (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dek_ct      text not null,
  dek_iv      text not null,
  dek_tag     text not null,
  kek_version smallint not null default 1,
  created_at  timestamptz not null default now()
);

alter table public.user_keys enable row level security;
revoke all on public.user_keys from anon;

create policy "users read own key"
  on public.user_keys for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "users create own key"
  on public.user_keys for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- No update or delete policy: a key can't be swapped out from under the data
-- it encrypts. It goes away with the user.

-- ---------------------------------------------------------------------------
-- One row per saved statement. Also the upload rate limit: at most 20 saves
-- per user per hour (the insert policy refuses the 21st).
-- ---------------------------------------------------------------------------
create table public.import_batches (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank       text not null check (bank ~ '^[a-z][a-z-]{1,30}$'),
  row_count  integer not null check (row_count between 1 and 5000),
  created_at timestamptz not null default now()
);

create index import_batches_user_created on public.import_batches (user_id, created_at desc);

alter table public.import_batches enable row level security;
revoke all on public.import_batches from anon;

create policy "users read own imports"
  on public.import_batches for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- SECURITY DEFINER: a policy can't query its own table (Postgres reports
-- infinite recursion), so the count runs here, for the calling user only.
create or replace function public.my_recent_import_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from public.import_batches
  where user_id = (select auth.uid()) and created_at > now() - interval '1 hour';
$$;

revoke execute on function public.my_recent_import_count() from public, anon;
grant execute on function public.my_recent_import_count() to authenticated;

create policy "users add own imports, rate limited"
  on public.import_batches for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select public.my_recent_import_count()) < 20
  );

create policy "users delete own imports"
  on public.import_batches for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Transactions.
-- ---------------------------------------------------------------------------
create table public.transactions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Deleting a card deletes its transactions.
  card_id          uuid not null references public.cards (id) on delete cascade,
  import_batch_id  uuid references public.import_batches (id) on delete set null,
  posted_on        date not null,
  -- Positive = spend, negative = payment or refund.
  amount           numeric(12, 2) not null,
  kind             text not null check (kind in ('purchase', 'refund', 'payment', 'fee', 'interest', 'reward')),
  category_id      text references public.categories (id),
  category_source  text not null check (category_source in ('override', 'cache', 'rule', 'ai', 'kind', 'none')),
  -- Keyed hash of the normalized merchant name (no plaintext), for overrides and per-merchant totals.
  merchant_hash    text,
  -- The bank's description, AES-256-GCM with the user's data key (base64).
  description_ct   text not null,
  description_iv   text not null,
  description_tag  text not null,
  -- Keyed hash of date + amount + description (+ repeat count in the file), so
  -- re-uploading an overlapping statement doesn't duplicate rows.
  dedup_hash       text not null,
  created_at       timestamptz not null default now(),
  unique (user_id, dedup_hash)
);

create index transactions_user_posted on public.transactions (user_id, posted_on desc);
create index transactions_user_category on public.transactions (user_id, category_id);
create index transactions_card on public.transactions (card_id);
create index transactions_import on public.transactions (import_batch_id);

alter table public.transactions enable row level security;
revoke all on public.transactions from anon;

create policy "users read own transactions"
  on public.transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- The card must be one of the user's own.
create policy "users add own transactions"
  on public.transactions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.cards c where c.id = transactions.card_id and c.user_id = (select auth.uid()))
  );

create policy "users update own transactions"
  on public.transactions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.cards c where c.id = transactions.card_id and c.user_id = (select auth.uid()))
  );

create policy "users delete own transactions"
  on public.transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- A user's own category for a merchant. Wins over everything else.
-- ---------------------------------------------------------------------------
create table public.merchant_overrides (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  merchant_hash text not null,
  category_id   text not null references public.categories (id),
  updated_at    timestamptz not null default now(),
  primary key (user_id, merchant_hash)
);

alter table public.merchant_overrides enable row level security;
revoke all on public.merchant_overrides from anon;

create policy "users read own overrides"
  on public.merchant_overrides for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "users add own overrides"
  on public.merchant_overrides for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "users change own overrides"
  on public.merchant_overrides for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "users delete own overrides"
  on public.merchant_overrides for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Shared merchant → category cache, so each merchant is sent to the Claude API
-- at most once across all users. Keyed by a keyed hash: no merchant names, no
-- user ids. Only the server (service role) reads or writes it, so users can't
-- poison each other's categories.
-- ---------------------------------------------------------------------------
create table public.merchant_category_cache (
  merchant_hash text primary key,
  category_id   text not null references public.categories (id),
  source        text not null check (source in ('ai', 'admin')),
  created_at    timestamptz not null default now()
);

alter table public.merchant_category_cache enable row level security;
revoke all on public.merchant_category_cache from anon, authenticated;
-- No policies: only the service role (which bypasses RLS) can use it.
