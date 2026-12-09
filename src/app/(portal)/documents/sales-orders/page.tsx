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

interface SalesOrderRow {
  id: string;
  order_number: string;
  order_date: string;
  expected_delivery_date: string | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  notes: string | null;
  status: string;
  customer?: { id: string; name: string; address: string | null };
  store?: { id: string; store_name: string };
  items?: Array<{
    id: string;
    quantity: number;
    unit_price: number;
    discount_amount: number;
    line_total: number;
    product?: { id: string; sku: string; name: string };
  }>;
}

export default function SalesOrdersPage() {
  const [orders, setOrders] = useState<SalesOrderRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string }>>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string; selling_price: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [form, setForm] = useState({
    customer_id: "",
    store_id: "",
    product_id: "",
    quantity: "1",
    unit_price: "0",
    discount_amount: "0",
    tax_rate: "0",
    notes: "",
    submit: true,
  });

  const load = async () => {
    setLoading(true);
    const [oRes, cRes, sRes, pRes] = await Promise.all([
      fetch("/api/sales-orders"),
      fetch("/api/customers"),
      fetch("/api/stores"),
      fetch("/api/products"),
    ]);
    const [oD, cD, sD, pD] = await Promise.all([
      oRes.json(),
      cRes.json(),
      sRes.json(),
      pRes.json(),
    ]);
    setOrders(oD.orders ?? []);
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
    setErrorMsg(null);
    const res = await fetch("/api/sales-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_id: form.customer_id,
        store_id: form.store_id,
        notes: form.notes,
        submit: form.submit,
        items: [
          {
            product_id: form.product_id,
            quantity: Number(form.quantity),
            unit_price: Number(form.unit_price),
            discount_amount: Number(form.discount_amount),
            tax_rate: Number(form.tax_rate),
          },
        ],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to create sales order");
      return;
    }
    setOpen(false);
    await load();
  };

  const handleAction = async (id: string, action: string) => {
    setErrorMsg(null);
    setBusyId(id);
    const res = await fetch("/api/sales-orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(data.error || `Action "${action}" failed`);
      return;
    }
    await load();
  };

  const columns: ColumnDef<SalesOrderRow>[] = [
    { id: "num", header: "Order #", accessor: (r) => r.order_number },
    { id: "customer", header: "Customer", accessor: (r) => r.customer?.name },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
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
          <h1 className="text-xl font-bold text-slate-900">Sales Orders</h1>
          <p className="text-xs text-slate-500">
            Create draft orders, reserve stock on approval, and convert to invoices
          </p>
        </div>
        <Button size="sm" onClick={() => { setErrorMsg(null); setOpen(true); }}>
          <Plus className="h-3.5 w-3.5" />
          New Sales Order
        </Button>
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
        exportFilename="celestials-sales-orders"
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            {(r.status === "draft" || r.status === "pending_approval") && (
              <Button size="sm" disabled={busyId === r.id} onClick={() => handleAction(r.id, "approve")}>
                Approve & Reserve
              </Button>
            )}
            {r.status === "approved" && (
              <Button size="sm" variant="accent" disabled={busyId === r.id} onClick={() => handleAction(r.id, "convert_to_invoice")}>
                Convert to Invoice
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                generateBrandedDocumentPdf({
                  docType: "SALES ORDER",
                  docNumber: r.order_number,
                  date: r.order_date,
                  counterpartyLabel: "Customer",
                  counterpartyName: r.customer?.name ?? "Customer",
                  counterpartyAddress: r.customer?.address ?? undefined,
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
            <DialogTitle>Create Sales Order</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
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
                    unit_price: p ? String(p.selling_price) : "0",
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
              <Label>Unit Price *</Label>
              <Input type="number" step="0.01" required value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Discount Amount</Label>
              <Input type="number" step="0.01" value={form.discount_amount} onChange={(e) => setForm({ ...form, discount_amount: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Tax Rate (%)</Label>
              <Input type="number" step="0.01" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Order</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
