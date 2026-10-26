-- Rollback for 0011_shopping_add_requests.sql, in one transaction.
-- Reverses: shopping_add_requests (its policies go with it). Replay protection for past keys is
-- lost; shopping lists are untouched.
begin;
drop table public.shopping_add_requests;
commit;
