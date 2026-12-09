"use client";

import React, { useEffect, useState } from "react";
import { DataTable, type ColumnDef } from "@/components/data-table/data-table";
import { formatDate } from "@/lib/utils";

interface AuditLogRow {
  id: string;
  action: string;
  record_type: string;
  record_id: string;
  created_at: string;
  actor?: { full_name: string; email: string; role: string } | null;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/audit-logs")
      .then((r) => r.json())
      .then((d) => setLogs(d.logs ?? []))
      .finally(() => setLoading(false));
  }, []);

  const columns: ColumnDef<AuditLogRow>[] = [
    { id: "at", header: "Timestamp", accessor: (r) => formatDate(r.created_at) },
    { id: "user", header: "User", accessor: (r) => r.actor?.full_name ?? "System" },
    { id: "role", header: "Role", accessor: (r) => r.actor?.role ?? "—" },
    { id: "action", header: "Action", accessor: (r) => r.action },
    { id: "type", header: "Record Type", accessor: (r) => r.record_type },
    { id: "id", header: "Record ID", accessor: (r) => r.record_id },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Audit Logs</h1>
        <p className="text-xs text-slate-500">
          Immutable security & operational activity trail across The Celestials
        </p>
      </div>
      <DataTable
        data={logs}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        exportFilename="celestials-audit-logs"
      />
    </div>
  );
}
