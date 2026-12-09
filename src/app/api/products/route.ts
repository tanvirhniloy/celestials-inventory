import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const productSchema = z.object({
  id: z.string().uuid().optional(),
  sku: z.string().min(1),
  barcode: z.string().optional().nullable(),
  name: z.string().min(1),
  image_url: z.string().optional().nullable(),
  category_id: z.string().uuid().optional().nullable(),
  brand: z.string().optional().nullable(),
  model: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  unit_of_measurement: z.string().default("Unit"),
  purchase_price: z.coerce.number().min(0),
  selling_price: z.coerce.number().min(0),
  reorder_level: z.coerce.number().int().min(0).default(10),
  min_stock: z.coerce.number().int().min(0).default(5),
  max_stock: z.coerce.number().int().min(0).default(500),
  preferred_supplier_id: z.string().uuid().optional().nullable(),
  status: z.enum(["active", "archived", "inactive"]).default("active"),
});

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .select("*, category:categories(id, name), preferred_supplier:suppliers(id, supplier_name)")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ products: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager"]);
    if (ctx.profile.role === "stock_manager" && !ctx.profile.can_manage_products) {
      return NextResponse.json(
        { error: "Not authorized to manage product catalog" },
        { status: 403 }
      );
    }

    const body = productSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();
    const { data: code } = await supabase.rpc("next_document_number", {
      p_doc_type: "PRD",
    });

    const { data, error } = await supabase
      .from("products")
      .insert({
        product_code: code || `PRD-${Date.now()}`,
        sku: body.sku,
        barcode: body.barcode || null,
        name: body.name,
        image_url: body.image_url || null,
        category_id: body.category_id || null,
        brand: body.brand || null,
        model: body.model || null,
        description: body.description || null,
        unit_of_measurement: body.unit_of_measurement,
        purchase_price: body.purchase_price,
        selling_price: body.selling_price,
        reorder_level: body.reorder_level,
        min_stock: body.min_stock,
        max_stock: body.max_stock,
        preferred_supplier_id: body.preferred_supplier_id || null,
        status: body.status,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "create_product",
      record_type: "product",
      record_id: data.id,
      new_values: { sku: data.sku, name: data.name },
    });

    return NextResponse.json({ product: data }, { status: 201 });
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
    if (ctx.profile.role === "stock_manager" && !ctx.profile.can_manage_products) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = productSchema.parse(await req.json());
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("products")
      .update({
        sku: body.sku,
        barcode: body.barcode || null,
        name: body.name,
        image_url: body.image_url || null,
        category_id: body.category_id || null,
        brand: body.brand || null,
        model: body.model || null,
        description: body.description || null,
        unit_of_measurement: body.unit_of_measurement,
        purchase_price: body.purchase_price,
        selling_price: body.selling_price,
        reorder_level: body.reorder_level,
        min_stock: body.min_stock,
        max_stock: body.max_stock,
        preferred_supplier_id: body.preferred_supplier_id || null,
        status: body.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "update_product",
      record_type: "product",
      record_id: body.id,
      new_values: { sku: data.sku, selling_price: data.selling_price },
    });

    return NextResponse.json({ product: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
