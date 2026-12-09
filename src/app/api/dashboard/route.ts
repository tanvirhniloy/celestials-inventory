import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createServerSupabaseClient();
  const role = ctx.profile.role;

  if (role === "supplier") {
    const { data: pos } = await supabase
      .from("purchase_orders")
      .select("id, po_number, status, order_date, expected_delivery_date, grand_total, paid_amount, supplier_delivery_status")
      .order("created_at", { ascending: false });

    const list = pos ?? [];
    return NextResponse.json({
      role,
      kpis: {
        pendingOrders: list.filter((p) => p.status === "sent_to_supplier").length,
        confirmedOrders: list.filter((p) => p.status === "confirmed").length,
        inProgressOrders: list.filter((p) => p.status === "partially_received" || p.supplier_delivery_status === "in_transit").length,
        deliveredOrders: list.filter((p) => p.status === "received").length,
        rejectedOrders: list.filter((p) => p.status === "rejected").length,
      },
      recentOrders: list.slice(0, 10),
    });
  }

  const [
    { data: inventory },
    { data: products },
    { data: stores },
    { data: movements },
    { data: alerts },
    { data: salesInvoices },
    { data: salesOrders },
    { data: purchaseOrders },
    { data: customers },
    { data: suppliers },
    { data: transfers },
    { data: auditLogs },
  ] = await Promise.all([
    supabase
      .from("store_inventory")
      .select("*, product:products(id, sku, name, purchase_price, selling_price, reorder_level, category:categories(name)), store:stores(id, store_name)"),
    supabase.from("products").select("id, name, sku, status").eq("status", "active"),
    supabase.from("stores").select("id, store_name, status").eq("status", "active"),
    supabase
      .from("stock_movements")
      .select("*, product:products(name, sku), store:stores(store_name)")
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("stock_alerts")
      .select("*, product:products(name), store:stores(store_name)")
      .eq("is_resolved", false)
      .order("created_at", { ascending: false })
      .limit(12),
    role === "admin" || role === "shop_manager"
      ? supabase
          .from("sales_invoices")
          .select("*, customer:customers(name), store:stores(store_name), items:sales_invoice_items(quantity, line_total, product:products(name))")
          .order("invoice_date", { ascending: false })
      : Promise.resolve({ data: [] }),
    role === "admin" || role === "shop_manager"
      ? supabase.from("sales_orders").select("id, status, grand_total, order_date")
      : Promise.resolve({ data: [] }),
    role === "admin" || role === "stock_manager"
      ? supabase
          .from("purchase_orders")
          .select("*, supplier:suppliers(supplier_name), store:stores(store_name)")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    role === "admin" || role === "shop_manager"
      ? supabase.from("customers").select("id").eq("status", "active")
      : Promise.resolve({ data: [] }),
    role === "admin"
      ? supabase.from("suppliers").select("id").eq("status", "active")
      : Promise.resolve({ data: [] }),
    role === "admin" || role === "stock_manager"
      ? supabase.from("stock_transfers").select("id, status")
      : Promise.resolve({ data: [] }),
    role === "admin"
      ? supabase
          .from("audit_logs")
          .select("*, actor:profiles(full_name)")
          .order("created_at", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] }),
  ]);

  const invRows = inventory ?? [];
  const totalStockQuantity = invRows.reduce((s, r) => s + Number(r.total_qty ?? 0), 0);
  const availableStockQuantity = invRows.reduce((s, r) => s + Number(r.available_qty ?? 0), 0);
  const damagedStockQuantity = invRows.reduce((s, r) => s + Number(r.damaged_qty ?? 0), 0);
  const totalInventoryValue = invRows.reduce(
    (s, r) => s + Number(r.available_qty ?? 0) * Number(r.product?.purchase_price ?? 0),
    0
  );
  const lowStockCount = invRows.filter(
    (r) => r.available_qty > 0 && r.available_qty <= (r.product?.reorder_level ?? 10)
  ).length;
  const outOfStockCount = invRows.filter((r) => r.available_qty <= 0).length;

  const invoicesList = salesInvoices ?? [];
  const totalSales = invoicesList.reduce((s, i) => s + Number(i.grand_total ?? 0), 0);
  const outstandingPayments = invoicesList.reduce((s, i) => s + Number(i.due_amount ?? 0), 0);

  const poList = purchaseOrders ?? [];
  const totalPurchases = poList
    .filter((p) => p.status !== "cancelled" && p.status !== "rejected")
    .reduce((s, p) => s + Number(p.grand_total ?? 0), 0);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);
  const todaySales = invoicesList
    .filter((i) => String(i.invoice_date).startsWith(todayStr))
    .reduce((s, i) => s + Number(i.grand_total ?? 0), 0);
  const monthlySales = invoicesList
    .filter((i) => String(i.invoice_date).startsWith(monthStr))
    .reduce((s, i) => s + Number(i.grand_total ?? 0), 0);

  // Charts derived strictly from database records
  const monthlySeriesMap = new Map<string, { period: string; sales: number; purchases: number }>();
  for (const inv of invoicesList) {
    const key = String(inv.invoice_date).slice(0, 7);
    const cur = monthlySeriesMap.get(key) ?? { period: key, sales: 0, purchases: 0 };
    cur.sales += Number(inv.grand_total ?? 0);
    monthlySeriesMap.set(key, cur);
  }
  for (const po of poList) {
    const key = String(po.order_date).slice(0, 7);
    const cur = monthlySeriesMap.get(key) ?? { period: key, sales: 0, purchases: 0 };
    cur.purchases += Number(po.grand_total ?? 0);
    monthlySeriesMap.set(key, cur);
  }

  const categoryMap = new Map<string, number>();
  const storePerfMap = new Map<string, { store: string; sales: number; stockValue: number }>();
  for (const r of invRows) {
    const catName = r.product?.category?.name ?? "Uncategorized";
    categoryMap.set(catName, (categoryMap.get(catName) ?? 0) + Number(r.total_qty ?? 0));

    const stName = r.store?.store_name ?? "Store";
    const sp = storePerfMap.get(stName) ?? { store: stName, sales: 0, stockValue: 0 };
    sp.stockValue += Number(r.available_qty ?? 0) * Number(r.product?.purchase_price ?? 0);
    storePerfMap.set(stName, sp);
  }
  for (const inv of invoicesList) {
    const stName = inv.store?.store_name ?? "Store";
    const sp = storePerfMap.get(stName) ?? { store: stName, sales: 0, stockValue: 0 };
    sp.sales += Number(inv.grand_total ?? 0);
    storePerfMap.set(stName, sp);
  }

  const topProductsMap = new Map<string, { product: string; qty: number; revenue: number }>();
  for (const inv of invoicesList) {
    for (const it of inv.items ?? []) {
      const name = it.product?.name ?? "Product";
      const cur = topProductsMap.get(name) ?? { product: name, qty: 0, revenue: 0 };
      cur.qty += Number(it.quantity ?? 0);
      cur.revenue += Number(it.line_total ?? 0);
      topProductsMap.set(name, cur);
    }
  }

  return NextResponse.json({
    role,
    kpis: {
      totalSales,
      totalPurchases,
      todaySales,
      monthlySales,
      totalProducts: (products ?? []).length,
      totalStockQuantity,
      availableStockQuantity,
      damagedStockQuantity,
      totalInventoryValue,
      totalCustomers: (customers ?? []).length,
      totalSuppliers: (suppliers ?? []).length,
      totalStores: (stores ?? []).length,
      totalInvoices: invoicesList.length,
      pendingPurchaseOrders: poList.filter((p) =>
        ["draft", "submitted", "approved", "sent_to_supplier", "confirmed"].includes(p.status)
      ).length,
      pendingSalesOrders: (salesOrders ?? []).filter((s) =>
        ["draft", "pending_approval", "approved", "processing"].includes(s.status)
      ).length,
      pendingTransfers: (transfers ?? []).filter((t) =>
        ["pending", "approved", "in_transit"].includes(t.status)
      ).length,
      lowStockCount,
      outOfStockCount,
      outstandingPayments,
    },
    charts: {
      salesVsPurchases: Array.from(monthlySeriesMap.values()).sort((a, b) =>
        a.period.localeCompare(b.period)
      ),
      inventoryByCategory: Array.from(categoryMap.entries()).map(([name, value]) => ({
        name,
        value,
      })),
      storePerformance: Array.from(storePerfMap.values()),
      topSellingProducts: Array.from(topProductsMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6),
    },
    recentInvoices: invoicesList.slice(0, 6),
    recentPurchaseOrders: poList.slice(0, 6),
    recentMovements: movements ?? [],
    lowStockAlerts: alerts ?? [],
    recentActivities: auditLogs ?? [],
  });
}
