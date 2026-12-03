begin;

create table public.laundry_workspaces (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  revision integer not null check (revision > 0),
  state jsonb not null,
  constraint laundry_workspace_shape check (
    (jsonb_typeof(state) = 'object'
      and jsonb_typeof(state -> 'data') = 'object'
      and state -> 'data' -> 'schemaVersion' = '1'::jsonb
      and jsonb_typeof(state -> 'data' -> 'items') = 'array'
      and jsonb_typeof(state -> 'data' -> 'basketItemIds') = 'array'
      and jsonb_typeof(state -> 'data' -> 'history') = 'array'
      and jsonb_typeof(state -> 'plan') in ('object', 'null'))
    is true
  )
);

alter table public.laundry_workspaces enable row level security;

revoke all on table public.laundry_workspaces from public, anon, authenticated;
grant select, insert on table public.laundry_workspaces to authenticated;
grant update (revision, state) on table public.laundry_workspaces to authenticated;

create policy "Read own laundry workspace"
on public.laundry_workspaces for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Insert own laundry workspace"
on public.laundry_workspaces for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Update own laundry workspace"
on public.laundry_workspaces for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

commit;
