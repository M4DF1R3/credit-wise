-- Net worth: bank accounts, investments, other assets and debts.
-- Run once in the Supabase SQL editor (or with `supabase db push`), after 0001–0008.
--
-- An account's value on a day = its latest saved balance on or before that day,
-- plus every bank transaction after that balance's date.
--
-- Account names, balances and transaction descriptions are encrypted by the app
-- with the user's data key (AES-256-GCM, see lib/crypto.ts). Transaction amounts
-- and dates are plaintext, as in public.transactions. No account numbers and no
-- CSV files are stored. Own rows only, for everyone (admins included).

create table public.accounts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Matches ACCOUNT_KINDS in lib/networth/accounts.ts.
  kind       text not null check (kind in (
    'chequing', 'savings', 'tfsa', 'fhsa', 'rrsp', 'non_registered', 'other_asset', 'debt'
  )),
  name_ct    text not null,
  name_iv    text not null,
  name_tag   text not null,
  created_at timestamptz not null default now()
);

create index accounts_user on public.accounts (user_id);

-- One balance per account per day: what it held (or, for a debt, what was owed)
-- at the end of that day. Saving a second one for the same day replaces it.
create table public.account_balances (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id  uuid not null references public.accounts (id) on delete cascade,
  as_of       date not null,
  balance_ct  text not null,
  balance_iv  text not null,
  balance_tag text not null,
  created_at  timestamptz not null default now(),
  unique (account_id, as_of)
);

create index account_balances_user on public.account_balances (user_id);

create table public.account_transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id      uuid not null references public.accounts (id) on delete cascade,
  posted_on       date not null,
  -- Positive = money in, negative = money out. (The opposite of public.transactions,
  -- where positive = card spending.)
  amount          numeric(12, 2) not null,
  description_ct  text not null,
  description_iv  text not null,
  description_tag text not null,
  -- Keyed hash of account + date + amount + description, so overlapping files don't duplicate rows.
  dedup_hash      text not null,
  created_at      timestamptz not null default now(),
  unique (user_id, dedup_hash)
);

create index account_transactions_account on public.account_transactions (account_id, posted_on desc);

-- ---------- Row-Level Security: own rows, on own accounts ----------

alter table public.accounts enable row level security;
alter table public.account_balances enable row level security;
alter table public.account_transactions enable row level security;
revoke all on public.accounts, public.account_balances, public.account_transactions from anon;

create policy "users read own accounts" on public.accounts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "users add own accounts" on public.accounts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "users update own accounts" on public.accounts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "users delete own accounts" on public.accounts for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "users read own balances" on public.account_balances for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "users add own balances" on public.account_balances for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
  );
create policy "users update own balances" on public.account_balances for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
  );
create policy "users delete own balances" on public.account_balances for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "users read own account transactions" on public.account_transactions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "users add own account transactions" on public.account_transactions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
  );
create policy "users delete own account transactions" on public.account_transactions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------- Grants (Supabase no longer adds them) ----------

grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.account_balances to authenticated;
grant select, insert, delete on public.account_transactions to authenticated;
