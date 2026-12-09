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
import { formatCurrency } from "@/lib/utils";

interface InvRow {
  id: string;
  product_id: string;
  store_id: string;
  available_qty: number;
  reserved_qty: number;
  damaged_qty: number;
  incoming_qty: number;
  total_qty: number;
  product?: {
    id: string;
    sku: string;
    barcode: string | null;
    name: string;
    brand: string | null;
    model: string | null;
    unit_of_measurement: string;
    purchase_price: number;
    selling_price: number;
    reorder_level: number;
    min_stock: number;
    max_stock: number;
    category?: { id: string; name: string } | null;
  };
  store?: { id: string; store_code: string; store_name: string };
}

function getStockStatus(r: InvRow): string {
  if (r.available_qty <= 0) return "out_of_stock";
  if (r.available_qty <= (r.product?.reorder_level ?? 10)) return "low_stock";
  if ((r.product?.max_stock ?? 0) > 0 && r.available_qty > (r.product?.max_stock ?? 0)) {
    return "overstocked";
  }
  return "in_stock";
}

export default function InventoryListPage() {
  const [inventory, setInventory] = useState<InvRow[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; supplier_name: string }>>([]);
  const [storeFilter, setStoreFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const [productOpen, setProductOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [productForm, setProductForm] = useState({
    sku: "",
    barcode: "",
    name: "",
    category_id: "",
    brand: "",
    model: "",
    description: "",
    unit_of_measurement: "Unit",
    purchase_price: "0",
    selling_price: "0",
    reorder_level: "10",
    min_stock: "5",
    max_stock: "500",
    preferred_supplier_id: "",
  });

  const [openingForm, setOpeningForm] = useState({
    product_id: "",
    store_id: "",
    quantity: "10",
    reason: "Opening stock balance",
  });

  const load = async () => {
    setLoading(true);
    const [invRes, prodRes, catRes, stRes, supRes] = await Promise.all([
      fetch("/api/inventory"),
      fetch("/api/products"),
      fetch("/api/categories"),
      fetch("/api/stores"),
      fetch("/api/suppliers"),
    ]);
    const [invD, prodD, catD, stD, supD] = await Promise.all([
      invRes.json(),
      prodRes.json(),
      catRes.json(),
      stRes.json(),
      supRes.json(),
    ]);
    setInventory(invD.inventory ?? []);
    setProducts(prodD.products ?? []);
    setCategories(catD.categories ?? []);
    setStores(stD.stores ?? []);
    setSuppliers(supD.suppliers ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...productForm,
        category_id: productForm.category_id || null,
        preferred_supplier_id: productForm.preferred_supplier_id || null,
      }),
    });
    setProductOpen(false);
    await load();
  };

  const handleOpeningStock = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(openingForm),
    });
    setOpeningOpen(false);
    await load();
  };

  const filtered = inventory.filter((r) => {
    if (storeFilter !== "all" && r.store_id !== storeFilter) return false;
    if (statusFilter !== "all" && getStockStatus(r) !== statusFilter) return false;
    return true;
  });

  const columns: ColumnDef<InvRow>[] = [
    { id: "sku", header: "SKU", accessor: (r) => r.product?.sku },
    { id: "name", header: "Product Name", accessor: (r) => r.product?.name },
    { id: "category", header: "Category", accessor: (r) => r.product?.category?.name ?? "—" },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
    { id: "available", header: "Available", align: "right", accessor: (r) => r.available_qty },
    { id: "reserved", header: "Reserved", align: "right", accessor: (r) => r.reserved_qty },
    { id: "damaged", header: "Damaged", align: "right", accessor: (r) => r.damaged_qty },
    { id: "incoming", header: "Incoming", align: "right", accessor: (r) => r.incoming_qty },
    { id: "total", header: "Total", align: "right", accessor: (r) => r.total_qty },
    {
      id: "price",
      header: "Selling Price",
      align: "right",
      accessor: (r) => r.product?.selling_price ?? 0,
      render: (r) => formatCurrency(r.product?.selling_price ?? 0),
    },
    {
      id: "status",
      header: "Stock Status",
      accessor: (r) => getStockStatus(r),
      render: (r) => <StatusText status={getStockStatus(r)} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Inventory List</h1>
          <p className="text-xs text-slate-500">
            Per-store stock quantities, product catalog, and CSV import/export
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import Products
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setOpeningOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Opening Stock
          </Button>
          <Button size="sm" onClick={() => setProductOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Product
          </Button>
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-inventory"
        filters={
          <div className="flex flex-wrap gap-2">
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value="all">All Stores</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.store_name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
            >
              <option value="all">All Stock Statuses</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="overstocked">Overstocked</option>
            </select>
          </div>
        }
      />

      <Dialog open={productOpen} onOpenChange={setProductOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Product</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveProduct} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>SKU *</Label>
              <Input required value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Barcode</Label>
              <Input value={productForm.barcode} onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Product Name *</Label>
              <Input required value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <select
                value={productForm.category_id}
                onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Preferred Supplier</Label>
              <select
                value={productForm.preferred_supplier_id}
                onChange={(e) => setProductForm({ ...productForm, preferred_supplier_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.supplier_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Purchase Price *</Label>
              <Input type="number" step="0.01" required value={productForm.purchase_price} onChange={(e) => setProductForm({ ...productForm, purchase_price: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Selling Price *</Label>
              <Input type="number" step="0.01" required value={productForm.selling_price} onChange={(e) => setProductForm({ ...productForm, selling_price: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Reorder Level</Label>
              <Input type="number" value={productForm.reorder_level} onChange={(e) => setProductForm({ ...productForm, reorder_level: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Unit of Measurement</Label>
              <Input value={productForm.unit_of_measurement} onChange={(e) => setProductForm({ ...productForm, unit_of_measurement: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Description</Label>
              <Textarea value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setProductOpen(false)}>Cancel</Button>
              <Button type="submit">Save Product</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={openingOpen} onOpenChange={setOpeningOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Opening Stock</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleOpeningStock} className="space-y-3">
            <div className="space-y-1">
              <Label>Product *</Label>
              <select
                required
                value={openingForm.product_id}
                onChange={(e) => setOpeningForm({ ...openingForm, product_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Store *</Label>
              <select
                required
                value={openingForm.store_id}
                onChange={(e) => setOpeningForm({ ...openingForm, store_id: e.target.value })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm"
              >
                <option value="">Select Store</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.store_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Quantity *</Label>
              <Input type="number" min={1} required value={openingForm.quantity} onChange={(e) => setOpeningForm({ ...openingForm, quantity: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpeningOpen(false)}>Cancel</Button>
              <Button type="submit">Record Stock Movement</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Products CSV / Excel</DialogTitle>
          </DialogHeader>
          <CsvImporter
            entityLabel="Products"
            fields={[
              { key: "sku", label: "SKU", required: true },
              { key: "name", label: "Product Name", required: true },
              { key: "barcode", label: "Barcode" },
              { key: "category_name", label: "Category Name" },
              { key: "brand", label: "Brand" },
              { key: "purchase_price", label: "Purchase Price", required: true },
              { key: "selling_price", label: "Selling Price", required: true },
              { key: "reorder_level", label: "Reorder Level" },
            ]}
            onImportConfirm={async (mapped) => {
              const res = await fetch("/api/import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ entity: "products", rows: mapped }),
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
