import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessStore, requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const adjSchema = z.object({
  store_id: z.string().uuid(),
  product_id: z.string().uuid(),
  quantity_delta: z.coerce.number().int().refine((n) => n !== 0),
  reason: z.enum([
    "physical_stock_count",
    "damaged_product",
    "missing_product",
    "data_correction",
    "expired_product",
    "other",
  ]),
  notes: z.string().optional(),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("stock_adjustments")
      .select("*, store:stores(store_name), product:products(sku, name), requester:profiles!stock_adjustments_requested_by_fkey(full_name)")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ adjustments: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager"]);
    const body = adjSchema.parse(await req.json());
    if (!canAccessStore(ctx, body.store_id)) {
      return NextResponse.json({ error: "Store access denied" }, { status: 403 });
    }

    const supabase = await createServerSupabaseClient();
    const { data: adjNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "ADJ",
    });

    const { data, error } = await supabase
      .from("stock_adjustments")
      .insert({
        adjustment_number: adjNum || `ADJ-${Date.now()}`,
        store_id: body.store_id,
        product_id: body.product_id,
        quantity_delta: body.quantity_delta,
        reason: body.reason,
        notes: body.notes || null,
        status: ctx.profile.role === "admin" ? "approved" : "pending",
        requested_by: ctx.userId,
        approved_by: ctx.profile.role === "admin" ? ctx.userId : null,
        approved_at: ctx.profile.role === "admin" ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || "Failed" }, { status: 400 });
    }

    if (ctx.profile.role === "admin") {
      const mType = body.reason === "damaged_product" ? "damaged_stock" : "stock_adjustment";
      await supabase.rpc("record_stock_movement", {
        p_product_id: body.product_id,
        p_store_id: body.store_id,
        p_movement_type: mType,
        p_qty_in: body.quantity_delta > 0 ? body.quantity_delta : 0,
        p_qty_out: body.quantity_delta < 0 ? Math.abs(body.quantity_delta) : 0,
        p_reference_type: "stock_adjustment",
        p_reference_id: data.id,
        p_reference_document: data.adjustment_number,
        p_reason: body.notes || body.reason,
        p_actor_id: ctx.userId,
      });
    }

    return NextResponse.json({ adjustment: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRoles(["admin"]);
    const { id, approve } = (await req.json()) as { id: string; approve: boolean };
    const supabase = await createServerSupabaseClient();

    const { data: adj } = await supabase
      .from("stock_adjustments")
      .select("*")
      .eq("id", id)
      .single();

    if (!adj || adj.status !== "pending") {
      return NextResponse.json({ error: "Adjustment not pending" }, { status: 400 });
    }

    if (approve) {
      const mType = adj.reason === "damaged_product" ? "damaged_stock" : "stock_adjustment";
      const { error } = await supabase.rpc("record_stock_movement", {
        p_product_id: adj.product_id,
        p_store_id: adj.store_id,
        p_movement_type: mType,
        p_qty_in: adj.quantity_delta > 0 ? adj.quantity_delta : 0,
        p_qty_out: adj.quantity_delta < 0 ? Math.abs(adj.quantity_delta) : 0,
        p_reference_type: "stock_adjustment",
        p_reference_id: adj.id,
        p_reference_document: adj.adjustment_number,
        p_reason: adj.notes || adj.reason,
        p_actor_id: ctx.userId,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await supabase
      .from("stock_adjustments")
      .update({
        status: approve ? "approved" : "rejected",
        approved_by: ctx.userId,
        approved_at: new Date().toISOString(),
      })
      .eq("id", id);

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: approve ? "approve_stock_adjustment" : "reject_stock_adjustment",
      record_type: "stock_adjustment",
      record_id: id,
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Forbidden" },
      { status: 403 }
    );
  }
}
