-- Celestials Inventory — 001 Initial PostgreSQL Schema
-- Company: The Celestials
-- Run in Supabase SQL Editor or via Supabase CLI (`supabase db push`)

create extension if not exists "pgcrypto";

-- ============================================================================
-- ENUM TYPES
-- ============================================================================
create type public.user_role as enum (
  'admin',
  'stock_manager',
  'shop_manager',
  'supplier'
);

create type public.entity_status as enum ('active', 'archived', 'inactive');

create type public.stock_movement_type as enum (
  'purchase_received',
  'sales_issued',
  'sales_return',
  'purchase_return',
  'stock_adjustment',
  'store_transfer',
  'damaged_stock',
  'opening_stock'
);

create type public.transfer_status as enum (
  'pending',
  'approved',
  'in_transit',
  'partially_received',
  'completed',
  'rejected',
  'cancelled'
);

create type public.adjustment_reason as enum (
  'physical_stock_count',
  'damaged_product',
  'missing_product',
  'data_correction',
  'expired_product',
  'other'
);

create type public.adjustment_status as enum (
  'pending',
  'approved',
  'rejected'
);

create type public.sales_order_status as enum (
  'draft',
  'pending_approval',
  'approved',
  'processing',
  'completed',
  'cancelled'
);

create type public.purchase_order_status as enum (
  'draft',
  'submitted',
  'approved',
  'sent_to_supplier',
  'confirmed',
  'partially_received',
  'received',
  'rejected',
  'cancelled'
);

create type public.payment_status as enum (
  'unpaid',
  'partially_paid',
  'paid',
  'overdue',
  'cancelled'
);

create type public.delivery_status as enum (
  'pending',
  'dispatched',
  'in_transit',
  'delivered',
  'failed'
);

create type public.alert_type as enum (
  'low_stock',
  'out_of_stock',
  'overstock',
  'unusual_movement',
  'pending_receipt',
  'delayed_transfer'
);

create type public.alert_severity as enum ('info', 'warning', 'critical');

-- ============================================================================
-- RBAC & PROFILES
-- ============================================================================
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key public.user_role unique not null,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  module text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_key public.user_role not null references public.roles(key) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  primary key (role_key, permission_code)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  phone text,
  avatar_url text,
  role public.user_role not null default 'shop_manager',
  can_manage_products boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- COMPANY SETTINGS & DOCUMENT SEQUENCES
-- ============================================================================
create table public.company_settings (
  id uuid primary key default gen_random_uuid(),
  company_name text not null default 'The Celestials',
  company_logo_url text,
  address text,
  phone text,
  email text,
  website text,
  registration_number text,
  tax_id text,
  default_currency text not null default 'USD',
  timezone text not null default 'UTC',
  invoice_prefix text not null default 'INV',
  po_prefix text not null default 'PO',
  so_prefix text not null default 'SO',
  dn_prefix text not null default 'DN',
  cn_prefix text not null default 'CN',
  financial_year_start_month integer not null default 1 check (financial_year_start_month between 1 and 12),
  reserve_stock_on_order_confirm boolean not null default true,
  allow_negative_stock boolean not null default false,
  require_so_approval boolean not null default false,
  require_po_approval boolean not null default true,
  require_adjustment_approval boolean not null default true,
  require_transfer_approval boolean not null default true,
  dead_stock_days integer not null default 60,
  notify_low_stock boolean not null default true,
  notify_overdue_invoices boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

create table public.document_sequences (
  doc_type text primary key,
  prefix text not null,
  last_number bigint not null default 0,
  padding integer not null default 5,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- STORES & ASSIGNMENTS
-- ============================================================================
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  store_code text unique not null,
  store_name text not null,
  address text,
  phone text,
  manager_id uuid references public.profiles(id) on delete set null,
  description text,
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_store_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  is_primary boolean not null default false,
  assigned_at timestamptz not null default now(),
  unique (user_id, store_id)
);

-- ============================================================================
-- ACCOUNTS: CUSTOMERS & SUPPLIERS
-- ============================================================================
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text unique not null,
  name text not null,
  phone text,
  email text,
  address text,
  city text,
  customer_type text not null default 'retail',
  company_name text,
  notes text,
  status public.entity_status not null default 'active',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_code text unique not null,
  supplier_name text not null,
  company_name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  city text,
  country text,
  lead_time_days integer not null default 7,
  notes text,
  user_id uuid unique references public.profiles(id) on delete set null,
  status public.entity_status not null default 'active',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- CATALOG: CATEGORIES & PRODUCTS
-- ============================================================================
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  category_code text unique not null,
  name text unique not null,
  description text,
  parent_id uuid references public.categories(id) on delete set null,
  image_url text,
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  product_code text unique not null,
  sku text unique not null,
  barcode text unique,
  name text not null,
  image_url text,
  category_id uuid references public.categories(id) on delete set null,
  brand text,
  model text,
  description text,
  unit_of_measurement text not null default 'Unit',
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
  reorder_level integer not null default 10 check (reorder_level >= 0),
  min_stock integer not null default 5 check (min_stock >= 0),
  max_stock integer not null default 500 check (max_stock >= 0),
  preferred_supplier_id uuid references public.suppliers(id) on delete set null,
  status public.entity_status not null default 'active',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  public_url text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- INVENTORY LEDGER & OPERATIONS
-- ============================================================================
create table public.store_inventory (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  available_qty integer not null default 0,
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  damaged_qty integer not null default 0 check (damaged_qty >= 0),
  incoming_qty integer not null default 0 check (incoming_qty >= 0),
  total_qty integer generated always as (available_qty + reserved_qty + damaged_qty) stored,
  updated_at timestamptz not null default now(),
  unique (product_id, store_id)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  movement_number text unique not null,
  product_id uuid not null references public.products(id) on delete restrict,
  store_id uuid not null references public.stores(id) on delete restrict,
  movement_type public.stock_movement_type not null,
  qty_in integer not null default 0 check (qty_in >= 0),
  qty_out integer not null default 0 check (qty_out >= 0),
  previous_balance integer not null,
  new_balance integer not null,
  reference_type text,
  reference_id uuid,
  reference_document text,
  reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  transfer_number text unique not null,
  source_store_id uuid not null references public.stores(id) on delete restrict,
  destination_store_id uuid not null references public.stores(id) on delete restrict,
  status public.transfer_status not null default 'pending',
  notes text,
  requested_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  dispatched_by uuid references public.profiles(id),
  received_by uuid references public.profiles(id),
  approved_at timestamptz,
  dispatched_at timestamptz,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_store_id <> destination_store_id)
);

create table public.stock_transfer_items (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.stock_transfers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  requested_qty integer not null check (requested_qty > 0),
  dispatched_qty integer not null default 0 check (dispatched_qty >= 0),
  received_qty integer not null default 0 check (received_qty >= 0)
);

create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  adjustment_number text unique not null,
  store_id uuid not null references public.stores(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity_delta integer not null check (quantity_delta <> 0),
  reason public.adjustment_reason not null,
  notes text,
  status public.adjustment_status not null default 'pending',
  requested_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  alert_type public.alert_type not null,
  severity public.alert_severity not null default 'warning',
  message text not null,
  is_resolved boolean not null default false,
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- SALES ORDERS, INVOICES, DELIVERY NOTES & CREDIT NOTES
-- ============================================================================
create table public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  store_id uuid not null references public.stores(id) on delete restrict,
  order_date date not null default current_date,
  expected_delivery_date date,
  subtotal numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  notes text,
  status public.sales_order_status not null default 'draft',
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  sales_order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount_amount numeric(14,2) not null default 0,
  tax_rate numeric(6,2) not null default 0,
  line_total numeric(14,2) not null default 0
);

create table public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  sales_order_id uuid references public.sales_orders(id) on delete set null,
  store_id uuid not null references public.stores(id) on delete restrict,
  invoice_date date not null default current_date,
  due_date date not null,
  subtotal numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  due_amount numeric(14,2) generated always as (greatest(grand_total - paid_amount, 0)) stored,
  payment_status public.payment_status not null default 'unpaid',
  is_finalized boolean not null default false,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount_amount numeric(14,2) not null default 0,
  tax_rate numeric(6,2) not null default 0,
  line_total numeric(14,2) not null default 0
);

create table public.delivery_notes (
  id uuid primary key default gen_random_uuid(),
  delivery_note_number text unique not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  sales_order_id uuid references public.sales_orders(id) on delete set null,
  invoice_id uuid references public.sales_invoices(id) on delete set null,
  store_id uuid not null references public.stores(id) on delete restrict,
  delivery_date date not null default current_date,
  delivery_status public.delivery_status not null default 'pending',
  receiver_name text,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_note_items (
  id uuid primary key default gen_random_uuid(),
  delivery_note_id uuid not null references public.delivery_notes(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0)
);

create table public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  credit_note_number text unique not null,
  invoice_id uuid not null references public.sales_invoices(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  store_id uuid not null references public.stores(id) on delete restrict,
  credit_date date not null default current_date,
  reason text not null,
  total_credit numeric(14,2) not null default 0,
  restock_items boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.credit_note_items (
  id uuid primary key default gen_random_uuid(),
  credit_note_id uuid not null references public.credit_notes(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null,
  line_total numeric(14,2) not null
);

-- ============================================================================
-- PURCHASE ORDERS, RECEIPTS & PAYMENTS
-- ============================================================================
create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text unique not null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  destination_store_id uuid not null references public.stores(id) on delete restrict,
  order_date date not null default current_date,
  expected_delivery_date date,
  subtotal numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  supplier_delivery_status text default 'pending',
  supplier_delivery_doc_url text,
  supplier_notes text,
  notes text,
  status public.purchase_order_status not null default 'draft',
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  received_qty integer not null default 0 check (received_qty >= 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount_amount numeric(14,2) not null default 0,
  tax_rate numeric(6,2) not null default 0,
  line_total numeric(14,2) not null default 0
);

create table public.purchase_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text unique not null,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  store_id uuid not null references public.stores(id) on delete restrict,
  received_date timestamptz not null default now(),
  received_by uuid references public.profiles(id),
  notes text,
  created_at timestamptz not null default now()
);

create table public.purchase_receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.purchase_receipts(id) on delete cascade,
  po_item_id uuid not null references public.purchase_order_items(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity_received integer not null check (quantity_received > 0)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_number text unique not null,
  direction text not null check (direction in ('inbound', 'outbound')),
  customer_id uuid references public.customers(id) on delete set null,
  supplier_id uuid references public.suppliers(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'bank_transfer',
  reference_no text,
  payment_date date not null default current_date,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  invoice_id uuid references public.sales_invoices(id) on delete cascade,
  purchase_order_id uuid references public.purchase_orders(id) on delete cascade,
  allocated_amount numeric(14,2) not null check (allocated_amount > 0),
  created_at timestamptz not null default now(),
  check ((invoice_id is not null and purchase_order_id is null) or (invoice_id is null and purchase_order_id is not null))
);

-- ============================================================================
-- NOTIFICATIONS & AUDIT LOGS
-- ============================================================================
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  target_role public.user_role,
  store_id uuid references public.stores(id) on delete cascade,
  title text not null,
  message text not null,
  category text not null,
  link_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  record_type text not null,
  record_id text not null,
  previous_values jsonb,
  new_values jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
create index idx_profiles_role on public.profiles(role);
create index idx_user_store_user on public.user_store_assignments(user_id);
create index idx_user_store_store on public.user_store_assignments(store_id);
create index idx_products_sku on public.products(sku);
create index idx_products_barcode on public.products(barcode);
create index idx_products_category on public.products(category_id);
create index idx_store_inventory_store on public.store_inventory(store_id);
create index idx_store_inventory_product on public.store_inventory(product_id);
create index idx_stock_movements_product_store on public.stock_movements(product_id, store_id, created_at desc);
create index idx_stock_movements_type on public.stock_movements(movement_type, created_at desc);
create index idx_sales_orders_store_date on public.sales_orders(store_id, order_date desc);
create index idx_sales_invoices_customer on public.sales_invoices(customer_id, invoice_date desc);
create index idx_sales_invoices_status on public.sales_invoices(payment_status, due_date);
create index idx_purchase_orders_supplier on public.purchase_orders(supplier_id, order_date desc);
create index idx_notifications_user on public.notifications(user_id, is_read, created_at desc);
create index idx_audit_logs_created on public.audit_logs(created_at desc);
create index idx_audit_logs_record on public.audit_logs(record_type, record_id);
