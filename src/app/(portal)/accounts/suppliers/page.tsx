"use client";

import React, { useEffect, useState } from "react";
import { Plus, Upload } from "lucide-react";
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
import { CsvImporter } from "@/components/import/csv-importer";
import { formatCurrency, formatDate } from "@/lib/utils";

interface SupplierRow {
  id: string;
  supplier_code: string;
  supplier_name: string;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  lead_time_days: number;
  notes: string | null;
  status: "active" | "archived" | "inactive";
  created_at: string;
  purchase_orders?: Array<{
    id: string;
    po_number: string;
    grand_total: number;
    paid_amount: number;
    status: string;
    order_date: string;
  }>;
}

export default function SuppliersPage() {
  const [rows, setRows] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState<SupplierRow | null>(null);
  const [form, setForm] = useState({
    id: "",
    supplier_name: "",
    company_name: "",
    contact_person: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    country: "",
    lead_time_days: 7,
    notes: "",
    status: "active",
  });

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/suppliers");
    const data = await res.json();
    setRows(data.suppliers ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = form.id ? "PATCH" : "POST";
    await fetch("/api/suppliers", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form.id ? form : { ...form, id: undefined }),
    });
    setModalOpen(false);
    await load();
  };

  const columns: ColumnDef<SupplierRow>[] = [
    { id: "code", header: "Supplier ID", accessor: (r) => r.supplier_code },
    { id: "name", header: "Supplier Name", accessor: (r) => r.supplier_name },
    { id: "company", header: "Company", accessor: (r) => r.company_name },
    { id: "contact", header: "Contact Person", accessor: (r) => r.contact_person },
    { id: "phone", header: "Phone", accessor: (r) => r.phone },
    { id: "country", header: "Country", accessor: (r) => r.country },
    {
      id: "lead",
      header: "Lead Time",
      align: "right",
      accessor: (r) => `${r.lead_time_days}d`,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Supplier List</h1>
          <p className="text-xs text-slate-500">
            Manage vendor directory, purchase orders, and payment status
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setForm({
                id: "",
                supplier_name: "",
                company_name: "",
                contact_person: "",
                phone: "",
                email: "",
                address: "",
                city: "",
                country: "",
                lead_time_days: 7,
                notes: "",
                status: "active",
              });
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Supplier
          </Button>
        </div>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-suppliers"
        onRowClick={(r) => setSelected(r)}
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={() => setSelected(r)}>
              Orders
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setForm({
                  id: r.id,
                  supplier_name: r.supplier_name,
                  company_name: r.company_name,
                  contact_person: r.contact_person ?? "",
                  phone: r.phone ?? "",
                  email: r.email ?? "",
                  address: r.address ?? "",
                  city: r.city ?? "",
                  country: r.country ?? "",
                  lead_time_days: r.lead_time_days,
                  notes: r.notes ?? "",
                  status: r.status,
                });
                setModalOpen(true);
              }}
            >
              Edit
            </Button>
          </div>
        )}
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Supplier Name *</Label>
              <Input
                required
                value={form.supplier_name}
                onChange={(e) => setForm({ ...form, supplier_name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Company Name *</Label>
              <Input
                required
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Contact Person</Label>
              <Input
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Lead Time (Days)</Label>
              <Input
                type="number"
                min={1}
                value={form.lead_time_days}
                onChange={(e) =>
                  setForm({ ...form, lead_time_days: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>City</Label>
              <Input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Country</Label>
              <Input
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Address</Label>
              <Input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Notes</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Supplier</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selected)} onOpenChange={() => setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selected?.supplier_name} · Purchase History</DialogTitle>
          </DialogHeader>
          {selected && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">PO #</th>
                  <th className="py-2">Date</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(selected.purchase_orders ?? []).map((po) => (
                  <tr key={po.id} className="h-9">
                    <td className="font-mono">{po.po_number}</td>
                    <td>{formatDate(po.order_date)}</td>
                    <td><StatusText status={po.status} /></td>
                    <td className="text-right font-mono tabular-nums">
                      {formatCurrency(po.grand_total)}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {formatCurrency(po.paid_amount)}
                    </td>
                  </tr>
                ))}
                {(selected.purchase_orders ?? []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">
                      No purchase orders recorded for this supplier.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Suppliers</DialogTitle>
          </DialogHeader>
          <CsvImporter
            entityLabel="Suppliers"
            fields={[
              { key: "supplier_name", label: "Supplier Name", required: true },
              { key: "company_name", label: "Company Name", required: true },
              { key: "contact_person", label: "Contact Person" },
              { key: "phone", label: "Phone" },
              { key: "email", label: "Email" },
              { key: "city", label: "City" },
              { key: "country", label: "Country" },
            ]}
            onImportConfirm={async (mapped) => {
              const res = await fetch("/api/import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ entity: "suppliers", rows: mapped }),
              });
              return res.json();
            }}
            onComplete={load}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
