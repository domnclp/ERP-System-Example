-- Each admin's own preferences, starting with the colour theme (DES-8):
-- System follows the device, Light and Dark override it. A table of its own,
-- because admin_accounts rows only change with the Users permissions, while
-- every admin may change their own preferences and nobody else's.

create table public.admin_preferences (
  user_id uuid primary key references auth.users (id),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  updated_at timestamptz not null default now()
);

create trigger admin_preferences_touch before update on public.admin_preferences
  for each row execute function public.touch_updated_at();

alter table public.admin_preferences enable row level security;

revoke all on public.admin_preferences from anon;
revoke delete on public.admin_preferences from authenticated;

create policy "view own" on public.admin_preferences for select to authenticated
  using (user_id = auth.uid());
create policy "add own" on public.admin_preferences for insert to authenticated
  with check (user_id = auth.uid());
create policy "change own" on public.admin_preferences for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
