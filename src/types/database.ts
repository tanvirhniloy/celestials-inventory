export type UserRole = "admin" | "stock_manager" | "shop_manager" | "supplier";

export type EntityStatus = "active" | "archived" | "inactive";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: UserRole;
  can_manage_products: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Store {
  id: string;
  store_code: string;
  store_name: string;
  address: string | null;
  phone: string | null;
  manager_id: string | null;
  description: string | null;
  status: EntityStatus;
  created_at: string;
}

export interface Customer {
  id: string;
  customer_code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  customer_type: string;
  company_name: string | null;
  notes: string | null;
  status: EntityStatus;
  created_at: string;
}

export interface Supplier {
  id: string;
  supplier_code: string;
  supplier_name: string;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  lead_time_days: number;
  notes: string | null;
  user_id: string | null;
  status: EntityStatus;
  created_at: string;
}

export interface Category {
  id: string;
  category_code: string;
  name: string;
  description: string | null;
  parent_id: string | null;
  image_url: string | null;
  status: EntityStatus;
  created_at: string;
}

export interface Product {
  id: string;
  product_code: string;
  sku: string;
  barcode: string | null;
  name: string;
  image_url: string | null;
  category_id: string | null;
  brand: string | null;
  model: string | null;
  description: string | null;
  unit_of_measurement: string;
  purchase_price: number;
  selling_price: number;
  reorder_level: number;
  min_stock: number;
  max_stock: number;
  preferred_supplier_id: string | null;
  status: EntityStatus;
  created_at: string;
}

export interface StoreInventoryRow {
  id: string;
  product_id: string;
  store_id: string;
  available_qty: number;
  reserved_qty: number;
  damaged_qty: number;
  incoming_qty: number;
  total_qty: number;
  updated_at: string;
  product?: Product & { category?: Category | null };
  store?: Store;
}

export interface CompanySettings {
  id: string;
  company_name: string;
  company_logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  registration_number: string | null;
  tax_id: string | null;
  default_currency: string;
  timezone: string;
  invoice_prefix: string;
  po_prefix: string;
  so_prefix: string;
  dn_prefix: string;
  cn_prefix: string;
  financial_year_start_month: number;
  reserve_stock_on_order_confirm: boolean;
  allow_negative_stock: boolean;
  require_so_approval: boolean;
  require_po_approval: boolean;
  require_adjustment_approval: boolean;
  require_transfer_approval: boolean;
  dead_stock_days: number;
  notify_low_stock: boolean;
  notify_overdue_invoices: boolean;
}
