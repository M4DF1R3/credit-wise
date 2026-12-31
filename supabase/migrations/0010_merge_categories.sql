-- Fewer spending categories: Gas & fuel joins Transportation, now named
-- "Gas & Transportation"; Home & garden,
-- Alcohol and Gifts & donations join Shopping. Moves every saved transaction,
-- the users' own merchant categories and the shared merchant cache, then
-- removes the four old categories. This can't be undone: afterwards nothing
-- records which rows came from which old category.
--
-- Run AFTER deploying the app version that has this file. The older version
-- still saves the old categories, which would fail once they're gone. (The new
-- version already shows old rows under their new category, so there's no rush.)
--
-- Safe to run more than once. Doesn't depend on 0009.

begin;

create temporary table merged_categories (old_id text primary key, new_id text not null) on commit drop;
insert into merged_categories (old_id, new_id) values
  ('gas', 'transportation'),
  ('home', 'shopping'),
  ('alcohol', 'shopping'),
  ('gifts_donations', 'shopping');

update public.transactions t
  set category_id = m.new_id from merged_categories m where t.category_id = m.old_id;
update public.merchant_overrides o
  set category_id = m.new_id from merged_categories m where o.category_id = m.old_id;
update public.merchant_category_cache c
  set category_id = m.new_id from merged_categories m where c.category_id = m.old_id;

delete from public.categories where id in (select old_id from merged_categories);

update public.categories set name = 'Gas & Transportation' where id = 'transportation';

commit;
