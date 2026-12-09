-- Celestials Inventory — 005 RLS Write Policies for Line Items, Payments, Logs & Notifications

drop policy if exists "product_images_read" on public.product_images;
create policy "product_images_read" on public.product_images
  for select using (public.auth_user_role() in ('admin', 'stock_manager', 'shop_manager'));

drop policy if exists "product_images_write_authorized" on public.product_images;
create policy "product_images_write_authorized" on public.product_images
  for all using (
    public.is_admin()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'stock_manager' and can_manage_products = true)
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'stock_manager' and can_manage_products = true)
  );

drop policy if exists "transfer_items_staff_write" on public.stock_transfer_items;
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

drop policy if exists "delivery_note_items_scoped" on public.delivery_note_items;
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

drop policy if exists "credit_note_items_scoped" on public.credit_note_items;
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

drop policy if exists "po_items_admin_write" on public.purchase_order_items;
create policy "po_items_admin_write" on public.purchase_order_items
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "receipt_items_select_scoped" on public.purchase_receipt_items;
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

drop policy if exists "payments_staff_insert" on public.payments;
create policy "payments_staff_insert" on public.payments
  for insert with check (
    public.is_admin()
    or (public.auth_user_role() = 'shop_manager' and direction = 'inbound')
  );

drop policy if exists "payment_allocations_scoped" on public.payment_allocations;
create policy "payment_allocations_scoped" on public.payment_allocations
  for select using (
    public.is_admin()
    or (public.auth_user_role() = 'shop_manager' and invoice_id is not null)
    or (
      public.auth_user_role() = 'supplier'
      and exists (select 1 from public.purchase_orders po where po.id = purchase_order_id and po.supplier_id = public.user_supplier_id())
    )
  );

drop policy if exists "payment_allocations_insert" on public.payment_allocations;
create policy "payment_allocations_insert" on public.payment_allocations
  for insert with check (public.auth_user_role() in ('admin', 'shop_manager'));

drop policy if exists "notifications_authenticated_insert" on public.notifications;
create policy "notifications_authenticated_insert" on public.notifications
  for insert with check (auth.uid() is not null);

drop policy if exists "audit_logs_authenticated_insert" on public.audit_logs;
create policy "audit_logs_authenticated_insert" on public.audit_logs
  for insert with check (auth.uid() is not null);
