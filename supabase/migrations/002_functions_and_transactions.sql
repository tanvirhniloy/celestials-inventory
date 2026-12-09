-- Celestials Inventory — 002 Transactional Functions & Triggers

-- ============================================================================
-- AUTO-CREATE PROFILE ON SUPABASE AUTH SIGNUP
-- ============================================================================
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role := 'shop_manager';
  v_name text;
begin
  if new.raw_user_meta_data ? 'role' then
    v_role := (new.raw_user_meta_data->>'role')::public.user_role;
  end if;
  v_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, v_name, v_role)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ============================================================================
-- ATOMIC DOCUMENT SEQUENCE GENERATOR
-- ============================================================================
create or replace function public.next_document_number(p_doc_type text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_num bigint;
  v_pad integer;
begin
  update public.document_sequences
     set last_number = last_number + 1,
         updated_at = now()
   where doc_type = p_doc_type
   returning prefix, last_number, padding
        into v_prefix, v_num, v_pad;

  if not found then
    insert into public.document_sequences (doc_type, prefix, last_number, padding)
    values (p_doc_type, upper(p_doc_type), 1, 5)
    returning prefix, last_number, padding into v_prefix, v_num, v_pad;
  end if;

  return v_prefix || '-' || to_char(now(), 'YYYY') || '-' || lpad(v_num::text, v_pad, '0');
end;
$$;

-- ============================================================================
-- CENTRALIZED STOCK MOVEMENT & LEDGER ENGINE
-- ============================================================================
create or replace function public.record_stock_movement(
  p_product_id uuid,
  p_store_id uuid,
  p_movement_type public.stock_movement_type,
  p_qty_in integer,
  p_qty_out integer,
  p_reference_type text,
  p_reference_id uuid,
  p_reference_document text,
  p_reason text,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev_avail integer;
  v_new_avail integer;
  v_allow_negative boolean;
  v_movement_id uuid;
  v_movement_num text;
  v_prod record;
begin
  select allow_negative_stock into v_allow_negative from public.company_settings limit 1;

  insert into public.store_inventory (product_id, store_id, available_qty)
  values (p_product_id, p_store_id, 0)
  on conflict (product_id, store_id) do nothing;

  select available_qty into v_prev_avail
    from public.store_inventory
   where product_id = p_product_id and store_id = p_store_id
     for update;

  v_new_avail := v_prev_avail + coalesce(p_qty_in, 0) - coalesce(p_qty_out, 0);

  if not coalesce(v_allow_negative, false) and v_new_avail < 0 then
    raise exception 'Insufficient available stock for product % in store % (available: %, requested out: %)',
      p_product_id, p_store_id, v_prev_avail, p_qty_out;
  end if;

  update public.store_inventory
     set available_qty = v_new_avail,
         damaged_qty = case
           when p_movement_type = 'damaged_stock' then damaged_qty + coalesce(p_qty_out, 0)
           else damaged_qty
         end,
         updated_at = now()
   where product_id = p_product_id and store_id = p_store_id;

  v_movement_num := public.next_document_number('MOV');

  insert into public.stock_movements (
    movement_number, product_id, store_id, movement_type,
    qty_in, qty_out, previous_balance, new_balance,
    reference_type, reference_id, reference_document, reason, created_by
  ) values (
    v_movement_num, p_product_id, p_store_id, p_movement_type,
    coalesce(p_qty_in, 0), coalesce(p_qty_out, 0), v_prev_avail, v_new_avail,
    p_reference_type, p_reference_id, p_reference_document, p_reason, p_actor_id
  )
  returning id into v_movement_id;

  -- Evaluate stock alerts automatically
  select name, reorder_level, min_stock, max_stock into v_prod
    from public.products where id = p_product_id;

  if v_new_avail <= 0 then
    insert into public.stock_alerts (store_id, product_id, alert_type, severity, message)
    values (p_store_id, p_product_id, 'out_of_stock', 'critical',
            v_prod.name || ' is out of stock (0 available).');
  elsif v_new_avail <= v_prod.reorder_level then
    insert into public.stock_alerts (store_id, product_id, alert_type, severity, message)
    values (p_store_id, p_product_id, 'low_stock', 'warning',
            v_prod.name || ' fell to ' || v_new_avail || ' (reorder level ' || v_prod.reorder_level || ').');
  elsif v_prod.max_stock > 0 and v_new_avail > v_prod.max_stock then
    insert into public.stock_alerts (store_id, product_id, alert_type, severity, message)
    values (p_store_id, p_product_id, 'overstock', 'info',
            v_prod.name || ' exceeded max stock (' || v_new_avail || ' / ' || v_prod.max_stock || ').');
  end if;

  return v_movement_id;
end;
$$;

-- ============================================================================
-- TRANSACTIONAL SALES ORDER CONFIRMATION & INVOICE CONVERSION
-- ============================================================================
create or replace function public.confirm_sales_order(p_order_id uuid, p_actor_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_item record;
  v_reserve boolean;
  v_avail integer;
begin
  select * into v_order from public.sales_orders where id = p_order_id for update;
  if not found then
    raise exception 'Sales order not found';
  end if;

  select reserve_stock_on_order_confirm into v_reserve from public.company_settings limit 1;

  if coalesce(v_reserve, true) and v_order.status in ('draft', 'pending_approval') then
    for v_item in select * from public.sales_order_items where sales_order_id = p_order_id loop
      insert into public.store_inventory (product_id, store_id, available_qty)
      values (v_item.product_id, v_order.store_id, 0)
      on conflict (product_id, store_id) do nothing;

      select available_qty into v_avail
        from public.store_inventory
       where product_id = v_item.product_id and store_id = v_order.store_id
         for update;

      if v_avail < v_item.quantity then
        raise exception 'Insufficient available stock to reserve product %', v_item.product_id;
      end if;

      update public.store_inventory
         set available_qty = available_qty - v_item.quantity,
             reserved_qty = reserved_qty + v_item.quantity,
             updated_at = now()
       where product_id = v_item.product_id and store_id = v_order.store_id;
    end loop;
  end if;

  update public.sales_orders
     set status = 'approved',
         approved_by = p_actor_id,
         updated_at = now()
   where id = p_order_id;

  insert into public.audit_logs (user_id, action, record_type, record_id, new_values)
  values (p_actor_id, 'approve_sales_order', 'sales_order', p_order_id::text, jsonb_build_object('status', 'approved'));
end;
$$;

create or replace function public.convert_sales_order_to_invoice(p_order_id uuid, p_actor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_item record;
  v_inv_id uuid;
  v_inv_num text;
  v_reserved integer;
begin
  select * into v_order from public.sales_orders where id = p_order_id for update;
  if not found then
    raise exception 'Sales order not found';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'Cannot invoice a cancelled sales order';
  end if;

  v_inv_num := public.next_document_number('INV');

  insert into public.sales_invoices (
    invoice_number, customer_id, sales_order_id, store_id,
    invoice_date, due_date, subtotal, discount_amount, tax_amount,
    grand_total, paid_amount, payment_status, is_finalized, notes, created_by
  ) values (
    v_inv_num, v_order.customer_id, v_order.id, v_order.store_id,
    current_date, current_date + interval '14 days',
    v_order.subtotal, v_order.discount_amount, v_order.tax_amount,
    v_order.grand_total, 0, 'unpaid', true, v_order.notes, p_actor_id
  ) returning id into v_inv_id;

  for v_item in select * from public.sales_order_items where sales_order_id = p_order_id loop
    insert into public.sales_invoice_items (
      invoice_id, product_id, quantity, unit_price, discount_amount, tax_rate, line_total
    ) values (
      v_inv_id, v_item.product_id, v_item.quantity, v_item.unit_price,
      v_item.discount_amount, v_item.tax_rate, v_item.line_total
    );

    -- Release reservation back to available right before issuing movement, if reserved
    select reserved_qty into v_reserved
      from public.store_inventory
     where product_id = v_item.product_id and store_id = v_order.store_id
       for update;

    if coalesce(v_reserved, 0) >= v_item.quantity then
      update public.store_inventory
         set reserved_qty = reserved_qty - v_item.quantity,
             available_qty = available_qty + v_item.quantity
       where product_id = v_item.product_id and store_id = v_order.store_id;
    end if;

    perform public.record_stock_movement(
      v_item.product_id, v_order.store_id, 'sales_issued',
      0, v_item.quantity, 'sales_invoice', v_inv_id, v_inv_num,
      'Issued via Invoice ' || v_inv_num, p_actor_id
    );
  end loop;

  update public.sales_orders set status = 'completed', updated_at = now() where id = p_order_id;

  insert into public.audit_logs (user_id, action, record_type, record_id, new_values)
  values (p_actor_id, 'create_invoice', 'sales_invoice', v_inv_id::text, jsonb_build_object('invoice_number', v_inv_num, 'grand_total', v_order.grand_total));

  return v_inv_id;
end;
$$;

-- ============================================================================
-- TRANSACTIONAL PURCHASE ORDER RECEIPT
-- ============================================================================
create or replace function public.receive_purchase_order(
  p_po_id uuid,
  p_items jsonb,
  p_actor_id uuid,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po record;
  v_rec_id uuid;
  v_rec_num text;
  v_elem jsonb;
  v_po_item record;
  v_qty integer;
  v_all_received boolean := true;
  v_any_received boolean := false;
begin
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then
    raise exception 'Purchase order not found';
  end if;
  if v_po.status in ('draft', 'cancelled', 'rejected', 'received') then
    raise exception 'Purchase order cannot be received in status %', v_po.status;
  end if;

  v_rec_num := public.next_document_number('RCV');

  insert into public.purchase_receipts (receipt_number, purchase_order_id, store_id, received_by, notes)
  values (v_rec_num, p_po_id, v_po.destination_store_id, p_actor_id, p_notes)
  returning id into v_rec_id;

  for v_elem in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_elem->>'quantity')::integer;
    if v_qty <= 0 then continue; end if;

    select * into v_po_item
      from public.purchase_order_items
     where id = (v_elem->>'po_item_id')::uuid and purchase_order_id = p_po_id
       for update;

    if not found then
      raise exception 'PO item % not found', v_elem->>'po_item_id';
    end if;

    if v_po_item.received_qty + v_qty > v_po_item.quantity then
      raise exception 'Received quantity exceeds ordered quantity for product %', v_po_item.product_id;
    end if;

    update public.purchase_order_items
       set received_qty = received_qty + v_qty
     where id = v_po_item.id;

    insert into public.purchase_receipt_items (receipt_id, po_item_id, product_id, quantity_received)
    values (v_rec_id, v_po_item.id, v_po_item.product_id, v_qty);

    update public.store_inventory
       set incoming_qty = greatest(incoming_qty - v_qty, 0)
     where product_id = v_po_item.product_id and store_id = v_po.destination_store_id;

    perform public.record_stock_movement(
      v_po_item.product_id, v_po.destination_store_id, 'purchase_received',
      v_qty, 0, 'purchase_receipt', v_rec_id, v_rec_num,
      'Received against PO ' || v_po.po_number, p_actor_id
    );

    v_any_received := true;
  end loop;

  if not v_any_received then
    raise exception 'No valid received quantities provided';
  end if;

  select exists(
    select 1 from public.purchase_order_items
     where purchase_order_id = p_po_id and received_qty < quantity
  ) into v_all_received;
  v_all_received := not v_all_received;

  update public.purchase_orders
     set status = case when v_all_received then 'received'::public.purchase_order_status else 'partially_received'::public.purchase_order_status end,
         updated_at = now()
   where id = p_po_id;

  insert into public.audit_logs (user_id, action, record_type, record_id, new_values)
  values (p_actor_id, 'receive_purchase_order', 'purchase_order', p_po_id::text, jsonb_build_object('receipt_number', v_rec_num, 'fully_received', v_all_received));

  return v_rec_id;
end;
$$;
