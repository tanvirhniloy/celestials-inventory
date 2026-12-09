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
import { Input, Label } from "@/components/ui/input";
import { StatusText } from "@/components/ui/status";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  can_manage_products: boolean;
  store_assignments?: Array<{ store_id: string; store?: { store_name: string } }>;
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; supplier_name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    email: "",
    password: "",
    full_name: "",
    role: "shop_manager",
    can_manage_products: false,
    store_ids: [] as string[],
    supplier_id: "",
  });

  const load = async () => {
    setLoading(true);
    const [uRes, sRes, supRes] = await Promise.all([
      fetch("/api/users"),
      fetch("/api/stores"),
      fetch("/api/suppliers"),
    ]);
    const [uD, sD, supD] = await Promise.all([uRes.json(), sRes.json(), supRes.json()]);
    setUsers(uD.users ?? []);
    setStores(sD.stores ?? []);
    setSuppliers(supD.suppliers ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        supplier_id: form.supplier_id || null,
      }),
    });
    setOpen(false);
    await load();
  };

  const toggleActive = async (u: UserRow) => {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, is_active: !u.is_active }),
    });
    await load();
  };

  const columns: ColumnDef<UserRow>[] = [
    { id: "name", header: "Full Name", accessor: (r) => r.full_name },
    { id: "email", header: "Email", accessor: (r) => r.email },
    {
      id: "role",
      header: "Role",
      accessor: (r) => r.role.replace(/_/g, " "),
    },
    {
      id: "stores",
      header: "Assigned Stores",
      accessor: (r) =>
        (r.store_assignments ?? [])
          .map((a) => a.store?.store_name)
          .filter(Boolean)
          .join(", ") || (r.role === "admin" ? "All Stores" : "None"),
    },
    {
      id: "status",
      header: "Account Status",
      accessor: (r) => (r.is_active ? "active" : "inactive"),
      render: (r) => <StatusText status={r.is_active ? "active" : "inactive"} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Users & Permissions</h1>
          <p className="text-xs text-slate-500">
            Create staff and supplier accounts, assign roles, and scope store access
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Add User
        </Button>
      </div>

      <DataTable
        data={users}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-users"
        rowActions={(r) => (
          <Button size="sm" variant="outline" onClick={() => toggleActive(r)}>
            {r.is_active ? "Deactivate" : "Activate"}
          </Button>
        )}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create User Account</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Email *</Label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Temporary Password *</Label>
              <Input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Primary Role *</Label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="admin">Admin</option>
                <option value="stock_manager">Stock Manager</option>
                <option value="shop_manager">Shop Manager</option>
                <option value="supplier">Supplier</option>
              </select>
            </div>
            {form.role === "supplier" ? (
              <div className="space-y-1">
                <Label>Link to Supplier Record</Label>
                <select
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
            ) : form.role !== "admin" ? (
              <div className="space-y-1">
                <Label>Assign Stores</Label>
                <div className="grid grid-cols-2 gap-1.5 rounded-md border border-slate-200 p-2">
                  {stores.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={form.store_ids.includes(s.id)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            store_ids: e.target.checked
                              ? [...form.store_ids, s.id]
                              : form.store_ids.filter((id) => id !== s.id),
                          })
                        }
                      />
                      {s.store_name}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
            {form.role === "stock_manager" && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.can_manage_products}
                  onChange={(e) => setForm({ ...form, can_manage_products: e.target.checked })}
                />
                Authorize managing product catalog
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create User</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
