-- A user's credit cards, for the upload page's card picker.
-- Run once in the Supabase SQL editor (or with `supabase db push`), after 0001.
--
-- Only the issuer, the network and the LAST 4 DIGITS are stored: never a full
-- card number. Own rows only, for everyone (admins included).

create table public.cards (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  issuer     text not null check (issuer ~ '^[a-z][a-z-]{1,30}$'),
  network    text not null check (network in ('visa', 'mastercard', 'amex')),
  last4      text not null check (last4 ~ '^[0-9]{4}$'),
  created_at timestamptz not null default now(),
  unique (user_id, issuer, last4)
);

alter table public.cards enable row level security;

revoke all on public.cards from anon;

create policy "users read own cards"
  on public.cards for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- At most 50 cards per user (matches MAX_CARDS in lib/cards.ts).
create policy "users add own cards"
  on public.cards for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select count(*) from public.cards c where c.user_id = (select auth.uid())) < 50
  );

create policy "users delete own cards"
  on public.cards for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- No update policy: to change a card, delete it and add it again.
