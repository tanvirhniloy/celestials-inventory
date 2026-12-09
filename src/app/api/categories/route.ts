import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const catSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  parent_id: z.string().uuid().optional().nullable(),
  image_url: z.string().optional().nullable(),
  status: z.enum(["active", "archived", "inactive"]).default("active"),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .order("name");
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ categories: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    await requireRoles(["admin", "stock_manager"]);
    const body = catSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();
    const { data: code } = await supabase.rpc("next_document_number", {
      p_doc_type: "CAT",
    });

    const { data, error } = await supabase
      .from("categories")
      .insert({
        category_code: code || `CAT-${Date.now()}`,
        name: body.name,
        description: body.description || null,
        parent_id: body.parent_id || null,
        image_url: body.image_url || null,
        status: body.status,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ category: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireRoles(["admin", "stock_manager"]);
    const body = catSchema.parse(await req.json());
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("categories")
      .update({
        name: body.name,
        description: body.description || null,
        parent_id: body.parent_id || null,
        image_url: body.image_url || null,
        status: body.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ category: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
