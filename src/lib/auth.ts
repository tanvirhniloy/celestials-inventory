import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export interface AuthContext {
  userId: string;
  profile: Profile;
  assignedStoreIds: string[];
  supplierId: string | null;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) return null;

  let assignedStoreIds: string[] = [];
  if (profile.role === "admin") {
    const { data: stores } = await supabase.from("stores").select("id");
    assignedStoreIds = (stores ?? []).map((s) => s.id);
  } else if (profile.role === "stock_manager" || profile.role === "shop_manager") {
    const { data: assignments } = await supabase
      .from("user_store_assignments")
      .select("store_id")
      .eq("user_id", user.id);
    assignedStoreIds = (assignments ?? []).map((a) => a.store_id);
  }

  let supplierId: string | null = null;
  if (profile.role === "supplier") {
    const { data: sup } = await supabase
      .from("suppliers")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    supplierId = sup?.id ?? null;
  }

  return {
    userId: user.id,
    profile: profile as Profile,
    assignedStoreIds,
    supplierId,
  };
}

export async function requireRoles(allowed: UserRole[]): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new Error("UNAUTHORIZED");
  }
  if (!allowed.includes(ctx.profile.role)) {
    throw new Error("FORBIDDEN");
  }
  return ctx;
}

export function canAccessStore(ctx: AuthContext, storeId: string): boolean {
  if (ctx.profile.role === "admin") return true;
  return ctx.assignedStoreIds.includes(storeId);
}
