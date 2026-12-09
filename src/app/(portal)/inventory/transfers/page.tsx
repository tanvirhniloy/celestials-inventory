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
import { StatusText } from "@/components/ui/status";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { formatDate } from "@/lib/utils";

interface TransferRow {
  id: string;
  transfer_number: string;
  status: string;
  notes: string | null;
  created_at: string;
  source_store?: { id: string; store_name: string };
  destination_store?: { id: string; store_name: string };
  items?: Array<{ id: string; requested_qty: number; product?: { sku: string; name: string } }>;
}

export default function StockTransfersPage() {
  const [rows, setRows] = useState<TransferRow[]>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    source_store_id: "",
    destination_store_id: "",
    product_id: "",
    quantity: "5",
    notes: "",
  });

  const load = async () => {
    setLoading(true);
    const [tRes, sRes, pRes] = await Promise.all([
      fetch("/api/inventory/transfers"),
      fetch("/api/stores"),
      fetch("/api/products"),
    ]);
    const [tD, sD, pD] = await Promise.all([tRes.json(), sRes.json(), pRes.json()]);
    setRows(tD.transfers ?? []);
    setStores(sD.stores ?? []);
    setProducts(pD.products ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/inventory/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source_store_id: form.source_store_id,
        destination_store_id: form.destination_store_id,
        notes: form.notes,
        items: [{ product_id: form.product_id, quantity: Number(form.quantity) }],
      }),
    });
    setOpen(false);
    await load();
  };

  const triggerAction = async (id: string, action: string) => {
    await fetch("/api/inventory/transfers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    await load();
  };

  const columns: ColumnDef<TransferRow>[] = [
    { id: "num", header: "Transfer #", accessor: (r) => r.transfer_number },
    { id: "src", header: "Source Store", accessor: (r) => r.source_store?.store_name },
    { id: "dst", header: "Destination Store", accessor: (r) => r.destination_store?.store_name },
    {
      id: "items",
      header: "Items",
      accessor: (r) =>
        (r.items ?? []).map((i) => `${i.product?.name ?? "Item"} (${i.requested_qty})`).join(", "),
    },
    {
      id: "status",
      header: "Status",
      accessor: (r) => r.status,
      render: (r) => <StatusText status={r.status} />,
    },
    { id: "date", header: "Created", accessor: (r) => formatDate(r.created_at) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Stock Transfers</h1>
          <p className="text-xs text-slate-500">
            Request, approve, dispatch, and receive inter-store inventory transfers
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New Transfer Request
        </Button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-transfers"
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            {r.status === "pending" && (
              <>
                <Button size="sm" onClick={() => triggerAction(r.id, "approve")}>Approve</Button>
                <Button size="sm" variant="outline" onClick={() => triggerAction(r.id, "reject")}>Reject</Button>
              </>
            )}
            {r.status === "approved" && (
              <Button size="sm" variant="secondary" onClick={() => triggerAction(r.id, "dispatch")}>
                Dispatch Stock
              </Button>
            )}
            {r.status === "in_transit" && (
              <Button size="sm" variant="accent" onClick={() => triggerAction(r.id, "receive")}>
                Confirm Receipt
              </Button>
            )}
          </div>
        )}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Stock Transfer Request</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Source Store *</Label>
              <select
                required
                value={form.source_store_id}
                onChange={(e) => setForm({ ...form, source_store_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Source Store</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.store_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Destination Store *</Label>
              <select
                required
                value={form.destination_store_id}
                onChange={(e) => setForm({ ...form, destination_store_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Destination Store</option>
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
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Submit Transfer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
