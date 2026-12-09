"use client";

import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { formatCurrency, formatDate } from "@/lib/utils";

interface CreditNoteRow {
  id: string;
  credit_note_number: string;
  credit_date: string;
  reason: string;
  total_credit: number;
  restock_items: boolean;
  invoice?: { invoice_number: string };
  customer?: { name: string };
  store?: { store_name: string };
}

interface InvoiceLookup {
  id: string;
  invoice_number: string;
  items?: Array<{
    product_id: string;
    quantity: number;
    unit_price: number;
    product?: { name: string };
  }>;
}

export default function CreditNotesPage() {
  const [rows, setRows] = useState<CreditNoteRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceLookup[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    invoice_id: "",
    product_id: "",
    quantity: "1",
    unit_price: "0",
    reason: "",
    restock_items: true,
  });

  const load = async () => {
    setLoading(true);
    const [cRes, iRes] = await Promise.all([
      fetch("/api/credit-notes"),
      fetch("/api/invoices"),
    ]);
    const [cD, iD] = await Promise.all([cRes.json(), iRes.json()]);
    setRows(cD.creditNotes ?? []);
    setInvoices(iD.invoices ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const selectedInv = invoices.find((i) => i.id === form.invoice_id);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/credit-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoice_id: form.invoice_id,
        reason: form.reason,
        restock_items: form.restock_items,
        items: [
          {
            product_id: form.product_id,
            quantity: Number(form.quantity),
            unit_price: Number(form.unit_price),
          },
        ],
      }),
    });
    setOpen(false);
    await load();
  };

  const columns: ColumnDef<CreditNoteRow>[] = [
    { id: "num", header: "Credit Note #", accessor: (r) => r.credit_note_number },
    { id: "inv", header: "Original Invoice", accessor: (r) => r.invoice?.invoice_number },
    { id: "cust", header: "Customer", accessor: (r) => r.customer?.name },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
    { id: "date", header: "Credit Date", accessor: (r) => formatDate(r.credit_date) },
    {
      id: "total",
      header: "Total Credit",
      align: "right",
      accessor: (r) => r.total_credit,
      render: (r) => formatCurrency(r.total_credit),
    },
    { id: "reason", header: "Reason", accessor: (r) => r.reason },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Credit Notes</h1>
          <p className="text-xs text-slate-500">
            Sales returns and controlled adjustments linked to original invoices
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New Credit Note
        </Button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-credit-notes"
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue Credit Note / Sales Return</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Original Invoice *</Label>
              <select
                required
                value={form.invoice_id}
                onChange={(e) => {
                  const inv = invoices.find((x) => x.id === e.target.value);
                  const first = inv?.items?.[0];
                  setForm({
                    ...form,
                    invoice_id: e.target.value,
                    product_id: first?.product_id ?? "",
                    unit_price: first ? String(first.unit_price) : "0",
                  });
                }}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Invoice</option>
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>{i.invoice_number}</option>
                ))}
              </select>
            </div>
            {selectedInv && (
              <div className="space-y-1">
                <Label>Product *</Label>
                <select
                  required
                  value={form.product_id}
                  onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
                >
                  {(selectedInv.items ?? []).map((it) => (
                    <option key={it.product_id} value={it.product_id}>
                      {it.product?.name ?? it.product_id}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Quantity *</Label>
                <Input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Unit Credit *</Label>
                <Input type="number" step="0.01" required value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Reason *</Label>
              <Textarea required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.restock_items}
                onChange={(e) => setForm({ ...form, restock_items: e.target.checked })}
              />
              Restock returned units back into store inventory
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Issue Credit Note</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
