create extension if not exists "pgcrypto";
--> statement-breakpoint

create type user_role as enum ('admin', 'staff');
--> statement-breakpoint
create type item_status as enum ('available', 'out', 'maintenance', 'lost', 'retired');
--> statement-breakpoint
create type job_status as enum ('draft', 'out', 'closed');
--> statement-breakpoint
create type job_item_status as enum ('out', 'returned', 'missing');
--> statement-breakpoint
create type item_condition as enum ('ok', 'damaged');
--> statement-breakpoint
create type scan_action as enum ('check_out', 'check_in', 'mark_missing', 'mark_damaged', 'lookup');
--> statement-breakpoint
create type scan_method as enum ('qr', 'nfc', 'barcode', 'manual');
--> statement-breakpoint

-- Confirmed on the Neon dev branch: neon_auth."user".id is a non-null UUID.
create table profiles (
  id uuid primary key references neon_auth."user"(id) on delete cascade,
  full_name text not null,
  role user_role not null default 'staff',
  created_at timestamptz not null default now()
);
--> statement-breakpoint

create sequence asset_tag_seq start 1;
--> statement-breakpoint
create sequence kit_tag_seq start 1;
--> statement-breakpoint

create table kits (
  id uuid primary key default gen_random_uuid(),
  kit_tag text unique not null default 'KIT-' || lpad(nextval('kit_tag_seq')::text, 4, '0'),
  name text not null,
  notes text,
  created_at timestamptz not null default now()
);
--> statement-breakpoint

create table items (
  id uuid primary key default gen_random_uuid(),
  asset_tag text unique not null default 'GR-' || lpad(nextval('asset_tag_seq')::text, 6, '0'),
  name text not null,
  brand text,
  model text,
  serial_number text,
  category text,
  kit_id uuid references kits on delete set null,
  status item_status not null default 'available',
  replacement_value numeric(12,2),
  nfc_uid text unique,
  photo_path text,
  notes text,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index on items (kit_id);
--> statement-breakpoint
create index on items (serial_number);
--> statement-breakpoint

create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  gst_number text,
  notes text,
  created_at timestamptz not null default now()
);
--> statement-breakpoint

create table jobs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients,
  shoot_name text not null,
  location text,
  collected_by_name text not null,
  collected_by_phone text not null,
  out_at timestamptz,
  due_at timestamptz not null,
  status job_status not null default 'draft',
  created_by uuid references profiles(id),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index on jobs (status, due_at);
--> statement-breakpoint
create index on jobs (client_id);
--> statement-breakpoint

create table job_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs on delete cascade,
  item_id uuid not null references items,
  status job_item_status not null default 'out',
  out_at timestamptz not null default now(),
  out_by uuid references profiles(id),
  returned_at timestamptz,
  returned_by uuid references profiles(id),
  condition_in item_condition,
  notes text,
  photo_paths text[] not null default '{}'
);
--> statement-breakpoint
-- An item can be on only one open job at a time.
create unique index one_open_job_per_item on job_items (item_id) where status = 'out';
--> statement-breakpoint
create index on job_items (job_id);
--> statement-breakpoint

create table scan_log (
  id uuid primary key default gen_random_uuid(),
  client_event_id uuid unique not null,
  item_id uuid references items,
  job_id uuid references jobs,
  action scan_action not null,
  method scan_method not null,
  user_id uuid references profiles(id),
  scanned_at timestamptz not null,
  synced_at timestamptz not null default now(),
  note text
);
--> statement-breakpoint
create index on scan_log (item_id, scanned_at desc);
--> statement-breakpoint
create index on scan_log (job_id);
--> statement-breakpoint

-- The log is append-only, including when writes are made by the API's DB role.
create or replace function prevent_scan_log_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'scan_log is append-only';
end;
$$;
--> statement-breakpoint

create trigger scan_log_append_only
before update or delete on scan_log
for each row execute function prevent_scan_log_mutation();
