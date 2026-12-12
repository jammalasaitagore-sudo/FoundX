-- =====================================================================
-- FoundX - Migration 0004: audit follow-up
-- Run once in Supabase -> SQL Editor. Idempotent.
--
-- 1. Profiles were readable by anyone holding the publishable key, because
--    the select policy had no role restriction. Now a student sees only their
--    own row and administrators see all.
-- 2. The view counter is incremented in one statement, so simultaneous
--    visitors cannot overwrite each other's count.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. profiles: own row, or administrator
-- ---------------------------------------------------------------------
drop policy if exists profiles_select_all on public.profiles;
drop policy if exists profiles_select_own on public.profiles;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.is_admin());

-- The Express API queries with the service_role key, which bypasses RLS, so
-- item lists that embed the owner profile keep working unchanged.

-- ---------------------------------------------------------------------
-- 2. atomic view counter
-- ---------------------------------------------------------------------
create or replace function public.increment_item_views(p_item_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.items
     set views = coalesce(views, 0) + 1
   where id = p_item_id;
$$;

grant execute on function public.increment_item_views(uuid) to anon, authenticated, service_role;

-- =====================================================================
-- Verify:
--   select polname, polroles::regrole[] from pg_policy where polrelid = 'public.profiles'::regclass;
--   select public.increment_item_views('00000000-0000-0000-0000-000000000000');
-- =====================================================================
