-- Rollback for 0007_cooking.sql, in one transaction.
-- Reverses: cooking_deductions, cooking_records (their triggers go with them), and the two
-- private trigger functions. The consume and correct events written by cooks stay in the
-- inventory trail, so item history remains valid; the link from a cook to its events is lost.
begin;
drop table public.cooking_deductions;
drop table public.cooking_records;
drop function private.cooking_deductions_guard();
drop function private.cooking_integrity();
commit;
