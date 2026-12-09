import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(2),
  role: z.enum(["admin", "stock_manager", "shop_manager", "supplier"]),
  can_manage_products: z.boolean().default(false),
  store_ids: z.array(z.string().uuid()).default([]),
  supplier_id: z.string().uuid().optional().nullable(),
});

export async function GET() {
  try {
    await requireRoles(["admin"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("*, store_assignments:user_store_assignments(store_id, store:stores(store_name))")
      .order("created_at", { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ users: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin"]);
    const body = createUserSchema.parse(await req.json());
    const admin = createAdminSupabaseClient();

    const { data: created, error } = await admin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: { full_name: body.full_name, role: body.role },
    });

    if (error || !created.user) {
      return NextResponse.json(
        { error: error?.message || "Failed to create user" },
        { status: 400 }
      );
    }

    await admin.from("profiles").upsert({
      id: created.user.id,
      email: body.email,
      full_name: body.full_name,
      role: body.role,
      can_manage_products: body.can_manage_products,
      is_active: true,
    });

    if (body.store_ids.length > 0) {
      await admin.from("user_store_assignments").insert(
        body.store_ids.map((sid, idx) => ({
          user_id: created.user.id,
          store_id: sid,
          is_primary: idx === 0,
        }))
      );
    }

    if (body.role === "supplier" && body.supplier_id) {
      await admin
        .from("suppliers")
        .update({ user_id: created.user.id })
        .eq("id", body.supplier_id);
    }

    await admin.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "create_user",
      record_type: "profile",
      record_id: created.user.id,
      new_values: { email: body.email, role: body.role },
    });

    return NextResponse.json({ userId: created.user.id }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRoles(["admin"]);
    const body = (await req.json()) as {
      id: string;
      role?: string;
      is_active?: boolean;
      can_manage_products?: boolean;
      store_ids?: string[];
    };

    const admin = createAdminSupabaseClient();
    await admin
      .from("profiles")
      .update({
        role: body.role,
        is_active: body.is_active,
        can_manage_products: body.can_manage_products,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id);

    if (body.store_ids) {
      await admin.from("user_store_assignments").delete().eq("user_id", body.id);
      if (body.store_ids.length > 0) {
        await admin.from("user_store_assignments").insert(
          body.store_ids.map((sid, idx) => ({
            user_id: body.id,
            store_id: sid,
            is_primary: idx === 0,
          }))
        );
      }
    }

    await admin.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "update_user_access",
      record_type: "profile",
      record_id: body.id,
      new_values: body,
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
