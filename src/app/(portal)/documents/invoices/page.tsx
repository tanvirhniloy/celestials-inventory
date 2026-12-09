"use client";

import React, { useEffect, useState } from "react";
import { FileDown, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { StatusText } from "@/components/ui/status";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { generateBrandedDocumentPdf } from "@/lib/pdf";
import { formatCurrency, formatDate } from "@/lib/utils";

interface InvoiceRow {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  paid_amount: number;
  due_amount: number;
  payment_status: string;
  notes: string | null;
  customer?: { name: string; address: string | null };
  store?: { store_name: string };
  items?: Array<{
    quantity: number;
    unit_price: number;
    discount_amount: number;
    line_total: number;
    product?: { sku: string; name: string };
  }>;
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [payModal, setPayModal] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState("0");
  const [payMethod, setPayMethod] = useState("bank_transfer");
  const [payRef, setPayRef] = useState("");

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/invoices");
    const d = await res.json();
    setInvoices(d.invoices ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoice_id: payModal.id,
        amount: Number(payAmount),
        payment_method: payMethod,
        reference_no: payRef,
      }),
    });
    setPayModal(null);
    await load();
  };

  const columns: ColumnDef<InvoiceRow>[] = [
    { id: "num", header: "Invoice #", accessor: (r) => r.invoice_number },
    { id: "customer", header: "Customer", accessor: (r) => r.customer?.name },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
    { id: "date", header: "Invoice Date", accessor: (r) => formatDate(r.invoice_date) },
    { id: "due_date", header: "Due Date", accessor: (r) => formatDate(r.due_date) },
    {
      id: "total",
      header: "Grand Total",
      align: "right",
      accessor: (r) => r.grand_total,
      render: (r) => formatCurrency(r.grand_total),
    },
    {
      id: "paid",
      header: "Paid",
      align: "right",
      accessor: (r) => r.paid_amount,
      render: (r) => formatCurrency(r.paid_amount),
    },
    {
      id: "due",
      header: "Due",
      align: "right",
      accessor: (r) => r.due_amount,
      render: (r) => formatCurrency(r.due_amount),
    },
    {
      id: "status",
      header: "Payment Status",
      accessor: (r) => r.payment_status,
      render: (r) => <StatusText status={r.payment_status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Invoices</h1>
        <p className="text-xs text-slate-500">
          Finalized branded sales invoices, payment tracking, and PDF downloads
        </p>
      </div>

      <DataTable
        data={invoices}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-invoices"
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            {r.due_amount > 0 && r.payment_status !== "cancelled" && (
              <Button
                size="sm"
                variant="accent"
                onClick={() => {
                  setPayModal(r);
                  setPayAmount(String(r.due_amount));
                  setPayRef("");
                }}
              >
                <CreditCard className="h-3.5 w-3.5" />
                Record Payment
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                generateBrandedDocumentPdf({
                  docType: "SALES INVOICE",
                  docNumber: r.invoice_number,
                  date: r.invoice_date,
                  dueDate: r.due_date,
                  counterpartyLabel: "Bill To",
                  counterpartyName: r.customer?.name ?? "Customer",
                  counterpartyAddress: r.customer?.address ?? undefined,
                  storeName: r.store?.store_name,
                  status: r.payment_status,
                  items: (r.items ?? []).map((it) => ({
                    name: it.product?.name ?? "Product",
                    sku: it.product?.sku,
                    quantity: it.quantity,
                    unitPrice: it.unit_price,
                    discount: it.discount_amount,
                    lineTotal: it.line_total,
                  })),
                  subtotal: r.subtotal,
                  discountTotal: r.discount_amount,
                  taxTotal: r.tax_amount,
                  grandTotal: r.grand_total,
                  paidAmount: r.paid_amount,
                  dueAmount: r.due_amount,
                  notes: r.notes ?? undefined,
                })
              }
            >
              <FileDown className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        )}
      />

      <Dialog open={Boolean(payModal)} onOpenChange={() => setPayModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment · {payModal?.invoice_number}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-3">
            <div className="space-y-1">
              <Label>Amount *</Label>
              <Input type="number" step="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Payment Method</Label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="check">Check</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Reference Number</Label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayModal(null)}>Cancel</Button>
              <Button type="submit">Apply Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
