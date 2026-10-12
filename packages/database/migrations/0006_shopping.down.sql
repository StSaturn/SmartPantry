-- Rollback for 0006_shopping.sql, in one transaction.
-- Reverses: both shopping tables (and all list data). Hardened default privileges are kept.
begin;
drop table public.shopping_list_items;
drop table public.shopping_lists;
commit;
