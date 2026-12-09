import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const { entity, rows } = (await req.json()) as {
      entity: "products" | "categories" | "customers" | "suppliers" | "opening_stock";
      rows: Record<string, string>[];
    };

    const supabase = await createServerSupabaseClient();
    let importedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      try {
        if (entity === "categories") {
          if (ctx.profile.role === "shop_manager") throw new Error("Forbidden");
          const { data: code } = await supabase.rpc("next_document_number", { p_doc_type: "CAT" });
          const { error } = await supabase.from("categories").insert({
            category_code: code || `CAT-${Date.now()}-${i}`,
            name: r.name,
            description: r.description || null,
            status: (r.status as "active" | "archived") || "active",
          });
          if (error) throw new Error(error.message);
          importedCount++;
        } else if (entity === "customers") {
          const { data: code } = await supabase.rpc("next_document_number", { p_doc_type: "CUS" });
          const { error } = await supabase.from("customers").insert({
            customer_code: code || `CUS-${Date.now()}-${i}`,
            name: r.name,
            phone: r.phone || null,
            email: r.email || null,
            address: r.address || null,
            city: r.city || null,
            customer_type: r.customer_type || "retail",
            company_name: r.company_name || null,
            notes: r.notes || null,
            created_by: ctx.userId,
          });
          if (error) throw new Error(error.message);
          importedCount++;
        } else if (entity === "suppliers") {
          if (ctx.profile.role !== "admin") throw new Error("Admin only");
          const { data: code } = await supabase.rpc("next_document_number", { p_doc_type: "SUP" });
          const { error } = await supabase.from("suppliers").insert({
            supplier_code: code || `SUP-${Date.now()}-${i}`,
            supplier_name: r.supplier_name,
            company_name: r.company_name || r.supplier_name,
            contact_person: r.contact_person || null,
            phone: r.phone || null,
            email: r.email || null,
            address: r.address || null,
            city: r.city || null,
            country: r.country || null,
            notes: r.notes || null,
            created_by: ctx.userId,
          });
          if (error) throw new Error(error.message);
          importedCount++;
        } else if (entity === "products") {
          if (ctx.profile.role === "shop_manager") throw new Error("Forbidden");
          const { data: code } = await supabase.rpc("next_document_number", { p_doc_type: "PRD" });
          let categoryId: string | null = null;
          if (r.category_name) {
            const { data: cat } = await supabase
              .from("categories")
              .select("id")
              .ilike("name", r.category_name)
              .maybeSingle();
            categoryId = cat?.id ?? null;
          }
          const { error } = await supabase.from("products").insert({
            product_code: code || `PRD-${Date.now()}-${i}`,
            sku: r.sku,
            barcode: r.barcode || null,
            name: r.name,
            category_id: categoryId,
            brand: r.brand || null,
            model: r.model || null,
            description: r.description || null,
            unit_of_measurement: r.unit_of_measurement || "Unit",
            purchase_price: Number(r.purchase_price || 0),
            selling_price: Number(r.selling_price || 0),
            reorder_level: Number(r.reorder_level || 10),
            min_stock: Number(r.min_stock || 5),
            max_stock: Number(r.max_stock || 500),
            created_by: ctx.userId,
          });
          if (error) throw new Error(error.message);
          importedCount++;
        } else if (entity === "opening_stock") {
          if (ctx.profile.role === "shop_manager") throw new Error("Forbidden");
          const { data: prod } = await supabase
            .from("products")
            .select("id")
            .eq("sku", r.sku)
            .maybeSingle();
          const { data: store } = await supabase
            .from("stores")
            .select("id")
            .eq("store_code", r.store_code)
            .maybeSingle();
          if (!prod || !store) {
            throw new Error(`SKU "${r.sku}" or Store "${r.store_code}" not found`);
          }
          const { error } = await supabase.rpc("record_stock_movement", {
            p_product_id: prod.id,
            p_store_id: store.id,
            p_movement_type: "opening_stock",
            p_qty_in: Number(r.quantity || 0),
            p_qty_out: 0,
            p_reference_type: "opening_stock_import",
            p_reference_id: null,
            p_reference_document: "CSV-IMPORT",
            p_reason: r.notes || "CSV Opening Stock Import",
            p_actor_id: ctx.userId,
          });
          if (error) throw new Error(error.message);
          importedCount++;
        }
      } catch (err) {
        errors.push(`Row ${i + 1}: ${err instanceof Error ? err.message : "Failed"}`);
      }
    }

    return NextResponse.json({ importedCount, errors });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Forbidden" },
      { status: 403 }
    );
  }
}
