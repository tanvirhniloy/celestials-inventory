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

interface AdjustmentRow {
  id: string;
  adjustment_number: string;
  quantity_delta: number;
  reason: string;
  notes: string | null;
  status: string;
  created_at: string;
  store?: { store_name: string };
  product?: { sku: string; name: string };
  requester?: { full_name: string };
}

export default function StockAdjustmentsPage() {
  const [rows, setRows] = useState<AdjustmentRow[]>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    store_id: "",
    product_id: "",
    quantity_delta: "-1",
    reason: "physical_stock_count",
    notes: "",
  });

  const load = async () => {
    setLoading(true);
    const [aRes, sRes, pRes] = await Promise.all([
      fetch("/api/inventory/adjustments"),
      fetch("/api/stores"),
      fetch("/api/products"),
    ]);
    const [aD, sD, pD] = await Promise.all([aRes.json(), sRes.json(), pRes.json()]);
    setRows(aD.adjustments ?? []);
    setStores(sD.stores ?? []);
    setProducts(pD.products ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/inventory/adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setOpen(false);
    await load();
  };

  const handleDecision = async (id: string, approve: boolean) => {
    await fetch("/api/inventory/adjustments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, approve }),
    });
    await load();
  };

  const columns: ColumnDef<AdjustmentRow>[] = [
    { id: "num", header: "Adjustment #", accessor: (r) => r.adjustment_number },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
    { id: "product", header: "Product", accessor: (r) => r.product?.name },
    {
      id: "delta",
      header: "Qty Delta",
      align: "right",
      accessor: (r) => (r.quantity_delta > 0 ? `+${r.quantity_delta}` : r.quantity_delta),
    },
    { id: "reason", header: "Reason", accessor: (r) => r.reason.replace(/_/g, " ") },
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
          <h1 className="text-xl font-bold text-slate-900">Stock Adjustments</h1>
          <p className="text-xs text-slate-500">
            Controlled inventory corrections with mandatory audit reasons and approvals
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New Adjustment
        </Button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-adjustments"
        rowActions={(r) =>
          r.status === "pending" ? (
            <div className="flex justify-end gap-1">
              <Button size="sm" onClick={() => handleDecision(r.id, true)}>Approve</Button>
              <Button size="sm" variant="outline" onClick={() => handleDecision(r.id, false)}>Reject</Button>
            </div>
          ) : null
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Stock Adjustment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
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
            <div className="space-y-1">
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
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Quantity Delta (+/-) *</Label>
                <Input type="number" required value={form.quantity_delta} onChange={(e) => setForm({ ...form, quantity_delta: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Reason *</Label>
                <select
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="physical_stock_count">Physical Stock Count</option>
                  <option value="damaged_product">Damaged Product</option>
                  <option value="missing_product">Missing Product</option>
                  <option value="data_correction">Data Correction</option>
                  <option value="expired_product">Expired Product</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Submit Adjustment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
