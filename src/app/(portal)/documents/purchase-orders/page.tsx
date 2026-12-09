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
import { formatCurrency, formatDate } from "@/lib/utils";

interface PurchaseOrderRow {
  id: string;
  po_number: string;
  order_date: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  status: string;
  supplier_delivery_status: string;
  notes: string | null;
  supplier?: { id: string; supplier_name: string; address: string | null };
  store?: { id: string; store_name: string };
  items?: Array<{
    id: string;
    quantity: number;
    received_qty: number;
    unit_price: number;
    discount_amount: number;
    line_total: number;
    product?: { id: string; sku: string; name: string };
  }>;
}

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrderRow[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; supplier_name: string }>>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string; purchase_price: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [form, setForm] = useState({
    supplier_id: "",
    destination_store_id: "",
    product_id: "",
    quantity: "10",
    unit_price: "0",
    notes: "",
    submit: true,
  });

  const load = async () => {
    setLoading(true);
    const [poRes, supRes, stRes, prRes] = await Promise.all([
      fetch("/api/purchase-orders"),
      fetch("/api/suppliers"),
      fetch("/api/stores"),
      fetch("/api/products"),
    ]);
    const [poD, supD, stD, prD] = await Promise.all([
      poRes.json(),
      supRes.json(),
      stRes.json().catch(() => ({ stores: [] })),
      prRes.json().catch(() => ({ products: [] })),
    ]);
    setOrders(poD.orders ?? []);
    setSuppliers(supD.suppliers ?? []);
    setStores(stD.stores ?? []);
    setProducts(prD.products ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplier_id: form.supplier_id,
        destination_store_id: form.destination_store_id,
        notes: form.notes,
        submit: form.submit,
        items: [
          {
            product_id: form.product_id,
            quantity: Number(form.quantity),
            unit_price: Number(form.unit_price),
          },
        ],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to create purchase order");
      return;
    }
    setOpen(false);
    await load();
  };

  const handleAction = async (po: PurchaseOrderRow, action: string) => {
    setErrorMsg(null);
    setBusyId(po.id);
    const payload: Record<string, unknown> = { id: po.id, action };
    if (action === "receive") {
      payload.receivedItems = (po.items ?? [])
        .filter((it) => it.received_qty < it.quantity)
        .map((it) => ({
          po_item_id: it.id,
          quantity: it.quantity - it.received_qty,
        }));
    }
    const res = await fetch("/api/purchase-orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(data.error || `Action "${action}" failed`);
      return;
    }
    await load();
  };

  const columns: ColumnDef<PurchaseOrderRow>[] = [
    { id: "num", header: "PO #", accessor: (r) => r.po_number },
    { id: "supplier", header: "Supplier", accessor: (r) => r.supplier?.supplier_name },
    { id: "store", header: "Destination Store", accessor: (r) => r.store?.store_name },
    { id: "date", header: "Order Date", accessor: (r) => formatDate(r.order_date) },
    {
      id: "total",
      header: "Grand Total",
      align: "right",
      accessor: (r) => r.grand_total,
      render: (r) => formatCurrency(r.grand_total),
    },
    {
      id: "status",
      header: "Status",
      accessor: (r) => r.status,
      render: (r) => <StatusText status={r.status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Purchase Orders</h1>
          <p className="text-xs text-slate-500">
            Procurement lifecycle from draft approval to supplier confirmation and stock receipt
          </p>
        </div>
        {stores.length > 0 && (
          <Button size="sm" onClick={() => { setErrorMsg(null); setOpen(true); }}>
            <Plus className="h-3.5 w-3.5" />
            New Purchase Order
          </Button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <DataTable
        data={orders}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-purchase-orders"
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            {(r.status === "draft" || r.status === "submitted") && (
              <Button size="sm" disabled={busyId === r.id} onClick={() => handleAction(r, "approve")}>Approve</Button>
            )}
            {r.status === "approved" && (
              <Button size="sm" variant="secondary" disabled={busyId === r.id} onClick={() => handleAction(r, "send_to_supplier")}>
                Send to Supplier
              </Button>
            )}
            {r.status === "sent_to_supplier" && (
              <>
                <Button size="sm" disabled={busyId === r.id} onClick={() => handleAction(r, "supplier_confirm")}>Confirm</Button>
                <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => handleAction(r, "supplier_reject")}>Reject</Button>
              </>
            )}
            {(r.status === "confirmed" || r.status === "sent_to_supplier" || r.status === "partially_received") && (
              <Button size="sm" variant="accent" disabled={busyId === r.id} onClick={() => handleAction(r, "receive")}>
                Receive Stock
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                generateBrandedDocumentPdf({
                  docType: "PURCHASE ORDER",
                  docNumber: r.po_number,
                  date: r.order_date,
                  counterpartyLabel: "Supplier",
                  counterpartyName: r.supplier?.supplier_name ?? "Supplier",
                  counterpartyAddress: r.supplier?.address ?? undefined,
                  storeName: r.store?.store_name,
                  status: r.status,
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
            <DialogTitle>Create Purchase Order</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Supplier *</Label>
              <select
                required
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.supplier_name}</option>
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
                <option value="">Select Store</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.store_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Product *</Label>
              <select
                required
                value={form.product_id}
                onChange={(e) => {
                  const p = products.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    product_id: e.target.value,
                    unit_price: p ? String(p.purchase_price) : "0",
                  });
                }}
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
            <div className="space-y-1">
              <Label>Unit Purchase Price *</Label>
              <Input type="number" step="0.01" required value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Purchase Order</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
