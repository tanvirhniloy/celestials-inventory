import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { computeStockIntelligence } from "@/lib/intelligence";

export async function GET(req: Request) {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const { searchParams } = new URL(req.url);
    const deadDaysParam = Number(searchParams.get("deadStockDays") || 0);

    const supabase = await createServerSupabaseClient();
    const [{ data: settings }, { data: invRows }, { data: movRows }] =
      await Promise.all([
        supabase.from("company_settings").select("dead_stock_days").limit(1).maybeSingle(),
        supabase
          .from("store_inventory")
          .select("*, product:products(id, sku, name, reorder_level, min_stock, max_stock, purchase_price, preferred_supplier_id, preferred_supplier:suppliers(lead_time_days)), store:stores(id, store_name)"),
        supabase
          .from("stock_movements")
          .select("id, product_id, store_id, movement_type, qty_in, qty_out, previous_balance, new_balance, reason, created_at")
          .order("created_at", { ascending: false })
          .limit(1500),
      ]);

    const deadStockThresholdDays =
      deadDaysParam > 0 ? deadDaysParam : settings?.dead_stock_days ?? 60;

    const inventory = (invRows ?? []).map((r) => ({
      productId: r.product_id,
      sku: r.product?.sku ?? "",
      productName: r.product?.name ?? "",
      storeId: r.store_id,
      storeName: r.store?.store_name ?? "",
      availableQty: r.available_qty,
      reservedQty: r.reserved_qty,
      incomingQty: r.incoming_qty,
      damagedQty: r.damaged_qty,
      reorderLevel: r.product?.reorder_level ?? 10,
      minStock: r.product?.min_stock ?? 5,
      maxStock: r.product?.max_stock ?? 500,
      purchasePrice: Number(r.product?.purchase_price ?? 0),
      preferredSupplierId: r.product?.preferred_supplier_id ?? null,
      supplierLeadTimeDays: r.product?.preferred_supplier?.lead_time_days ?? 7,
    }));

    const movements = (movRows ?? []).map((m) => ({
      id: m.id,
      productId: m.product_id,
      storeId: m.store_id,
      movementType: m.movement_type,
      qtyIn: m.qty_in,
      qtyOut: m.qty_out,
      previousBalance: m.previous_balance,
      newBalance: m.new_balance,
      reason: m.reason,
      createdAt: m.created_at,
    }));

    const intelligence = computeStockIntelligence({
      inventory,
      movements,
      deadStockThresholdDays,
    });

    return NextResponse.json({ deadStockThresholdDays, ...intelligence });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}
