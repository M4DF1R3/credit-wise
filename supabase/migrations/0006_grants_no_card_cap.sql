-- Fix: "Save card" failed with a permission error (shown as "You can save up
-- to 50 cards").
--
-- 1. Supabase no longer grants the API roles access to new tables in the
--    public schema automatically. Without a GRANT, every query from the app
--    fails with "permission denied" (42501) before RLS is even checked. This
--    grants each role exactly what its policies allow. RLS still decides
--    which rows: own rows only.
-- 2. The 50-card cap is removed: there's no limit on how many cards a user saves.
--
-- Safe to run more than once. Run in the Supabase SQL editor after 0001–0005.

-- ---------- Cards: no cap ----------

drop policy if exists "users add own cards" on public.cards;
drop function if exists public.my_card_count();

create policy "users add own cards"
  on public.cards for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- ---------- Grants for the signed-in role ----------

grant select on public.user_roles to authenticated;

grant select, insert, delete on public.cards to authenticated;
grant update (issuer, network, last4) on public.cards to authenticated;

grant select on public.categories to authenticated;
grant select, insert on public.user_keys to authenticated;
grant select, insert, delete on public.import_batches to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.merchant_overrides to authenticated;

-- ---------- Grants for the server-side service role ----------
-- Used only by server code (lib/supabase/admin.ts), e.g. the shared merchant
-- category cache, which signed-in users can't read or write.

grant select, insert, update, delete on public.merchant_category_cache to service_role;
