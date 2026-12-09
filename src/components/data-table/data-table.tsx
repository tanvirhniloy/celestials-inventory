"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns3,
  Download,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/status";
import { exportRowsToCsv } from "@/lib/csv";

export interface ColumnDef<T> {
  id: string;
  header: string;
  accessor: (row: T) => string | number | null | undefined;
  render?: (row: T) => React.ReactNode;
  align?: "left" | "right";
  sortable?: boolean;
  defaultHidden?: boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  loading?: boolean;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  exportFilename?: string;
  filters?: React.ReactNode;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  loading = false,
  searchPlaceholder = "Search records...",
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your filters or create a new record.",
  emptyAction,
  exportFilename = "celestials-export",
  filters,
  rowKey,
  onRowClick,
  rowActions,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const c of columns) {
      if (c.defaultHidden) initial[c.id] = true;
    }
    return initial;
  });
  const [showColMenu, setShowColMenu] = useState(false);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols[c.id]),
    [columns, hiddenCols]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter((row) =>
      columns.some((col) =>
        String(col.accessor(row) ?? "")
          .toLowerCase()
          .includes(q)
      )
    );
  }, [data, columns, search]);

  const sorted = useMemo(() => {
    if (!sortCol) return filtered;
    const col = columns.find((c) => c.id === sortCol);
    if (!col) return filtered;
    return [...filtered].sort((a, b) => {
      const av = col.accessor(a) ?? "";
      const bv = col.accessor(b) ?? "";
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [filtered, columns, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize]
  );

  const handleSort = (id: string) => {
    if (sortCol === id) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(id);
      setSortDir("asc");
    }
  };

  const handleExport = () => {
    const rows = sorted.map((r) => {
      const obj: Record<string, unknown> = {};
      for (const c of visibleColumns) {
        obj[c.header] = c.accessor(r) ?? "";
      }
      return obj;
    });
    exportRowsToCsv(exportFilename, rows);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="pl-8"
            />
          </div>
          {filters}
        </div>
        <div className="relative flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowColMenu((v) => !v)}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Columns
          </Button>
          {showColMenu && (
            <div className="absolute right-24 top-10 z-20 w-52 rounded-md border border-slate-200 bg-white p-2 shadow-md">
              {columns.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={!hiddenCols[c.id]}
                    onChange={(e) =>
                      setHiddenCols((prev) => ({
                        ...prev,
                        [c.id]: !e.target.checked,
                      }))
                    }
                  />
                  {c.header}
                </label>
              ))}
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={sorted.length === 0}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-10 w-full" />
          ))}
        </div>
      ) : paged.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-900">{emptyTitle}</p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            {emptyDescription}
          </p>
          {emptyAction && <div className="mt-4">{emptyAction}</div>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                {visibleColumns.map((col) => (
                  <th
                    key={col.id}
                    className={`px-4 py-2.5 whitespace-nowrap ${
                      col.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {col.sortable !== false ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.id)}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        {col.header}
                        {sortCol === col.id &&
                          (sortDir === "asc" ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          ))}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
                {rowActions && (
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`h-10 transition-colors hover:bg-[#FEE2B3]/25 ${
                    onRowClick ? "cursor-pointer" : ""
                  }`}
                >
                  {visibleColumns.map((col) => (
                    <td
                      key={col.id}
                      className={`px-4 py-2 text-slate-800 ${
                        col.align === "right"
                          ? "text-right font-mono text-xs tabular-nums"
                          : ""
                      }`}
                    >
                      {col.render ? col.render(row) : col.accessor(row) ?? "—"}
                    </td>
                  ))}
                  {rowActions && (
                    <td
                      className="px-4 py-2 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {rowActions(row)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
        <span className="tabular-nums">
          Showing {paged.length} of {sorted.length} records
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </Button>
          <span className="tabular-nums">
            Page {safePage} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
