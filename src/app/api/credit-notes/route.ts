import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { roundMoney } from "@/lib/utils";

const cnSchema = z.object({
  invoice_id: z.string().uuid(),
  reason: z.string().min(2),
  restock_items: z.boolean().default(true),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.coerce.number().int().positive(),
        unit_price: z.coerce.number().min(0),
      })
    )
    .min(1),
});

export async function GET() {
  try {
    await requireRoles(["admin", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("credit_notes")
      .select("*, invoice:sales_invoices(invoice_number), customer:customers(name), store:stores(store_name), items:credit_note_items(*, product:products(sku, name))")
      .order("created_at", { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ creditNotes: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "shop_manager"]);
    const body = cnSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();

    const { data: inv } = await supabase
      .from("sales_invoices")
      .select("*")
      .eq("id", body.invoice_id)
      .single();

    if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const { data: cnNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "CN",
    });

    const totalCredit = body.items.reduce(
      (sum, it) => roundMoney(sum + it.quantity * it.unit_price),
      0
    );

    const { data: cn, error } = await supabase
      .from("credit_notes")
      .insert({
        credit_note_number: cnNum || `CN-${Date.now()}`,
        invoice_id: inv.id,
        customer_id: inv.customer_id,
        store_id: inv.store_id,
        reason: body.reason,
        total_credit: totalCredit,
        restock_items: body.restock_items,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error || !cn) {
      return NextResponse.json({ error: error?.message || "Failed" }, { status: 400 });
    }

    await supabase.from("credit_note_items").insert(
      body.items.map((it) => ({
        credit_note_id: cn.id,
        product_id: it.product_id,
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: roundMoney(it.quantity * it.unit_price),
      }))
    );

    if (body.restock_items) {
      for (const it of body.items) {
        await supabase.rpc("record_stock_movement", {
          p_product_id: it.product_id,
          p_store_id: inv.store_id,
          p_movement_type: "sales_return",
          p_qty_in: it.quantity,
          p_qty_out: 0,
          p_reference_type: "credit_note",
          p_reference_id: cn.id,
          p_reference_document: cn.credit_note_number,
          p_reason: body.reason,
          p_actor_id: ctx.userId,
        });
      }
    }

    return NextResponse.json({ creditNote: cn }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
