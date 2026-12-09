-- Celestials Inventory — 003 Row Level Security (RLS) Policies

create or replace function public.auth_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'admin' and is_active = true from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.user_has_store_access(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_admin()
    or exists (
      select 1 from public.user_store_assignments
       where user_id = auth.uid() and store_id = p_store_id
    );
$$;

create or replace function public.user_supplier_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.suppliers where user_id = auth.uid() limit 1;
$$;

-- Enable RLS across all tables
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.company_settings enable row level security;
alter table public.document_sequences enable row level security;
alter table public.stores enable row level security;
alter table public.user_store_assignments enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.store_inventory enable row level security;
alter table public.stock_movements enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_items enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.stock_alerts enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_items enable row level security;
alter table public.delivery_notes enable row level security;
alter table public.delivery_note_items enable row level security;
alter table public.credit_notes enable row level security;
alter table public.credit_note_items enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.purchase_receipts enable row level security;
alter table public.purchase_receipt_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- Company Settings & RBAC metadata
create policy "settings_read_authenticated" on public.company_settings
  for select using (auth.uid() is not null);
create policy "settings_admin_write" on public.company_settings
  for all using (public.is_admin()) with check (public.is_admin());
create policy "roles_read" on public.roles for select using (auth.uid() is not null);
create policy "permissions_read" on public.permissions for select using (auth.uid() is not null);
create policy "role_permissions_read" on public.role_permissions for select using (auth.uid() is not null);

-- Stores & User Store Assignments
create policy "stores_read_assigned_or_admin" on public.stores
  for select using (
    public.is_admin()
    or (public.auth_user_role() in ('stock_manager', 'shop_manager') and public.user_has_store_access(id))
  );
create policy "stores_admin_write" on public.stores
  for all using (public.is_admin()) with check (public.is_admin());

create policy "store_assign_read" on public.user_store_assignments
  for select using (user_id = auth.uid() or public.is_admin());
create policy "store_assign_admin_write" on public.user_store_assignments
  for all using (public.is_admin()) with check (public.is_admin());

-- Customers (strictly denied to suppliers)
create policy "customers_staff_read" on public.customers
  for select using (public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager'));
create policy "customers_admin_or_shop_write" on public.customers
  for all using (public.auth_user_role() in ('admin', 'shop_manager'))
  with check (public.auth_user_role() in ('admin', 'shop_manager'));

-- Suppliers (suppliers only see their own row!)
create policy "suppliers_read" on public.suppliers
  for select using (
    public.auth_user_role() in ('admin', 'stock_manager')
    or (public.auth_user_role() = 'supplier' and user_id = auth.uid())
  );
create policy "suppliers_admin_write" on public.suppliers
  for all using (public.is_admin()) with check (public.is_admin());

-- Categories & Products (hidden from suppliers except via PO items)
create policy "categories_staff_read" on public.categories
  for select using (public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager'));
create policy "categories_admin_stock_write" on public.categories
  for all using (public.is_admin() or public.auth_user_role() = 'stock_manager')
  with check (public.is_admin() or public.auth_user_role() = 'stock_manager');

create policy "products_staff_read" on public.products
  for select using (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    or exists (
      select 1 from public.purchase_order_items poi
      join public.purchase_orders po on po.id = poi.purchase_order_id
      where poi.product_id = products.id and po.supplier_id = public.user_supplier_id()
    )
  );
create policy "products_write_authorized" on public.products
  for all using (
    public.is_admin()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'stock_manager' and can_manage_products = true)
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'stock_manager' and can_manage_products = true)
  );

-- Store Inventory, Movements, Transfers, Adjustments, Alerts
create policy "inventory_store_scoped_read" on public.store_inventory
  for select using (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and public.user_has_store_access(store_id)
  );

create policy "movements_store_scoped_read" on public.stock_movements
  for select using (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and public.user_has_store_access(store_id)
  );

create policy "transfers_store_scoped_read" on public.stock_transfers
  for select using (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and (public.user_has_store_access(source_store_id) or public.user_has_store_access(destination_store_id))
  );
create policy "transfers_staff_insert" on public.stock_transfers
  for insert with check (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and (public.user_has_store_access(source_store_id) or public.user_has_store_access(destination_store_id))
  );
create policy "transfers_admin_stock_update" on public.stock_transfers
  for update using (public.auth_user_role() in ('admin', 'stock_manager'));

create policy "product_images_read" on public.product_images
  for select using (public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager'));
create policy "product_images_write_authorized" on public.product_images
  for all using (
    public.is_admin()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'stock_manager' and can_manage_products = true)
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'stock_manager' and can_manage_products = true)
  );

create policy "transfer_items_read" on public.stock_transfer_items
  for select using (
    exists (
      select 1 from public.stock_transfers t
      where t.id = transfer_id and (public.is_admin() or public.user_has_store_access(t.source_store_id) or public.user_has_store_access(t.destination_store_id))
    )
  );
create policy "transfer_items_staff_write" on public.stock_transfer_items
  for all using (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and exists (
      select 1 from public.stock_transfers t
      where t.id = transfer_id and (public.is_admin() or public.user_has_store_access(t.source_store_id) or public.user_has_store_access(t.destination_store_id))
    )
  )
  with check (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and exists (
      select 1 from public.stock_transfers t
      where t.id = transfer_id and (public.is_admin() or public.user_has_store_access(t.source_store_id) or public.user_has_store_access(t.destination_store_id))
    )
  );

create policy "adjustments_store_scoped" on public.stock_adjustments
  for all using (
    public.auth_user_role() in ('admin', 'stock_manager')
    and public.user_has_store_access(store_id)
  );

create policy "alerts_store_scoped" on public.stock_alerts
  for select using (
    public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager')
    and (store_id is null or public.user_has_store_access(store_id))
  );

-- Sales Orders, Invoices, Delivery Notes, Credit Notes (strictly blocked from Suppliers)
create policy "sales_orders_scoped" on public.sales_orders
  for all using (
    public.auth_user_role() in ('admin', 'shop_manager')
    and public.user_has_store_access(store_id)
  );
create policy "sales_order_items_scoped" on public.sales_order_items
  for all using (
    exists (select 1 from public.sales_orders so where so.id = sales_order_id and public.auth_user_role() in ('admin', 'shop_manager') and public.user_has_store_access(so.store_id))
  );

create policy "sales_invoices_scoped" on public.sales_invoices
  for all using (
    public.auth_user_role() in ('admin', 'shop_manager')
    and public.user_has_store_access(store_id)
  );
create policy "sales_invoice_items_scoped" on public.sales_invoice_items
  for all using (
    exists (select 1 from public.sales_invoices inv where inv.id = invoice_id and public.auth_user_role() in ('admin', 'shop_manager') and public.user_has_store_access(inv.store_id))
  );

create policy "delivery_notes_scoped" on public.delivery_notes
  for all using (
    public.auth_user_role() in ('admin', 'shop_manager', 'stock_manager')
    and public.user_has_store_access(store_id)
  );
create policy "delivery_note_items_scoped" on public.delivery_note_items
  for all using (
    exists (
      select 1 from public.delivery_notes dn
      where dn.id = delivery_note_id
        and public.auth_user_role() in ('admin', 'shop_manager', 'stock_manager')
        and public.user_has_store_access(dn.store_id)
    )
  )
  with check (
    exists (
      select 1 from public.delivery_notes dn
      where dn.id = delivery_note_id
        and public.auth_user_role() in ('admin', 'shop_manager', 'stock_manager')
        and public.user_has_store_access(dn.store_id)
    )
  );

create policy "credit_notes_scoped" on public.credit_notes
  for all using (
    public.auth_user_role() in ('admin', 'shop_manager')
    and public.user_has_store_access(store_id)
  );
create policy "credit_note_items_scoped" on public.credit_note_items
  for all using (
    exists (
      select 1 from public.credit_notes cn
      where cn.id = credit_note_id
        and public.auth_user_role() in ('admin', 'shop_manager')
        and public.user_has_store_access(cn.store_id)
    )
  )
  with check (
    exists (
      select 1 from public.credit_notes cn
      where cn.id = credit_note_id
        and public.auth_user_role() in ('admin', 'shop_manager')
        and public.user_has_store_access(cn.store_id)
    )
  );

-- Purchase Orders (Admin, Stock Manager for assigned store, Supplier for own POs only)
create policy "po_select_scoped" on public.purchase_orders
  for select using (
    public.is_admin()
    or (public.auth_user_role() = 'stock_manager' and public.user_has_store_access(destination_store_id))
    or (public.auth_user_role() = 'supplier' and supplier_id = public.user_supplier_id())
  );
create policy "po_admin_write" on public.purchase_orders
  for insert with check (public.is_admin());
create policy "po_admin_or_supplier_update" on public.purchase_orders
  for update using (
    public.is_admin()
    or (public.auth_user_role() = 'supplier' and supplier_id = public.user_supplier_id())
  );

create policy "po_items_select_scoped" on public.purchase_order_items
  for select using (
    exists (
      select 1 from public.purchase_orders po where po.id = purchase_order_id and (
        public.is_admin()
        or (public.auth_user_role() = 'stock_manager' and public.user_has_store_access(po.destination_store_id))
        or (public.auth_user_role() = 'supplier' and po.supplier_id = public.user_supplier_id())
      )
    )
  );
create policy "po_items_admin_write" on public.purchase_order_items
  for all using (public.is_admin()) with check (public.is_admin());

create policy "receipts_select_scoped" on public.purchase_receipts
  for select using (
    public.is_admin()
    or (public.auth_user_role() = 'stock_manager' and public.user_has_store_access(store_id))
    or (
      public.auth_user_role() = 'supplier'
      and exists (select 1 from public.purchase_orders po where po.id = purchase_order_id and po.supplier_id = public.user_supplier_id())
    )
  );
create policy "receipt_items_select_scoped" on public.purchase_receipt_items
  for select using (
    exists (
      select 1 from public.purchase_receipts pr
      where pr.id = receipt_id and (
        public.is_admin()
        or (public.auth_user_role() = 'stock_manager' and public.user_has_store_access(pr.store_id))
        or (
          public.auth_user_role() = 'supplier'
          and exists (select 1 from public.purchase_orders po where po.id = pr.purchase_order_id and po.supplier_id = public.user_supplier_id())
        )
      )
    )
  );

-- Payments (Suppliers only see outbound payments linked to them)
create policy "payments_select_scoped" on public.payments
  for select using (
    public.is_admin()
    or (public.auth_user_role() = 'shop_manager' and direction = 'inbound')
    or (public.auth_user_role() = 'supplier' and supplier_id = public.user_supplier_id())
  );
create policy "payments_staff_insert" on public.payments
  for insert with check (
    public.is_admin()
    or (public.auth_user_role() = 'shop_manager' and direction = 'inbound')
  );
create policy "payment_allocations_scoped" on public.payment_allocations
  for select using (
    public.is_admin()
    or (public.auth_user_role() = 'shop_manager' and invoice_id is not null)
    or (
      public.auth_user_role() = 'supplier'
      and exists (select 1 from public.purchase_orders po where po.id = purchase_order_id and po.supplier_id = public.user_supplier_id())
    )
  );
create policy "payment_allocations_insert" on public.payment_allocations
  for insert with check (public.auth_user_role() in ('admin', 'shop_manager'));

-- Notifications & Audit Logs
create policy "notifications_own_read_update" on public.notifications
  for select using (user_id = auth.uid() or public.is_admin() or target_role = public.auth_user_role());
create policy "notifications_mark_read" on public.notifications
  for update using (user_id = auth.uid() or public.is_admin());
create policy "notifications_authenticated_insert" on public.notifications
  for insert with check (auth.uid() is not null);

create policy "audit_logs_admin_only" on public.audit_logs
  for select using (public.is_admin());
create policy "audit_logs_authenticated_insert" on public.audit_logs
  for insert with check (auth.uid() is not null);
