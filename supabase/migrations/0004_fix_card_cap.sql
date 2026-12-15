-- Fix: adding a card failed with "infinite recursion detected in policy for
-- relation cards". The 50-card cap in 0002 counted rows of public.cards from
-- inside a policy on public.cards, which Postgres refuses. The count now runs
-- in a SECURITY DEFINER function, which reads the table without its policies.
-- Run once in the Supabase SQL editor, after 0002 (and 0003 if you have it).

create or replace function public.my_card_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from public.cards where user_id = (select auth.uid());
$$;

revoke execute on function public.my_card_count() from public, anon;
grant execute on function public.my_card_count() to authenticated;

drop policy if exists "users add own cards" on public.cards;

-- At most 50 cards per user (matches MAX_CARDS in lib/cards.ts).
create policy "users add own cards"
  on public.cards for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select public.my_card_count()) < 50
  );
