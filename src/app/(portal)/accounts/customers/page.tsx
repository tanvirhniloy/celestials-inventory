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

interface CustomerRow {
  id: string;
  customer_code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  customer_type: string;
  company_name: string | null;
  notes: string | null;
  status: "active" | "archived" | "inactive";
  created_at: string;
  invoices?: Array<{
    id: string;
    invoice_number: string;
    grand_total: number;
    due_amount: number;
    payment_status: string;
    invoice_date: string;
  }>;
}

export default function CustomersPage() {
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState<CustomerRow | null>(null);
  const [form, setForm] = useState({
    id: "",
    name: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    customer_type: "retail",
    company_name: "",
    notes: "",
    status: "active",
  });

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/customers");
    const data = await res.json();
    setRows(data.customers ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setForm({
      id: "",
      name: "",
      phone: "",
      email: "",
      address: "",
      city: "",
      customer_type: "retail",
      company_name: "",
      notes: "",
      status: "active",
    });
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setForm({
      id: c.id,
      name: c.name,
      phone: c.phone ?? "",
      email: c.email ?? "",
      address: c.address ?? "",
      city: c.city ?? "",
      customer_type: c.customer_type,
      company_name: c.company_name ?? "",
      notes: c.notes ?? "",
      status: c.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = form.id ? "PATCH" : "POST";
    await fetch("/api/customers", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form.id ? form : { ...form, id: undefined }),
    });
    setModalOpen(false);
    await load();
  };

  const filteredRows =
    statusFilter === "all"
      ? rows
      : rows.filter((r) => r.status === statusFilter);

  const columns: ColumnDef<CustomerRow>[] = [
    { id: "code", header: "Customer ID", accessor: (r) => r.customer_code },
    { id: "name", header: "Name", accessor: (r) => r.name },
    { id: "type", header: "Type", accessor: (r) => r.customer_type },
    { id: "phone", header: "Phone", accessor: (r) => r.phone },
    { id: "email", header: "Email", accessor: (r) => r.email },
    { id: "city", header: "City", accessor: (r) => r.city },
    {
      id: "balance",
      header: "Outstanding",
      align: "right",
      accessor: (r) =>
        (r.invoices ?? []).reduce((s, inv) => s + Number(inv.due_amount ?? 0), 0),
      render: (r) =>
        formatCurrency(
          (r.invoices ?? []).reduce((s, inv) => s + Number(inv.due_amount ?? 0), 0)
        ),
    },
    {
      id: "status",
      header: "Status",
      accessor: (r) => r.status,
      render: (r) => <StatusText status={r.status} />,
    },
    {
      id: "created",
      header: "Created Date",
      accessor: (r) => formatDate(r.created_at),
      defaultHidden: true,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customer List</h1>
          <p className="text-xs text-slate-500">
            Manage customer profiles, purchase history, invoices, and balances
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Add Customer
          </Button>
        </div>
      </div>

      <DataTable
        data={filteredRows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-customers"
        onRowClick={(r) => setSelected(r)}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        }
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={() => setSelected(r)}>
              History
            </Button>
            <Button size="sm" variant="outline" onClick={() => openEdit(r)}>
              Edit
            </Button>
          </div>
        )}
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Customer" : "Add Customer"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Name *</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Customer Type</Label>
              <select
                value={form.customer_type}
                onChange={(e) =>
                  setForm({ ...form, customer_type: e.target.value })
                }
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="retail">Retail</option>
                <option value="wholesale">Wholesale</option>
                <option value="corporate">Corporate</option>
              </select>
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
              <Label>Company Name</Label>
              <Input
                value={form.company_name}
                onChange={(e) =>
                  setForm({ ...form, company_name: e.target.value })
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
            <div className="space-y-1">
              <Label>Status</Label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="flex items-end justify-end gap-2 sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Customer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selected)} onOpenChange={() => setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selected?.name} · Purchase & Invoice History
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3">
                <div>
                  <span className="text-slate-500">Customer ID:</span>{" "}
                  <strong>{selected.customer_code}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Outstanding:</span>{" "}
                  <strong>
                    {formatCurrency(
                      (selected.invoices ?? []).reduce(
                        (s, i) => s + Number(i.due_amount ?? 0),
                        0
                      )
                    )}
                  </strong>
                </div>
              </div>
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Invoice #</th>
                    <th className="py-2">Date</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2 text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(selected.invoices ?? []).map((inv) => (
                    <tr key={inv.id} className="h-9">
                      <td className="font-mono">{inv.invoice_number}</td>
                      <td>{formatDate(inv.invoice_date)}</td>
                      <td><StatusText status={inv.payment_status} /></td>
                      <td className="text-right font-mono tabular-nums">
                        {formatCurrency(inv.grand_total)}
                      </td>
                      <td className="text-right font-mono tabular-nums">
                        {formatCurrency(inv.due_amount)}
                      </td>
                    </tr>
                  ))}
                  {(selected.invoices ?? []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No invoices recorded for this customer.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Customers</DialogTitle>
          </DialogHeader>
          <CsvImporter
            entityLabel="Customers"
            fields={[
              { key: "name", label: "Name", required: true },
              { key: "phone", label: "Phone" },
              { key: "email", label: "Email" },
              { key: "address", label: "Address" },
              { key: "city", label: "City" },
              { key: "customer_type", label: "Customer Type" },
              { key: "company_name", label: "Company Name" },
              { key: "notes", label: "Notes" },
            ]}
            onImportConfirm={async (mapped) => {
              const res = await fetch("/api/import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ entity: "customers", rows: mapped }),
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
