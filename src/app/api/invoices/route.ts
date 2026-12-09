import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { roundMoney } from "@/lib/utils";

const paymentSchema = z.object({
  invoice_id: z.string().uuid(),
  amount: z.coerce.number().positive(),
  payment_method: z.string().default("bank_transfer"),
  reference_no: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET() {
  try {
    await requireRoles(["admin", "shop_manager"]);
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("sales_invoices")
      .select("*, customer:customers(id, name, address, email), store:stores(id, store_name), items:sales_invoice_items(*, product:products(id, sku, name))")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ invoices: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRoles(["admin", "shop_manager"]);
    const body = paymentSchema.parse(await req.json());
    const supabase = await createServerSupabaseClient();

    const { data: inv } = await supabase
      .from("sales_invoices")
      .select("*")
      .eq("id", body.invoice_id)
      .single();

    if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const newPaid = roundMoney(Number(inv.paid_amount) + body.amount);
    const grand = Number(inv.grand_total);
    if (newPaid > grand + 0.01) {
      return NextResponse.json(
        { error: "Payment exceeds remaining invoice balance" },
        { status: 400 }
      );
    }

    const { data: payNum } = await supabase.rpc("next_document_number", {
      p_doc_type: "PAY",
    });

    const { data: payment, error: pErr } = await supabase
      .from("payments")
      .insert({
        payment_number: payNum || `PAY-${Date.now()}`,
        direction: "inbound",
        customer_id: inv.customer_id,
        amount: roundMoney(body.amount),
        payment_method: body.payment_method,
        reference_no: body.reference_no || null,
        notes: body.notes || null,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (pErr || !payment) {
      return NextResponse.json({ error: pErr?.message || "Failed" }, { status: 400 });
    }

    await supabase.from("payment_allocations").insert({
      payment_id: payment.id,
      invoice_id: inv.id,
      allocated_amount: roundMoney(body.amount),
    });

    const newStatus =
      newPaid >= grand - 0.01 ? "paid" : newPaid > 0 ? "partially_paid" : "unpaid";

    await supabase
      .from("sales_invoices")
      .update({
        paid_amount: newPaid,
        payment_status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", inv.id);

    await supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      action: "record_invoice_payment",
      record_type: "sales_invoice",
      record_id: inv.id,
      new_values: { payment_number: payment.payment_number, amount: body.amount },
    });

    return NextResponse.json({ payment }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Bad request" },
      { status: 400 }
    );
  }
}
