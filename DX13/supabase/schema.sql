-- AEPPK CMS schema. Run in the Supabase SQL editor; no service_role key is used by the site.

create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  title_kz text not null,
  title_ru text not null,
  title_en text not null,
  excerpt_kz text not null,
  excerpt_ru text not null,
  excerpt_en text not null,
  image_path text not null,
  is_published boolean not null default false,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_allowlist (
  email text primary key,
  created_at timestamptz not null default now()
);

insert into public.admin_allowlist (email)
values ('ansoncincion@gmail.com')
on conflict (email) do nothing;

create table if not exists public.specialties (
  id uuid primary key default gen_random_uuid(),
  name_kz text not null,
  name_ru text not null,
  name_en text not null,
  description_kz text not null default '',
  description_ru text not null default '',
  description_en text not null default '',
  sort_order integer not null default 0 check (sort_order >= 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  text_kz text not null default '',
  text_ru text not null default '',
  text_en text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  file_path text not null unique,
  original_name text not null,
  alt_text text not null default '',
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);

create index if not exists news_published_at_idx
  on public.news (published_at desc) where is_published = true;
create index if not exists news_created_at_idx on public.news (created_at desc);
create index if not exists specialties_published_order_idx
  on public.specialties (sort_order, name_ru) where is_published = true;
create index if not exists specialties_created_at_idx on public.specialties (created_at desc);
create index if not exists media_assets_created_at_idx on public.media_assets (created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  )
  or exists (
    select 1
    from auth.users u
    join public.admin_allowlist a
      on lower(a.email) = lower(u.email)
    where u.id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

grant select on public.news, public.specialties, public.site_settings, public.media_assets to anon, authenticated;
grant insert, update, delete on public.news, public.specialties, public.site_settings, public.media_assets to authenticated;
grant select on public.admin_users to authenticated;
grant select on public.admin_allowlist to authenticated;

alter table public.news enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_allowlist enable row level security;
alter table public.specialties enable row level security;
alter table public.site_settings enable row level security;
alter table public.media_assets enable row level security;

drop policy if exists "Admins can see their own role" on public.admin_users;
create policy "Admins can see their own role" on public.admin_users
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Admins can see allowlist" on public.admin_allowlist;
create policy "Admins can see allowlist" on public.admin_allowlist
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Anyone can read published news" on public.news;
drop policy if exists "Authenticated admins manage news" on public.news;
create policy "Anyone can read published news" on public.news
  for select to anon using (is_published = true);
create policy "Authenticated users read published news or admins read all" on public.news
  for select to authenticated using (is_published = true or (select public.is_admin()));
drop policy if exists "Admins manage news" on public.news;
create policy "Admins manage news" on public.news
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Anyone can read published specialties" on public.specialties;
drop policy if exists "Authenticated users read published specialties or admins read all" on public.specialties;
create policy "Anyone can read published specialties" on public.specialties
  for select to anon using (is_published = true);
create policy "Authenticated users read published specialties or admins read all" on public.specialties
  for select to authenticated using (is_published = true or (select public.is_admin()));
drop policy if exists "Admins manage specialties" on public.specialties;
create policy "Admins manage specialties" on public.specialties
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings" on public.site_settings
  for select to anon, authenticated using (true);
drop policy if exists "Admins manage site settings" on public.site_settings;
create policy "Admins manage site settings" on public.site_settings
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Anyone can read media assets" on public.media_assets;
create policy "Anyone can read media assets" on public.media_assets
  for select to anon, authenticated using (true);
drop policy if exists "Admins manage media assets" on public.media_assets;
create policy "Admins manage media assets" on public.media_assets
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists news_updated_at on public.news;
create trigger news_updated_at before update on public.news
  for each row execute function public.set_updated_at();
drop trigger if exists specialties_updated_at on public.specialties;
create trigger specialties_updated_at before update on public.specialties
  for each row execute function public.set_updated_at();
drop trigger if exists site_settings_updated_at on public.site_settings;
create trigger site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['news', 'specialties', 'site_settings', 'media_assets'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('news-images', 'news-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('media-assets', 'media-assets', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view news images" on storage.objects;
create policy "Anyone can view news images" on storage.objects
  for select to anon, authenticated using (bucket_id = 'news-images');
drop policy if exists "Admins upload news images" on storage.objects;
create policy "Admins upload news images" on storage.objects
  for insert to authenticated with check (bucket_id = 'news-images' and (select public.is_admin()));
drop policy if exists "Admins update news images" on storage.objects;
create policy "Admins update news images" on storage.objects
  for update to authenticated using (bucket_id = 'news-images' and (select public.is_admin()))
  with check (bucket_id = 'news-images' and (select public.is_admin()));
drop policy if exists "Admins delete news images" on storage.objects;
create policy "Admins delete news images" on storage.objects
  for delete to authenticated using (bucket_id = 'news-images' and (select public.is_admin()));

drop policy if exists "Anyone can view media assets" on storage.objects;
create policy "Anyone can view media assets" on storage.objects
  for select to anon, authenticated using (bucket_id = 'media-assets');
drop policy if exists "Admins upload media assets" on storage.objects;
create policy "Admins upload media assets" on storage.objects
  for insert to authenticated with check (bucket_id = 'media-assets' and (select public.is_admin()));
drop policy if exists "Admins update media assets" on storage.objects;
create policy "Admins update media assets" on storage.objects
  for update to authenticated using (bucket_id = 'media-assets' and (select public.is_admin()))
  with check (bucket_id = 'media-assets' and (select public.is_admin()));
drop policy if exists "Admins delete media assets" on storage.objects;
create policy "Admins delete media assets" on storage.objects
  for delete to authenticated using (bucket_id = 'media-assets' and (select public.is_admin()));