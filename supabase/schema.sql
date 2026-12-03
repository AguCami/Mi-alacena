-- =============================================================
-- Mi Alacena — esquema de base de datos para Supabase
-- Pegá todo este archivo en Supabase > SQL Editor > New query > Run
-- Se puede volver a correr sin romper nada.
-- =============================================================

create extension if not exists pgcrypto;

-- ---------- Hogar y miembros ----------
create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mi casa',
  join_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table if not exists household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- ¿El usuario actual pertenece a este hogar?
create or replace function is_member(hid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

-- ---------- Ubicaciones (árbol) ----------
create table if not exists locations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  parent_id uuid references locations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

-- ---------- Productos ----------
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  brand text,
  category text,
  unit text not null default 'u',
  barcode text,
  image_url text,
  min_stock numeric not null default 0,
  location_id uuid references locations(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists products_household_idx on products(household_id);
create index if not exists products_barcode_idx on products(household_id, barcode);

-- ---------- Lotes (cantidad + vencimiento) ----------
create table if not exists lots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  quantity numeric not null default 1 check (quantity >= 0),
  expires_on date,
  created_at timestamptz not null default now()
);
create index if not exists lots_product_idx on lots(product_id);

-- ---------- Lista de compras (ítems manuales) ----------
create table if not exists shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  product_id uuid references products(id) on delete cascade,
  name text not null,
  quantity numeric not null default 1,
  checked boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Seguridad (Row Level Security) ----------
alter table households enable row level security;
alter table household_members enable row level security;
alter table locations enable row level security;
alter table products enable row level security;
alter table lots enable row level security;
alter table shopping_items enable row level security;

drop policy if exists "members read household" on households;
create policy "members read household" on households
  for select using (is_member(id));
drop policy if exists "members update household" on households;
create policy "members update household" on households
  for update using (is_member(id));

drop policy if exists "members read members" on household_members;
create policy "members read members" on household_members
  for select using (is_member(household_id));

do $$
declare t text;
begin
  foreach t in array array['locations','products','lots','shopping_items'] loop
    execute format('drop policy if exists "household access" on %I', t);
    execute format(
      'create policy "household access" on %I for all using (is_member(household_id)) with check (is_member(household_id))', t);
  end loop;
end $$;

-- ---------- Funciones para crear / unirse a un hogar ----------
create or replace function create_household(p_name text)
returns households language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  insert into households(name) values (coalesce(nullif(trim(p_name), ''), 'Mi casa')) returning * into h;
  insert into household_members(household_id, user_id) values (h.id, auth.uid());
  -- Ubicaciones de ejemplo
  insert into locations(household_id, name) values
    (h.id, 'Alacena'), (h.id, 'Heladera'), (h.id, 'Freezer'), (h.id, 'Despensa');
  return h;
end $$;

create or replace function join_household(p_code text)
returns households language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  select * into h from households where join_code = upper(trim(p_code));
  if h.id is null then raise exception 'Código inválido'; end if;
  insert into household_members(household_id, user_id) values (h.id, auth.uid())
    on conflict do nothing;
  return h;
end $$;

grant execute on function create_household(text) to authenticated;
grant execute on function join_household(text) to authenticated;

-- ---------- Tiempo real (para ver los cambios de tu pareja al instante) ----------
do $$
declare t text;
begin
  foreach t in array array['locations','products','lots','shopping_items'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- Fotos de productos (Supabase Storage, plan gratis) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Cada hogar solo puede subir / borrar fotos dentro de su carpeta (<id del hogar>/...)
drop policy if exists "household photos insert" on storage.objects;
create policy "household photos insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-photos' and public.is_member(((storage.foldername(name))[1])::uuid));

drop policy if exists "household photos delete" on storage.objects;
create policy "household photos delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-photos' and public.is_member(((storage.foldername(name))[1])::uuid));

drop policy if exists "household photos select" on storage.objects;
create policy "household photos select" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-photos' and public.is_member(((storage.foldername(name))[1])::uuid));

-- ---------- Precios (historial por producto) ----------
create table if not exists prices (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  price numeric(14, 2) not null check (price > 0),
  store text,
  purchased_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists prices_product_idx on prices(product_id, purchased_on);

alter table prices enable row level security;
drop policy if exists "household access" on prices;
create policy "household access" on prices
  for all using (is_member(household_id)) with check (is_member(household_id));

do $$
begin
  alter publication supabase_realtime add table prices;
exception when duplicate_object then null;
end $$;

-- ---------- Perfil de cada persona (nombre + foto) ----------
create table if not exists profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 30),
  avatar text,
  updated_at timestamptz not null default now()
);

-- ¿El usuario actual comparte hogar con este otro usuario?
create or replace function shares_household(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members a join household_members b on a.household_id = b.household_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

alter table profiles enable row level security;
-- cada uno ve su perfil y el de quienes comparten hogar; solo edita el propio
drop policy if exists "read profiles" on profiles;
create policy "read profiles" on profiles for select using (user_id = auth.uid() or shares_household(user_id));
drop policy if exists "own profile insert" on profiles;
create policy "own profile insert" on profiles for insert with check (user_id = auth.uid());
drop policy if exists "own profile update" on profiles;
create policy "own profile update" on profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
begin
  alter publication supabase_realtime add table profiles;
exception when duplicate_object then null;
end $$;

-- ---------- Gastos (chat de gastos compartidos) ----------
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  description text not null default 'Gasto',
  category text,
  spent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists expenses_household_idx on expenses(household_id, spent_at);

alter table expenses enable row level security;
-- todos los del hogar ven los gastos; cada uno carga, edita y borra solo los suyos
drop policy if exists "household read" on expenses;
create policy "household read" on expenses for select using (is_member(household_id));
drop policy if exists "own insert" on expenses;
create policy "own insert" on expenses for insert with check (is_member(household_id) and user_id = auth.uid());
drop policy if exists "own update" on expenses;
create policy "own update" on expenses for update using (user_id = auth.uid()) with check (is_member(household_id) and user_id = auth.uid());
drop policy if exists "own delete" on expenses;
create policy "own delete" on expenses for delete using (user_id = auth.uid());

do $$
begin
  alter publication supabase_realtime add table expenses;
exception when duplicate_object then null;
end $$;
