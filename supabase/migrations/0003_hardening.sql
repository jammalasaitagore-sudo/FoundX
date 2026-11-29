-- =====================================================================
-- FoundX - Migration 0003: security and trigger hardening
-- Run once in Supabase -> SQL Editor. Idempotent: safe to re-run.
--
-- 1. Stops a student from promoting themselves to admin by writing to
--    profiles.role directly (RLS allows a user to update their own row,
--    so the column has to be protected in the database, not only in the API).
-- 2. Stops the view counter from bumping items.updated_at on every page view,
--    which would otherwise make "last edited" meaningless.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Profile privilege guard
-- ---------------------------------------------------------------------
create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() is null for the service_role key used by the Express API, and
  -- that connection is allowed to change anything.
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.email := old.email;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_privileges on public.profiles;
create trigger profiles_guard_privileges
  before update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- ---------------------------------------------------------------------
-- 2. updated_at should reflect content edits, not view counts
-- ---------------------------------------------------------------------
drop trigger if exists items_set_updated_at on public.items;
-- Compare content columns only: a BEFORE trigger's WHEN clause may not
-- reference NEW on a generated column, and search_vector is generated.
create trigger items_set_updated_at
  before update on public.items
  for each row
  when (
    old.title is distinct from new.title
    or old.description is distinct from new.description
    or old.listing_type is distinct from new.listing_type
    or old.status is distinct from new.status
    or old.location is distinct from new.location
    or old.campus_building is distinct from new.campus_building
    or old.event_date is distinct from new.event_date
    or old.image_url is distinct from new.image_url
    or old.contact_info is distinct from new.contact_info
    or old.category_id is distinct from new.category_id
  )
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. Claims: a withdrawn or rejected claim must not block a new one.
--    The API revives the existing row, so the unique constraint stays as is.
--    This index simply makes the "one live claim per student per item" rule
--    explicit and cheap to check.
-- ---------------------------------------------------------------------
create unique index if not exists claims_live_per_user_idx
  on public.claims (item_id, claimant_id)
  where status in ('pending', 'approved');

-- =====================================================================
-- Done. Verify with:
--   select tgname from pg_trigger where tgrelid = 'public.profiles'::regclass;
--   select tgname from pg_trigger where tgrelid = 'public.items'::regclass;
-- =====================================================================
