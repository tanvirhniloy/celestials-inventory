"use client";

import React, { useEffect, useState } from "react";
import { FileDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { StatusText } from "@/components/ui/status";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { generateBrandedDocumentPdf } from "@/lib/pdf";
import { formatDate } from "@/lib/utils";

interface DeliveryNoteRow {
  id: string;
  delivery_note_number: string;
  delivery_date: string;
  delivery_status: string;
  receiver_name: string | null;
  notes: string | null;
  customer?: { name: string; address: string | null };
  store?: { store_name: string };
  items?: Array<{ quantity: number; product?: { sku: string; name: string } }>;
}

export default function DeliveryNotesPage() {
  const [rows, setRows] = useState<DeliveryNoteRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string }>>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    customer_id: "",
    store_id: "",
    product_id: "",
    quantity: "1",
    receiver_name: "",
    notes: "",
  });

  const load = async () => {
    setLoading(true);
    const [dRes, cRes, sRes, pRes] = await Promise.all([
      fetch("/api/delivery-notes"),
      fetch("/api/customers"),
      fetch("/api/stores"),
      fetch("/api/products"),
    ]);
    const [dD, cD, sD, pD] = await Promise.all([
      dRes.json(),
      cRes.json(),
      sRes.json(),
      pRes.json(),
    ]);
    setRows(dD.deliveryNotes ?? []);
    setCustomers(cD.customers ?? []);
    setStores(sD.stores ?? []);
    setProducts(pD.products ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/delivery-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_id: form.customer_id,
        store_id: form.store_id,
        receiver_name: form.receiver_name,
        notes: form.notes,
        items: [{ product_id: form.product_id, quantity: Number(form.quantity) }],
      }),
    });
    setOpen(false);
    await load();
  };

  const markDelivered = async (id: string) => {
    await fetch("/api/delivery-notes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, delivery_status: "delivered" }),
    });
    await load();
  };

  const columns: ColumnDef<DeliveryNoteRow>[] = [
    { id: "num", header: "Delivery Note #", accessor: (r) => r.delivery_note_number },
    { id: "customer", header: "Customer", accessor: (r) => r.customer?.name },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
    { id: "date", header: "Delivery Date", accessor: (r) => formatDate(r.delivery_date) },
    { id: "receiver", header: "Receiver", accessor: (r) => r.receiver_name ?? "—" },
    {
      id: "status",
      header: "Status",
      accessor: (r) => r.delivery_status,
      render: (r) => <StatusText status={r.delivery_status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Delivery Notes</h1>
          <p className="text-xs text-slate-500">Dispatch slips and delivery confirmations</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New Delivery Note
        </Button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-delivery-notes"
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            {r.delivery_status !== "delivered" && (
              <Button size="sm" onClick={() => markDelivered(r.id)}>
                Mark Delivered
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                generateBrandedDocumentPdf({
                  docType: "DELIVERY NOTE",
                  docNumber: r.delivery_note_number,
                  date: r.delivery_date,
                  counterpartyLabel: "Deliver To",
                  counterpartyName: r.customer?.name ?? "Customer",
                  counterpartyAddress: r.customer?.address ?? undefined,
                  storeName: r.store?.store_name,
                  status: r.delivery_status,
                  items: (r.items ?? []).map((it) => ({
                    name: it.product?.name ?? "Product",
                    sku: it.product?.sku,
                    quantity: it.quantity,
                    unitPrice: 0,
                    lineTotal: 0,
                  })),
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Delivery Note</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Customer *</Label>
              <select
                required
                value={form.customer_id}
                onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Store *</Label>
              <select
                required
                value={form.store_id}
                onChange={(e) => setForm({ ...form, store_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Store</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.store_name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <Label>Product *</Label>
                <select
                  required
                  value={form.product_id}
                  onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="">Select Product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Quantity *</Label>
                <Input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Receiver Name</Label>
              <Input value={form.receiver_name} onChange={(e) => setForm({ ...form, receiver_name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Delivery Note</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
