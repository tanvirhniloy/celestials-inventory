import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessStore, requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const openingStockSchema = z.object({
  product_id: z.string().uuid(),
  store_id: z.string().uuid(),
  quantity: z.coerce.number().int().positive(),
  reason: z.string().optional(),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const supabase = await createServerSupabaseClient();

    const [{ data: inventory }, { data: movements }, { data: alerts }] =
      await Promise.all([
        supabase
          .from("store_inventory")
          .select("*, product:products(*, category:categories(id, name)), store:stores(id, store_code, store_name)")
          .order("updated_at", { ascending: false }),
        supabase
          .from("stock_movements")
          .select("*, product:products(sku, name), store:stores(store_code, store_name), actor:profiles(full_name)")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("stock_alerts")
          .select("*, product:products(sku, name), store:stores(store_name)")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

    return NextResponse.json({
      inventory: inventory ?? [],
      movements: movements ?? [],
      alerts: alerts ?? [],
    });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager"]);
    const body = openingStockSchema.parse(await req.json());
    if (!canAccessStore(ctx, body.store_id)) {
      return NextResponse.json({ error: "Store access denied" }, { status: 403 });
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("record_stock_movement", {
      p_product_id: body.product_id,
      p_store_id: body.store_id,
      p_movement_type: "opening_stock",
      p_qty_in: body.quantity,
      p_qty_out: 0,
      p_reference_type: "opening_stock",
      p_reference_id: null,
      p_reference_document: "OPENING",
      p_reason: body.reason || "Opening stock entry",
      p_actor_id: ctx.userId,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ movementId: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
