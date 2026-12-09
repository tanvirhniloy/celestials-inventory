import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const storeSchema = z.object({
  id: z.string().uuid().optional(),
  store_code: z.string().min(2),
  store_name: z.string().min(2),
  address: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  manager_id: z.string().uuid().optional().nullable(),
  description: z.string().optional().nullable(),
  status: z.enum(["active", "archived", "inactive"]).default("active"),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("stores")
      .select("*, manager:profiles(id, full_name, email), inventory:store_inventory(available_qty, total_qty), sales:sales_invoices(grand_total)")
      .order("store_name");
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ stores: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(["admin"]);
    const body = storeSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("stores")
      .insert({
        store_code: body.store_code,
        store_name: body.store_name,
        address: body.address || null,
        phone: body.phone || null,
        manager_id: body.manager_id || null,
        description: body.description || null,
        status: body.status,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ store: data }, { status: 201 });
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
    const body = storeSchema.parse(await req.json());
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("stores")
      .update({
        store_code: body.store_code,
        store_name: body.store_name,
        address: body.address || null,
        phone: body.phone || null,
        manager_id: body.manager_id || null,
        description: body.description || null,
        status: body.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ store: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
