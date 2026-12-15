-- New spending category: Clothes (clothing, shoes and accessories). Clothing
-- stores used to fall under Shopping; transactions saved before this keep their
-- category until the user changes it (which also updates that merchant).
--
-- Safe to run more than once. Run in the Supabase SQL editor after 0001–0007.

insert into public.categories (id, name, sort)
values ('clothes', 'Clothes', 21)
on conflict (id) do nothing;
