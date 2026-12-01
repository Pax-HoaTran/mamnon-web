-- Run once in Supabase SQL Editor. Public data = display names, level, teams, scores only.
create table if not exists public.mamnon_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.mamnon_tournament (
 id text primary key check (id = 'main'),
 state jsonb not null check (jsonb_typeof(state) = 'object'),
 version bigint not null default 0,
 updated_at timestamptz not null default now()
);
insert into public.mamnon_tournament (id, state)
values ('main','{"players":[],"teams":[],"matches":[],"cap15":17,"drawAt":null}')
on conflict do nothing;

-- Bật RLS và cấp quyền cho từng vai trò.
alter table public.mamnon_admins enable row level security;
alter table public.mamnon_tournament enable row level security;
revoke all on public.mamnon_admins from anon, authenticated;
revoke all on public.mamnon_tournament from anon, authenticated;
grant select on public.mamnon_admins to authenticated;
grant select on public.mamnon_tournament to anon, authenticated;
grant update (state, version) on public.mamnon_tournament to authenticated;

-- Người xem đọc công khai. Chỉ UUID trong danh sách BTC được cập nhật giải.
drop policy if exists own_admin on public.mamnon_admins;
create policy own_admin on public.mamnon_admins
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists public_read on public.mamnon_tournament;
create policy public_read on public.mamnon_tournament
  for select to anon, authenticated
  using (true);
drop policy if exists admin_update on public.mamnon_tournament;
create policy admin_update on public.mamnon_tournament
  for update to authenticated
  using (
    exists (
      select 1
      from public.mamnon_admins
      where user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.mamnon_admins
      where user_id = (select auth.uid())
    )
  );

-- Mỗi lần lưu phải tăng đúng một phiên bản; thời điểm cập nhật do database ghi.
create or replace function public.mamnon_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.version <> old.version + 1 then
    raise exception 'Version conflict';
  end if;

  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists mamnon_touch on public.mamnon_tournament;
create trigger mamnon_touch before update on public.mamnon_tournament for each row execute function public.mamnon_touch();
-- After creating an admin in Authentication > Users, run separately:
-- insert into public.mamnon_admins(user_id) values ('YOUR-AUTH-USER-UUID');
