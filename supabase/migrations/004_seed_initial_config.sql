-- Celestials Inventory — 004 Initial System Configuration (No fake business data)

insert into public.roles (key, name, description) values
  ('admin', 'Admin', 'Full system governance, approvals, reporting, users, and settings'),
  ('stock_manager', 'Stock Manager', 'Warehouse & store inventory, receiving, transfers, and adjustments'),
  ('shop_manager', 'Shop Manager', 'Daily store sales orders, invoicing, customer management, and returns'),
  ('supplier', 'Supplier', 'Restricted external vendor portal for assigned purchase orders and deliveries')
on conflict (key) do nothing;

insert into public.permissions (code, module, description) values
  ('dashboard.admin', 'dashboard', 'View enterprise-wide dashboards'),
  ('users.manage', 'users', 'Create, edit, deactivate users and assign roles/stores'),
  ('stores.manage', 'inventory', 'Create and manage stores and store staff'),
  ('products.manage', 'inventory', 'Add, edit, and archive products and categories'),
  ('inventory.receive', 'inventory', 'Receive purchased stock and record entries'),
  ('inventory.adjust', 'inventory', 'Create and approve stock adjustments'),
  ('inventory.transfer', 'inventory', 'Create, approve, dispatch, and receive transfers'),
  ('sales.manage', 'documents', 'Create sales orders, invoices, delivery notes, and credit notes'),
  ('purchases.manage', 'documents', 'Create and approve purchase orders'),
  ('supplier.portal', 'supplier', 'Confirm/reject assigned POs and update delivery status'),
  ('reports.view', 'reports', 'View and export financial and inventory reports'),
  ('settings.manage', 'settings', 'Edit company settings and approval workflows'),
  ('audit.view', 'audit', 'View system audit trail')
on conflict (code) do nothing;

insert into public.role_permissions (role_key, permission_code)
select 'admin', code from public.permissions
on conflict do nothing;

insert into public.role_permissions (role_key, permission_code) values
  ('stock_manager', 'inventory.receive'),
  ('stock_manager', 'inventory.adjust'),
  ('stock_manager', 'inventory.transfer'),
  ('stock_manager', 'reports.view'),
  ('shop_manager', 'sales.manage'),
  ('shop_manager', 'inventory.transfer'),
  ('shop_manager', 'reports.view'),
  ('supplier', 'supplier.portal')
on conflict do nothing;

insert into public.company_settings (
  company_name, default_currency, timezone, invoice_prefix, po_prefix, so_prefix, dn_prefix, cn_prefix
)
select 'The Celestials', 'USD', 'UTC', 'INV', 'PO', 'SO', 'DN', 'CN'
where not exists (select 1 from public.company_settings);

insert into public.document_sequences (doc_type, prefix, last_number, padding) values
  ('SO', 'SO', 0, 5),
  ('PO', 'PO', 0, 5),
  ('INV', 'INV', 0, 5),
  ('DN', 'DN', 0, 5),
  ('CN', 'CN', 0, 5),
  ('TRF', 'TRF', 0, 5),
  ('ADJ', 'ADJ', 0, 5),
  ('MOV', 'MOV', 0, 6),
  ('RCV', 'RCV', 0, 5),
  ('PAY', 'PAY', 0, 5),
  ('CUS', 'CUS', 0, 5),
  ('SUP', 'SUP', 0, 5),
  ('PRD', 'PRD', 0, 5),
  ('CAT', 'CAT', 0, 4)
on conflict (doc_type) do nothing;
