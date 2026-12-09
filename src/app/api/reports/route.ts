import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const storeId = searchParams.get("storeId");

    const supabase = await createServerSupabaseClient();

    let invQuery = supabase
      .from("store_inventory")
      .select("*, product:products(sku, name, purchase_price, selling_price, reorder_level, max_stock, category:categories(name)), store:stores(id, store_name)");
    if (storeId) invQuery = invQuery.eq("store_id", storeId);

    let movQuery = supabase
      .from("stock_movements")
      .select("*, product:products(sku, name), store:stores(store_name)")
      .order("created_at", { ascending: false });
    if (storeId) movQuery = movQuery.eq("store_id", storeId);
    if (startDate) movQuery = movQuery.gte("created_at", startDate);
    if (endDate) movQuery = movQuery.lte("created_at", `${endDate}T23:59:59`);

    const canViewSales = ctx.profile.role === "admin" || ctx.profile.role === "shop_manager";
    const canViewPurchases = ctx.profile.role === "admin" || ctx.profile.role === "stock_manager";

    let invSalesQuery = supabase
      .from("sales_invoices")
      .select("*, customer:customers(name), store:stores(store_name), items:sales_invoice_items(quantity, unit_price, line_total, product:products(name, purchase_price, category:categories(name)))")
      .order("invoice_date", { ascending: false });
    if (storeId) invSalesQuery = invSalesQuery.eq("store_id", storeId);
    if (startDate) invSalesQuery = invSalesQuery.gte("invoice_date", startDate);
    if (endDate) invSalesQuery = invSalesQuery.lte("invoice_date", endDate);

    let poQuery = supabase
      .from("purchase_orders")
      .select("*, supplier:suppliers(supplier_name), store:stores(store_name)")
      .order("order_date", { ascending: false });
    if (storeId) poQuery = poQuery.eq("destination_store_id", storeId);
    if (startDate) poQuery = poQuery.gte("order_date", startDate);
    if (endDate) poQuery = poQuery.lte("order_date", endDate);

    const [{ data: inventory }, { data: movements }, { data: salesInvoices }, { data: purchaseOrders }, { data: creditNotes }] =
      await Promise.all([
        invQuery,
        movQuery.limit(500),
        canViewSales ? invSalesQuery : Promise.resolve({ data: [] }),
        canViewPurchases ? poQuery : Promise.resolve({ data: [] }),
        canViewSales
          ? supabase.from("credit_notes").select("*, customer:customers(name), store:stores(store_name)")
          : Promise.resolve({ data: [] }),
      ]);

    const invList = inventory ?? [];
    const salesList = salesInvoices ?? [];
    const poList = purchaseOrders ?? [];

    const totalRevenue = salesList.reduce((s, i) => s + Number(i.grand_total ?? 0), 0);
    const totalCustomerOutstanding = salesList.reduce((s, i) => s + Number(i.due_amount ?? 0), 0);
    const totalPurchaseExpenses = poList
      .filter((p) => p.status !== "cancelled" && p.status !== "rejected")
      .reduce((s, p) => s + Number(p.grand_total ?? 0), 0);
    const totalSupplierOutstanding = poList
      .filter((p) => p.status !== "cancelled" && p.status !== "rejected")
      .reduce((s, p) => s + Math.max(Number(p.grand_total ?? 0) - Number(p.paid_amount ?? 0), 0), 0);

    let cogs = 0;
    for (const inv of salesList) {
      for (const it of inv.items ?? []) {
        cogs += Number(it.quantity ?? 0) * Number(it.product?.purchase_price ?? 0);
      }
    }

    return NextResponse.json({
      inventory: invList,
      movements: movements ?? [],
      salesInvoices: salesList,
      purchaseOrders: poList,
      creditNotes: creditNotes ?? [],
      financialSummary: {
        totalRevenue,
        totalPurchaseExpenses,
        totalCustomerOutstanding,
        totalSupplierOutstanding,
        estimatedCogs: cogs,
        grossProfit: totalRevenue - cogs,
      },
    });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}
