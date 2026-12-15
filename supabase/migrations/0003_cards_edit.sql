-- Let users edit their own cards (bank, card type, last 4) from /cards.
-- Run once in the Supabase SQL editor, after 0002.
-- The checks on public.cards still apply, so an edit can't store more than the last 4 digits.

create policy "users edit own cards"
  on public.cards for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Only these columns can change; user_id, id and created_at stay as they are.
revoke update on public.cards from authenticated;
grant update (issuer, network, last4) on public.cards to authenticated;
