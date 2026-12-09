import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const customerSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  customer_type: z.string().default("retail"),
  company_name: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  status: z.enum(["active", "archived", "inactive"]).default("active"),
});

export async function GET() {
  try {
    await requireRoles(["admin", "shop_manager", "stock_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data: customers, error } = await supabase
      .from("customers")
      .select("*, invoices:sales_invoices(id, invoice_number, grand_total, paid_amount, due_amount, payment_status, invoice_date)")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ customers: customers ?? [] });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Forbidden" },
      { status: 403 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "shop_manager"]);
    const body = customerSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();

    const { data: code } = await supabase.rpc("next_document_number", {
      p_doc_type: "CUS",
    });

    const { data, error } = await supabase
      .from("customers")
      .insert({
        customer_code: code || `CUS-${Date.now()}`,
        name: body.name,
        phone: body.phone || null,
        email: body.email || null,
        address: body.address || null,
        city: body.city || null,
        customer_type: body.customer_type,
        company_name: body.company_name || null,
        notes: body.notes || null,
        status: body.status,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ customer: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRoles(["admin", "shop_manager"]);
    const body = customerSchema.parse(await req.json());
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("customers")
      .update({
        name: body.name,
        phone: body.phone || null,
        email: body.email || null,
        address: body.address || null,
        city: body.city || null,
        customer_type: body.customer_type,
        company_name: body.company_name || null,
        notes: body.notes || null,
        status: body.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ customer: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
