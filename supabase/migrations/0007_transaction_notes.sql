-- A private note on each transaction, written by its owner. Free text, so it's
-- encrypted by the app with the user's data key (AES-256-GCM), like the
-- description: only the ciphertext, IV and auth tag are stored. All three are
-- null when there is no note.
--
-- Safe to run more than once. Run in the Supabase SQL editor after 0001–0006.

alter table public.transactions add column if not exists note_ct  text;
alter table public.transactions add column if not exists note_iv  text;
alter table public.transactions add column if not exists note_tag text;

alter table public.transactions drop constraint if exists transactions_note_complete;
alter table public.transactions add constraint transactions_note_complete check (
  (note_ct is null and note_iv is null and note_tag is null)
  or (note_ct is not null and note_iv is not null and note_tag is not null)
);

-- Existing RLS policies already limit reads and updates to the user's own rows.
grant select, update on public.transactions to authenticated;
