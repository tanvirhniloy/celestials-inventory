import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    await requireRoles(["admin", "stock_manager", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.from("company_settings").select("*").limit(1).maybeSingle();
    return NextResponse.json({ settings: data });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRoles(["admin"]);
    const body = await req.json();
    const supabase = await createServerSupabaseClient();
    const { data: existing } = await supabase.from("company_settings").select("id").limit(1).maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Settings row missing" }, { status: 404 });
    }

    const { data, error } = await supabase
      .from("company_settings")
      .update({
        ...body,
        updated_by: ctx.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "update_company_settings",
      record_type: "company_settings",
      record_id: existing.id,
      new_values: body,
    });

    return NextResponse.json({ settings: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Forbidden" },
      { status: 403 }
    );
  }
}
