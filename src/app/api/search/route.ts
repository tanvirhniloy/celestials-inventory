import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json({ results: [] });

  const supabase = await createServerSupabaseClient();
  const pattern = `%${q}%`;
  const results: { id: string; type: string; title: string; subtitle: string; href: string }[] = [];

  if (ctx.profile.role === "supplier") {
    const { data: pos } = await supabase
      .from("purchase_orders")
      .select("id, po_number, status")
      .ilike("po_number", pattern)
      .limit(8);
    for (const po of pos ?? []) {
      results.push({
        id: po.id,
        type: "Purchase Order",
        title: po.po_number,
        subtitle: po.status,
        href: "/documents/purchase-orders",
      });
    }
    return NextResponse.json({ results });
  }

  const { data: products } = await supabase
    .from("products")
    .select("id, sku, name, barcode")
    .or(`name.ilike.${pattern},sku.ilike.${pattern},barcode.ilike.${pattern}`)
    .limit(6);
  for (const p of products ?? []) {
    results.push({
      id: p.id,
      type: "Product",
      title: p.name,
      subtitle: `SKU: ${p.sku}${p.barcode ? ` · ${p.barcode}` : ""}`,
      href: "/inventory",
    });
  }

  if (ctx.profile.role === "admin" || ctx.profile.role === "shop_manager") {
    const { data: customers } = await supabase
      .from("customers")
      .select("id, name, customer_code, email")
      .or(`name.ilike.${pattern},customer_code.ilike.${pattern},email.ilike.${pattern}`)
      .limit(5);
    for (const c of customers ?? []) {
      results.push({
        id: c.id,
        type: "Customer",
        title: c.name,
        subtitle: `${c.customer_code}${c.email ? ` · ${c.email}` : ""}`,
        href: "/accounts/customers",
      });
    }

    const { data: sos } = await supabase
      .from("sales_orders")
      .select("id, order_number, status")
      .ilike("order_number", pattern)
      .limit(5);
    for (const s of sos ?? []) {
      results.push({
        id: s.id,
        type: "Sales Order",
        title: s.order_number,
        subtitle: s.status,
        href: "/documents/sales-orders",
      });
    }

    const { data: invs } = await supabase
      .from("sales_invoices")
      .select("id, invoice_number, payment_status")
      .ilike("invoice_number", pattern)
      .limit(5);
    for (const inv of invs ?? []) {
      results.push({
        id: inv.id,
        type: "Invoice",
        title: inv.invoice_number,
        subtitle: inv.payment_status,
        href: "/documents/invoices",
      });
    }
  }

  if (ctx.profile.role === "admin" || ctx.profile.role === "stock_manager") {
    const { data: suppliers } = await supabase
      .from("suppliers")
      .select("id, supplier_name, company_name")
      .or(`supplier_name.ilike.${pattern},company_name.ilike.${pattern}`)
      .limit(5);
    for (const s of suppliers ?? []) {
      results.push({
        id: s.id,
        type: "Supplier",
        title: s.supplier_name,
        subtitle: s.company_name,
        href: "/accounts/suppliers",
      });
    }

    const { data: pos } = await supabase
      .from("purchase_orders")
      .select("id, po_number, status")
      .ilike("po_number", pattern)
      .limit(5);
    for (const po of pos ?? []) {
      results.push({
        id: po.id,
        type: "Purchase Order",
        title: po.po_number,
        subtitle: po.status,
        href: "/documents/purchase-orders",
      });
    }
  }

  const { data: stores } = await supabase
    .from("stores")
    .select("id, store_name, store_code")
    .or(`store_name.ilike.${pattern},store_code.ilike.${pattern}`)
    .limit(4);
  for (const st of stores ?? []) {
    results.push({
      id: st.id,
      type: "Store",
      title: st.store_name,
      subtitle: st.store_code,
      href: "/inventory/stores",
    });
  }

  return NextResponse.json({ results });
}
