import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const bootstrapSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(2),
});

export async function GET() {
  try {
    const admin = createAdminSupabaseClient();
    const { count } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    return NextResponse.json({ needsBootstrap: (count ?? 0) === 0 });
  } catch {
    return NextResponse.json({ needsBootstrap: false });
  }
}

export async function POST(req: Request) {
  try {
    const body = bootstrapSchema.parse(await req.json());
    const admin = createAdminSupabaseClient();

    const { count } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");

    if ((count ?? 0) > 0) {
      return NextResponse.json(
        { error: "Admin account already exists. Bootstrap is locked." },
        { status: 403 }
      );
    }

    const { data: created, error } = await admin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: {
        full_name: body.full_name,
        role: "admin",
      },
    });

    if (error || !created.user) {
      return NextResponse.json(
        { error: error?.message || "Failed to create admin user" },
        { status: 400 }
      );
    }

    await admin
      .from("profiles")
      .upsert({
        id: created.user.id,
        email: body.email,
        full_name: body.full_name,
        role: "admin",
        can_manage_products: true,
        is_active: true,
      });

    await admin.from("audit_logs").insert({
      user_id: created.user.id,
      action: "bootstrap_first_admin",
      record_type: "profile",
      record_id: created.user.id,
      new_values: { email: body.email, role: "admin" },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 }
    );
  }
}
