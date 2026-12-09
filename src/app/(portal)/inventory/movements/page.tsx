"use client";

import React, { useEffect, useState } from "react";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { StatusText } from "@/components/ui/status";
import { formatDate } from "@/lib/utils";

interface MovementRow {
  id: string;
  movement_number: string;
  movement_type: string;
  qty_in: number;
  qty_out: number;
  previous_balance: number;
  new_balance: number;
  reference_document: string | null;
  reason: string | null;
  created_at: string;
  product?: { sku: string; name: string };
  store?: { store_name: string };
  actor?: { full_name: string } | null;
}

export default function StockMovementsPage() {
  const [rows, setRows] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("all");

  useEffect(() => {
    fetch("/api/inventory")
      .then((r) => r.json())
      .then((d) => setRows(d.movements ?? []))
      .finally(() => setLoading(false));
  }, []);

  const filtered =
    typeFilter === "all"
      ? rows
      : rows.filter((r) => r.movement_type === typeFilter);

  const columns: ColumnDef<MovementRow>[] = [
    { id: "num", header: "Movement ID", accessor: (r) => r.movement_number },
    { id: "product", header: "Product", accessor: (r) => r.product?.name },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name },
    {
      id: "type",
      header: "Type",
      accessor: (r) => r.movement_type,
      render: (r) => <StatusText status={r.movement_type} />,
    },
    { id: "in", header: "Qty In", align: "right", accessor: (r) => r.qty_in },
    { id: "out", header: "Qty Out", align: "right", accessor: (r) => r.qty_out },
    { id: "prev", header: "Prev Balance", align: "right", accessor: (r) => r.previous_balance },
    { id: "next", header: "New Balance", align: "right", accessor: (r) => r.new_balance },
    { id: "ref", header: "Reference", accessor: (r) => r.reference_document ?? "—" },
    { id: "by", header: "Created By", accessor: (r) => r.actor?.full_name ?? "System" },
    { id: "at", header: "Created At", accessor: (r) => formatDate(r.created_at) },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Stock Movements</h1>
        <p className="text-xs text-slate-500">
          Immutable inventory ledger recording every stock change
        </p>
      </div>
      <DataTable
        data={filtered}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-stock-movements"
        filters={
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="all">All Movement Types</option>
            <option value="opening_stock">Opening Stock</option>
            <option value="purchase_received">Purchase Received</option>
            <option value="sales_issued">Sales Issued</option>
            <option value="sales_return">Sales Return</option>
            <option value="store_transfer">Store Transfer</option>
            <option value="stock_adjustment">Stock Adjustment</option>
            <option value="damaged_stock">Damaged Stock</option>
          </select>
        }
      />
    </div>
  );
}
