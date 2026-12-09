import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const dnSchema = z.object({
  customer_id: z.string().uuid(),
  store_id: z.string().uuid(),
  invoice_id: z.string().uuid().optional().nullable(),
  receiver_name: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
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
      .from("delivery_notes")
      .select("*, customer:customers(name, address), store:stores(store_name), items:delivery_note_items(*, product:products(sku, name))")
      .order("created_at", { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deliveryNotes: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "shop_manager", "stock_manager"]);
    const body = dnSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();
    const { data: dnNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "DN",
    });

    const { data: note, error } = await supabase
      .from("delivery_notes")
      .insert({
        delivery_note_number: dnNum || `DN-${Date.now()}`,
        customer_id: body.customer_id,
        store_id: body.store_id,
        invoice_id: body.invoice_id || null,
        receiver_name: body.receiver_name || null,
        notes: body.notes || null,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error || !note) {
      return NextResponse.json({ error: error?.message || "Failed" }, { status: 400 });
    }

    await supabase.from("delivery_note_items").insert(
      body.items.map((it) => ({
        delivery_note_id: note.id,
        product_id: it.product_id,
        quantity: it.quantity,
      }))
    );

    return NextResponse.json({ deliveryNote: note }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRoles(["admin", "shop_manager", "stock_manager"]);
    const { id, delivery_status, receiver_name } = (await req.json()) as {
      id: string;
      delivery_status: string;
      receiver_name?: string;
    };
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase
      .from("delivery_notes")
      .update({
        delivery_status,
        receiver_name: receiver_name ?? undefined,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}
