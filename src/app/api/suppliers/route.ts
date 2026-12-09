import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supplierSchema = z.object({
  id: z.string().uuid().optional(),
  supplier_name: z.string().min(1),
  company_name: z.string().min(1),
  contact_person: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  lead_time_days: z.coerce.number().int().min(1).default(7),
  notes: z.string().optional().nullable(),
  status: z.enum(["active", "archived", "inactive"]).default("active"),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "supplier"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("suppliers")
      .select("*, purchase_orders(id, po_number, grand_total, paid_amount, status, order_date)")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ suppliers: data ?? [] });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Forbidden" },
      { status: 403 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin"]);
    const body = supplierSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();

    const { data: code } = await supabase.rpc("next_document_number", {
      p_doc_type: "SUP",
    });

    const { data, error } = await supabase
      .from("suppliers")
      .insert({
        supplier_code: code || `SUP-${Date.now()}`,
        supplier_name: body.supplier_name,
        company_name: body.company_name,
        contact_person: body.contact_person || null,
        phone: body.phone || null,
        email: body.email || null,
        address: body.address || null,
        city: body.city || null,
        country: body.country || null,
        lead_time_days: body.lead_time_days,
        notes: body.notes || null,
        status: body.status,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ supplier: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRoles(["admin"]);
    const body = supplierSchema.parse(await req.json());
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("suppliers")
      .update({
        supplier_name: body.supplier_name,
        company_name: body.company_name,
        contact_person: body.contact_person || null,
        phone: body.phone || null,
        email: body.email || null,
        address: body.address || null,
        city: body.city || null,
        country: body.country || null,
        lead_time_days: body.lead_time_days,
        notes: body.notes || null,
        status: body.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ supplier: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
