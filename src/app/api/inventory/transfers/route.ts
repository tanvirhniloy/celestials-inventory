import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessStore, requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const createTransferSchema = z.object({
  source_store_id: z.string().uuid(),
  destination_store_id: z.string().uuid(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .min(1),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("stock_transfers")
      .select("*, source_store:stores!stock_transfers_source_store_id_fkey(id, store_name), destination_store:stores!stock_transfers_destination_store_id_fkey(id, store_name), items:stock_transfer_items(*, product:products(sku, name))")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ transfers: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const body = createTransferSchema.parse(await req.json());

    if (body.source_store_id === body.destination_store_id) {
      return NextResponse.json(
        { error: "Source and destination stores must differ" },
        { status: 400 }
      );
    }

    if (!canAccessStore(ctx, body.source_store_id) && !canAccessStore(ctx, body.destination_store_id)) {
      return NextResponse.json({ error: "Store access denied" }, { status: 403 });
    }

    const supabase = await createServerSupabaseClient();
    const { data: trfNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "TRF",
    });

    const { data: transfer, error } = await supabase
      .from("stock_transfers")
      .insert({
        transfer_number: trfNum || `TRF-${Date.now()}`,
        source_store_id: body.source_store_id,
        destination_store_id: body.destination_store_id,
        status: "pending",
        notes: body.notes || null,
        requested_by: ctx.userId,
      })
      .select()
      .single();

    if (error || !transfer) {
      return NextResponse.json({ error: error?.message || "Failed" }, { status: 400 });
    }

    await supabase.from("stock_transfer_items").insert(
      body.items.map((it) => ({
        transfer_id: transfer.id,
        product_id: it.product_id,
        requested_qty: it.quantity,
      }))
    );

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "create_stock_transfer",
      record_type: "stock_transfer",
      record_id: transfer.id,
      new_values: { transfer_number: transfer.transfer_number },
    });

    return NextResponse.json({ transfer }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager"]);
    const { id, action } = (await req.json()) as {
      id: string;
      action: "approve" | "reject" | "dispatch" | "receive" | "cancel";
    };

    const supabase = await createServerSupabaseClient();
    const { data: trf } = await supabase
      .from("stock_transfers")
      .select("*, items:stock_transfer_items(*)")
      .eq("id", id)
      .single();

    if (!trf) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (action === "approve" && ctx.profile.role !== "admin") {
      return NextResponse.json({ error: "Only Admin can approve transfers" }, { status: 403 });
    }

    if (action === "approve") {
      await supabase
        .from("stock_transfers")
        .update({ status: "approved", approved_by: ctx.userId, approved_at: new Date().toISOString() })
        .eq("id", id);
    } else if (action === "reject" || action === "cancel") {
      await supabase
        .from("stock_transfers")
        .update({ status: action === "reject" ? "rejected" : "cancelled" })
        .eq("id", id);
    } else if (action === "dispatch") {
      for (const item of trf.items ?? []) {
        const { error } = await supabase.rpc("record_stock_movement", {
          p_product_id: item.product_id,
          p_store_id: trf.source_store_id,
          p_movement_type: "store_transfer",
          p_qty_in: 0,
          p_qty_out: item.requested_qty,
          p_reference_type: "stock_transfer",
          p_reference_id: trf.id,
          p_reference_document: trf.transfer_number,
          p_reason: `Dispatched transfer ${trf.transfer_number}`,
          p_actor_id: ctx.userId,
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        await supabase
          .from("stock_transfer_items")
          .update({ dispatched_qty: item.requested_qty })
          .eq("id", item.id);
      }
      await supabase
        .from("stock_transfers")
        .update({ status: "in_transit", dispatched_by: ctx.userId, dispatched_at: new Date().toISOString() })
        .eq("id", id);
    } else if (action === "receive") {
      for (const item of trf.items ?? []) {
        const qty = item.dispatched_qty || item.requested_qty;
        const { error } = await supabase.rpc("record_stock_movement", {
          p_product_id: item.product_id,
          p_store_id: trf.destination_store_id,
          p_movement_type: "store_transfer",
          p_qty_in: qty,
          p_qty_out: 0,
          p_reference_type: "stock_transfer",
          p_reference_id: trf.id,
          p_reference_document: trf.transfer_number,
          p_reason: `Received transfer ${trf.transfer_number}`,
          p_actor_id: ctx.userId,
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        await supabase
          .from("stock_transfer_items")
          .update({ received_qty: qty })
          .eq("id", item.id);
      }
      await supabase
        .from("stock_transfers")
        .update({ status: "completed", received_by: ctx.userId, received_at: new Date().toISOString() })
        .eq("id", id);
    }

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: `transfer_${action}`,
      record_type: "stock_transfer",
      record_id: id,
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
