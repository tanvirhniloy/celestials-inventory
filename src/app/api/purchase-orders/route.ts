import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { roundMoney } from "@/lib/utils";

const poSchema = z.object({
  supplier_id: z.string().uuid(),
  destination_store_id: z.string().uuid(),
  expected_delivery_date: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  submit: z.boolean().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.coerce.number().int().positive(),
        unit_price: z.coerce.number().min(0),
        discount_amount: z.coerce.number().min(0).default(0),
        tax_rate: z.coerce.number().min(0).default(0),
      })
    )
    .min(1),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "supplier"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("purchase_orders")
      .select("*, supplier:suppliers(id, supplier_name, company_name, address), store:stores(id, store_name), items:purchase_order_items(*, product:products(id, sku, name))")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ orders: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin"]);
    const body = poSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();

    const { data: poNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "PO",
    });

    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;

    const preparedItems = body.items.map((it) => {
      const gross = roundMoney(it.quantity * it.unit_price);
      const disc = roundMoney(it.discount_amount);
      const net = roundMoney(Math.max(gross - disc, 0));
      const tax = roundMoney(net * (it.tax_rate / 100));
      const lineTotal = roundMoney(net + tax);
      subtotal = roundMoney(subtotal + gross);
      discountTotal = roundMoney(discountTotal + disc);
      taxTotal = roundMoney(taxTotal + tax);
      return { ...it, line_total: lineTotal };
    });

    const grandTotal = roundMoney(subtotal - discountTotal + taxTotal);

    const { data: po, error } = await supabase
      .from("purchase_orders")
      .insert({
        po_number: poNum || `PO-${Date.now()}`,
        supplier_id: body.supplier_id,
        destination_store_id: body.destination_store_id,
        expected_delivery_date: body.expected_delivery_date || null,
        subtotal,
        discount_amount: discountTotal,
        tax_amount: taxTotal,
        grand_total: grandTotal,
        notes: body.notes || null,
        status: body.submit ? "submitted" : "draft",
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error || !po) {
      return NextResponse.json({ error: error?.message || "Failed to create PO" }, { status: 400 });
    }

    const { error: itemsErr } = await supabase.from("purchase_order_items").insert(
      preparedItems.map((it) => ({
        purchase_order_id: po.id,
        product_id: it.product_id,
        quantity: it.quantity,
        unit_price: it.unit_price,
        discount_amount: it.discount_amount,
        tax_rate: it.tax_rate,
        line_total: it.line_total,
      }))
    );

    if (itemsErr) {
      await supabase.from("purchase_orders").delete().eq("id", po.id);
      return NextResponse.json({ error: itemsErr.message }, { status: 400 });
    }

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "create_purchase_order",
      record_type: "purchase_order",
      record_id: po.id,
      new_values: { po_number: po.po_number, grand_total: grandTotal },
    });

    return NextResponse.json({ order: po }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager", "supplier"]);
    const body = await req.json();
    const { id, action } = body as {
      id: string;
      action:
        | "approve"
        | "send_to_supplier"
        | "supplier_confirm"
        | "supplier_reject"
        | "supplier_delivery_update"
        | "receive"
        | "cancel";
      receivedItems?: { po_item_id: string; quantity: number }[];
      deliveryStatus?: string;
      deliveryDocUrl?: string;
      notes?: string;
    };

    const supabase = await createServerSupabaseClient();

    if (ctx.profile.role === "supplier") {
      if (!["supplier_confirm", "supplier_reject", "supplier_delivery_update"].includes(action)) {
        return NextResponse.json({ error: "Action forbidden for supplier" }, { status: 403 });
      }
      if (action === "supplier_confirm") {
        const { error } = await supabase
          .from("purchase_orders")
          .update({ status: "confirmed", updated_at: new Date().toISOString() })
          .eq("id", id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      } else if (action === "supplier_reject") {
        const { error } = await supabase
          .from("purchase_orders")
          .update({
            status: "rejected",
            supplier_notes: body.notes || "Rejected by supplier",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      } else if (action === "supplier_delivery_update") {
        const { error } = await supabase
          .from("purchase_orders")
          .update({
            supplier_delivery_status: body.deliveryStatus || "in_transit",
            supplier_delivery_doc_url: body.deliveryDocUrl || null,
            supplier_notes: body.notes || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "receive") {
      let itemsToReceive = body.receivedItems ?? [];
      if (itemsToReceive.length === 0) {
        const { data: dbItems } = await supabase
          .from("purchase_order_items")
          .select("id, quantity, received_qty")
          .eq("purchase_order_id", id);
        itemsToReceive = (dbItems ?? [])
          .filter((it) => it.received_qty < it.quantity)
          .map((it) => ({
            po_item_id: it.id,
            quantity: it.quantity - it.received_qty,
          }));
      }

      if (itemsToReceive.length === 0) {
        return NextResponse.json(
          {
            error:
              "This purchase order has no receivable line items. If it was created before running migration 005, please cancel it, run 005_fix_rls_write_policies.sql in Supabase, and create a new Purchase Order.",
          },
          { status: 400 }
        );
      }

      const { data: receiptId, error } = await supabase.rpc("receive_purchase_order", {
        p_po_id: id,
        p_items: itemsToReceive,
        p_actor_id: ctx.userId,
        p_notes: body.notes || null,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ receiptId });
    }

    if (ctx.profile.role !== "admin") {
      return NextResponse.json({ error: "Admin role required" }, { status: 403 });
    }

    if (action === "approve") {
      const { error } = await supabase
        .from("purchase_orders")
        .update({ status: "approved", approved_by: ctx.userId, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else if (action === "send_to_supplier") {
      const { data: poItems } = await supabase
        .from("purchase_order_items")
        .select("product_id, quantity")
        .eq("purchase_order_id", id);
      const { data: po } = await supabase
        .from("purchase_orders")
        .select("destination_store_id")
        .eq("id", id)
        .single();

      if (po && poItems && poItems.length > 0) {
        const adminClient = createAdminSupabaseClient();
        for (const it of poItems) {
          await adminClient.from("store_inventory").upsert(
            {
              product_id: it.product_id,
              store_id: po.destination_store_id,
            },
            { onConflict: "product_id,store_id", ignoreDuplicates: true }
          );
          const { data: cur } = await adminClient
            .from("store_inventory")
            .select("incoming_qty")
            .eq("product_id", it.product_id)
            .eq("store_id", po.destination_store_id)
            .single();
          await adminClient
            .from("store_inventory")
            .update({ incoming_qty: (cur?.incoming_qty ?? 0) + it.quantity })
            .eq("product_id", it.product_id)
            .eq("store_id", po.destination_store_id);
        }
      }

      const { error } = await supabase
        .from("purchase_orders")
        .update({ status: "sent_to_supplier", updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else if (action === "supplier_confirm") {
      const { error } = await supabase
        .from("purchase_orders")
        .update({ status: "confirmed", updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else if (action === "supplier_reject") {
      const { error } = await supabase
        .from("purchase_orders")
        .update({
          status: "rejected",
          supplier_notes: body.notes || "Rejected",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else if (action === "cancel") {
      const { error } = await supabase
        .from("purchase_orders")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      return NextResponse.json({ error: "Unsupported purchase order action" }, { status: 400 });
    }

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: `po_${action}`,
      record_type: "purchase_order",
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
