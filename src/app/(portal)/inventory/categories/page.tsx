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

interface CategoryRow {
  id: string;
  category_code: string;
  name: string;
  description: string | null;
  parent_id: string | null;
  status: "active" | "archived" | "inactive";
}

export default function CategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    id: "",
    name: "",
    description: "",
    parent_id: "",
    status: "active",
  });

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/categories");
    const d = await res.json();
    setRows(d.categories ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/categories", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        id: form.id || undefined,
        parent_id: form.parent_id || null,
      }),
    });
    setOpen(false);
    await load();
  };

  const columns: ColumnDef<CategoryRow>[] = [
    { id: "code", header: "Category ID", accessor: (r) => r.category_code },
    { id: "name", header: "Category Name", accessor: (r) => r.name },
    { id: "desc", header: "Description", accessor: (r) => r.description ?? "—" },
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
          <h1 className="text-xl font-bold text-slate-900">Manage Categories</h1>
          <p className="text-xs text-slate-500">Organize product hierarchy</p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setForm({ id: "", name: "", description: "", parent_id: "", status: "active" });
            setOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Category
        </Button>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-categories"
        rowActions={(r) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setForm({
                id: r.id,
                name: r.name,
                description: r.description ?? "",
                parent_id: r.parent_id ?? "",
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
            <DialogTitle>{form.id ? "Edit Category" : "Add Category"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1">
              <Label>Category Name *</Label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Parent Category</Label>
              <select
                value={form.parent_id}
                onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">None (Top Level)</option>
                {rows.filter((c) => c.id !== form.id).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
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
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Category</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
