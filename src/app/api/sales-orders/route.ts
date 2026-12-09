import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessStore, requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { roundMoney } from "@/lib/utils";

const soSchema = z.object({
  customer_id: z.string().uuid(),
  store_id: z.string().uuid(),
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
    await requireRoles(["admin", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("sales_orders")
      .select("*, customer:customers(id, name, address), store:stores(id, store_name), items:sales_order_items(*, product:products(id, sku, name))")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ orders: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "shop_manager"]);
    const body = soSchema.parse(await req.json());
    if (!canAccessStore(ctx, body.store_id)) {
      return NextResponse.json({ error: "Store access denied" }, { status: 403 });
    }

    const supabase = await createServerSupabaseClient();
    const { data: orderNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "SO",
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

    const { data: order, error } = await supabase
      .from("sales_orders")
      .insert({
        order_number: orderNum || `SO-${Date.now()}`,
        customer_id: body.customer_id,
        store_id: body.store_id,
        expected_delivery_date: body.expected_delivery_date || null,
        subtotal,
        discount_amount: discountTotal,
        tax_amount: taxTotal,
        grand_total: grandTotal,
        notes: body.notes || null,
        status: body.submit ? "pending_approval" : "draft",
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error || !order) {
      return NextResponse.json({ error: error?.message || "Failed" }, { status: 400 });
    }

    await supabase.from("sales_order_items").insert(
      preparedItems.map((it) => ({
        sales_order_id: order.id,
        product_id: it.product_id,
        quantity: it.quantity,
        unit_price: it.unit_price,
        discount_amount: it.discount_amount,
        tax_rate: it.tax_rate,
        line_total: it.line_total,
      }))
    );

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "create_sales_order",
      record_type: "sales_order",
      record_id: order.id,
      new_values: { order_number: order.order_number, grand_total: grandTotal },
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "shop_manager"]);
    const { id, action } = (await req.json()) as {
      id: string;
      action: "approve" | "cancel" | "convert_to_invoice";
    };

    const supabase = await createServerSupabaseClient();

    if (action === "approve") {
      const { error } = await supabase.rpc("confirm_sales_order", {
        p_order_id: id,
        p_actor_id: ctx.userId,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ success: true });
    }

    if (action === "convert_to_invoice") {
      const { data: invoiceId, error } = await supabase.rpc(
        "convert_sales_order_to_invoice",
        {
          p_order_id: id,
          p_actor_id: ctx.userId,
        }
      );
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ invoiceId });
    }

    if (action === "cancel") {
      await supabase
        .from("sales_orders")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
