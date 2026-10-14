-- Reverses 0008_package_size.sql. Loses only package sizes written after 0008 was applied.
-- Dropping a column drops its column-level grant with it. Nothing else is touched.
begin;

alter table public.pantry_items
  drop column package_size_text,
  drop column package_size_display_unit,
  drop column package_size_unit,
  drop column package_size_value;

commit;
