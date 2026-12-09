"use client";

import React, { useEffect, useState } from "react";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { StatusText } from "@/components/ui/status";
import { formatDate } from "@/lib/utils";

interface AlertRow {
  id: string;
  alert_type: string;
  severity: string;
  message: string;
  is_resolved: boolean;
  created_at: string;
  product?: { sku: string; name: string };
  store?: { store_name: string };
}

export default function StockAlertsPage() {
  const [rows, setRows] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/inventory")
      .then((r) => r.json())
      .then((d) => setRows(d.alerts ?? []))
      .finally(() => setLoading(false));
  }, []);

  const columns: ColumnDef<AlertRow>[] = [
    {
      id: "type",
      header: "Alert Type",
      accessor: (r) => r.alert_type,
      render: (r) => <StatusText status={r.alert_type} />,
    },
    {
      id: "severity",
      header: "Severity",
      accessor: (r) => r.severity,
      render: (r) => <StatusText status={r.severity} />,
    },
    { id: "product", header: "Product", accessor: (r) => r.product?.name ?? "—" },
    { id: "store", header: "Store", accessor: (r) => r.store?.store_name ?? "—" },
    { id: "msg", header: "Details", accessor: (r) => r.message },
    { id: "date", header: "Created", accessor: (r) => formatDate(r.created_at) },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Stock Alerts</h1>
        <p className="text-xs text-slate-500">
          Automated alerts for low stock, out of stock, overstock, and movement anomalies
        </p>
      </div>
      <DataTable
        data={rows}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-stock-alerts"
      />
    </div>
  );
}
