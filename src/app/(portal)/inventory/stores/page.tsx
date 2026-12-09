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
import { formatCurrency } from "@/lib/utils";

interface StoreRow {
  id: string;
  store_code: string;
  store_name: string;
  address: string | null;
  phone: string | null;
  description: string | null;
  status: string;
  manager?: { full_name: string } | null;
  inventory?: Array<{ total_qty: number }>;
  sales?: Array<{ grand_total: number }>;
}

export default function StoresPage() {
  const [rows, setRows] = useState<StoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    id: "",
    store_code: "",
    store_name: "",
    address: "",
    phone: "",
    description: "",
    status: "active",
  });

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/stores");
    const d = await res.json();
    setRows(d.stores ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/stores", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, id: form.id || undefined }),
    });
    setOpen(false);
    await load();
  };

  const columns: ColumnDef<StoreRow>[] = [
    { id: "code", header: "Store Code", accessor: (r) => r.store_code },
    { id: "name", header: "Store Name", accessor: (r) => r.store_name },
    { id: "manager", header: "Store Manager", accessor: (r) => r.manager?.full_name ?? "Unassigned" },
    { id: "phone", header: "Phone", accessor: (r) => r.phone ?? "—" },
    {
      id: "qty",
      header: "Total Stock Qty",
      align: "right",
      accessor: (r) => (r.inventory ?? []).reduce((s, i) => s + Number(i.total_qty ?? 0), 0),
    },
    {
      id: "sales",
      header: "Total Sales",
      align: "right",
      accessor: (r) => (r.sales ?? []).reduce((s, i) => s + Number(i.grand_total ?? 0), 0),
      render: (r) =>
        formatCurrency((r.sales ?? []).reduce((s, i) => s + Number(i.grand_total ?? 0), 0)),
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
          <h1 className="text-xl font-bold text-slate-900">Stores</h1>
          <p className="text-xs text-slate-500">
            Warehouses, retail locations, and store performance
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setForm({
              id: "",
              store_code: "",
              store_name: "",
              address: "",
              phone: "",
              description: "",
              status: "active",
            });
            setOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Store
        </Button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-stores"
        rowActions={(r) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setForm({
                id: r.id,
                store_code: r.store_code,
                store_name: r.store_name,
                address: r.address ?? "",
                phone: r.phone ?? "",
                description: r.description ?? "",
                status: r.status,
              });
              setOpen(true);
            }}
          >
            Edit
          </Button>
        )}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Store" : "Add Store"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Store Code *</Label>
              <Input required value={form.store_code} onChange={(e) => setForm({ ...form, store_code: e.target.value })} placeholder="MAIN-01" />
            </div>
            <div className="space-y-1">
              <Label>Store Name *</Label>
              <Input required value={form.store_name} onChange={(e) => setForm({ ...form, store_name: e.target.value })} placeholder="Celestials Flagship" />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Address</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Store</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
