-- ==============================================================================
-- SCHEMA SQL PARA GAS EXPRESS (PEDIDOS DE GAS A DOMICILIO - SUPABASE)
-- Proyecto: gasexpress@appdesignsoftware.com's Project (ovnlrglmuhjzkblbughf)
-- Copia y pega todo este script en el "SQL Editor" de Supabase y pulsa "Run"
-- ==============================================================================

-- 1. Tabla de Flota de Unidades (Pipas de Estacionario y Camionetas de Cilindros)
create table if not exists public.gas_units (
  unit_number integer primary key check (unit_number > 0),
  id text not null default '',
  type text not null default 'pipa' check (type in ('pipa', 'camioneta_cilindros', 'mixto')),
  driver_name text not null default '',
  driver_phone text not null default '',
  plate text not null default '',
  capacity_description text not null default '',
  status text not null default 'offline' check (status in ('offline', 'available', 'busy')),
  lat double precision,
  lng double precision,
  heading double precision,
  accuracy double precision,
  active_order_id text,
  available_since timestamptz,
  updated_at timestamptz not null default now()
);

-- 2. Tabla de Cuentas y Credenciales de Operadores / Administradores
create table if not exists public.driver_accounts (
  username text primary key,
  password text not null,
  unit_number integer not null references public.gas_units(unit_number) on delete cascade,
  type text not null default 'pipa' check (type in ('pipa', 'camioneta_cilindros', 'mixto')),
  full_name text not null default '',
  phone text not null default '',
  plate text not null default '',
  role text not null default 'driver' check (role in ('driver', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Tabla de Pedidos de Gas a Domicilio (Estacionario / Pipas y Cilindros)
create table if not exists public.gas_orders (
  id text primary key,
  customer_id text not null,
  customer_name text not null,
  customer_phone text not null,
  delivery_address text not null,
  delivery_lat double precision not null,
  delivery_lng double precision not null,
  street_references text not null default '',
  tank_location text not null default 'azotea_1',
  service_type text not null check (service_type in ('estacionario', 'cilindro')),
  order_mode text check (order_mode in ('liters', 'amount', 'full_tank')),
  requested_liters numeric,
  requested_amount numeric,
  estimated_liters numeric,
  cylinder_type text check (cylinder_type in ('10kg', '20kg', '30kg', '45kg')),
  cylinder_quantity integer,
  payment_method text not null default 'efectivo' check (payment_method in ('efectivo', 'tarjeta', 'transferencia')),
  cash_change_for numeric,
  requires_invoice boolean not null default false,
  invoice_data jsonb,
  estimated_total numeric not null default 0,
  final_total numeric,
  supplied_liters numeric,
  status text not null default 'pending' check (status in ('pending', 'assigned', 'en_route', 'arrived', 'supplying', 'completed', 'cancelled')),
  assigned_unit_number integer references public.gas_units(unit_number) on delete set null,
  driver_name text,
  driver_phone text,
  distance_km numeric,
  duration_min numeric,
  created_at timestamptz not null default now(),
  assigned_at timestamptz,
  arrived_at timestamptz,
  supplying_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz
);

-- 4. Tabla de Configuración de Precios Oficiales Semanales y WhatsApp Centralizado
create table if not exists public.gas_settings (
  id text primary key default 'default',
  price_per_liter numeric not null default 10.85,
  min_liter_order integer not null default 20,
  cylinder_price_10kg numeric not null default 215,
  cylinder_price_20kg numeric not null default 430,
  cylinder_price_30kg numeric not null default 645,
  cylinder_price_45kg numeric not null default 965,
  currency text not null default 'MXN',
  dispatch_whatsapp text not null default '5216567926915',
  emergency_phone text not null default '911',
  company_name text not null default 'Gas a Domicilio Express',
  weekly_price_notice text not null default 'Precios oficiales regulados vigentes para esta semana',
  updated_at timestamptz not null default now()
);

-- 5. Índices para consultas y filtrado en tiempo real
create index if not exists idx_gas_orders_status on public.gas_orders(status);
create index if not exists idx_gas_orders_customer on public.gas_orders(customer_id);
create index if not exists idx_gas_orders_created on public.gas_orders(created_at desc);
create index if not exists idx_gas_units_status on public.gas_units(status);

-- 6. Habilitar Seguridad a Nivel de Fila (RLS) y Replica Identity Full para Realtime
alter table public.gas_units enable row level security;
alter table public.driver_accounts enable row level security;
alter table public.gas_orders enable row level security;
alter table public.gas_settings enable row level security;

alter table public.gas_units replica identity full;
alter table public.driver_accounts replica identity full;
alter table public.gas_orders replica identity full;
alter table public.gas_settings replica identity full;

-- Políticas de acceso para la app
drop policy if exists "Gas Express full access gas_units" on public.gas_units;
create policy "Gas Express full access gas_units"
  on public.gas_units
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Gas Express full access driver_accounts" on public.driver_accounts;
create policy "Gas Express full access driver_accounts"
  on public.driver_accounts
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Gas Express full access gas_orders" on public.gas_orders;
create policy "Gas Express full access gas_orders"
  on public.gas_orders
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Gas Express full access gas_settings" on public.gas_settings;
create policy "Gas Express full access gas_settings"
  on public.gas_settings
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- 7. Activar Supabase Realtime para sincronización en vivo
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gas_units'
  ) then
    alter publication supabase_realtime add table public.gas_units;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'driver_accounts'
  ) then
    alter publication supabase_realtime add table public.driver_accounts;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gas_orders'
  ) then
    alter publication supabase_realtime add table public.gas_orders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gas_settings'
  ) then
    alter publication supabase_realtime add table public.gas_settings;
  end if;
end $$;

-- 8. Semilla inicial de Flota de Unidades (Pipas y Camionetas)
insert into public.gas_units (unit_number, id, type, driver_name, driver_phone, plate, capacity_description, status, lat, lng) values
  (1, 'unit-1', 'pipa', 'Carlos Mendoza', '5216567926915', 'CH-4821-B', 'Pipa 3,500 L (Estacionario)', 'available', 27.6784, -105.1714),
  (2, 'unit-2', 'camioneta_cilindros', 'Javier Ramírez', '5216567926915', 'CH-9134-C', 'Camioneta 35 Cilindros', 'available', 27.6741, -105.1685),
  (3, 'unit-3', 'pipa', 'Roberto Soto', '5216567926915', 'CH-5512-A', 'Pipa 4,000 L (Estacionario)', 'available', 27.6820, -105.1780),
  (4, 'unit-4', 'camioneta_cilindros', 'Manuel Fuentes', '5216567926915', 'CH-3042-D', 'Camioneta 40 Cilindros', 'available', 27.6705, -105.1755)
on conflict (unit_number) do nothing;

-- 9. Credenciales autorizadas para Operadores y Administradores
insert into public.driver_accounts (username, password, unit_number, type, full_name, phone, plate, role) values
  ('gas-1', 'Chevropar#1970', 1, 'pipa', 'Carlos Mendoza', '5216567926915', 'CH-4821-B', 'driver'),
  ('gas-2', 'Chevropar#1970', 2, 'camioneta_cilindros', 'Javier Ramírez', '5216567926915', 'CH-9134-C', 'driver'),
  ('gas-3', 'Chevropar#1970', 3, 'pipa', 'Roberto Soto', '5216567926915', 'CH-5512-A', 'driver'),
  ('gas-4', 'Chevropar#1970', 4, 'camioneta_cilindros', 'Manuel Fuentes', '5216567926915', 'CH-3042-D', 'driver'),
  ('admin', 'Chevropar#1970', 1, 'pipa', 'Administrador Gas', '5216567926915', 'GAS-ADM', 'admin'),
  ('haroldo90', 'Chevropar#1970', 1, 'pipa', 'Haroldo Anguiano (Admin)', '5216567926915', 'GAS-ADM', 'admin')
on conflict (username) do update set
  password = excluded.password,
  unit_number = excluded.unit_number,
  type = excluded.type,
  full_name = excluded.full_name,
  phone = excluded.phone,
  plate = excluded.plate,
  role = excluded.role;

-- 10. Configuración inicial de Precios Oficiales Semanales y WhatsApp Centralizado
insert into public.gas_settings (
  id,
  price_per_liter,
  min_liter_order,
  cylinder_price_10kg,
  cylinder_price_20kg,
  cylinder_price_30kg,
  cylinder_price_45kg,
  currency,
  dispatch_whatsapp,
  emergency_phone,
  company_name,
  weekly_price_notice
) values (
  'default',
  10.85,
  20,
  215,
  430,
  645,
  965,
  'MXN',
  '5216567926915',
  '911',
  'Gas a Domicilio Express',
  'Precios oficiales regulados vigentes para esta semana'
)
on conflict (id) do nothing;
