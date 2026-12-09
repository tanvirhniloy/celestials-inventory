"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { exportRowsToExcel } from "@/lib/csv";
import { formatCurrency, formatDate } from "@/lib/utils";

interface ReportPayload {
  inventory: Array<{
    available_qty: number;
    total_qty: number;
    product?: { sku: string; name: string; purchase_price: number; selling_price: number; category?: { name: string } };
    store?: { store_name: string };
  }>;
  salesInvoices: Array<{
    invoice_number: string;
    invoice_date: string;
    grand_total: number;
    due_amount: number;
    customer?: { name: string };
    store?: { store_name: string };
  }>;
  purchaseOrders: Array<{
    po_number: string;
    order_date: string;
    grand_total: number;
    paid_amount: number;
    status: string;
    supplier?: { supplier_name: string };
    store?: { store_name: string };
  }>;
  financialSummary: {
    totalRevenue: number;
    totalPurchaseExpenses: number;
    totalCustomerOutstanding: number;
    totalSupplierOutstanding: number;
    estimatedCogs: number;
    grossProfit: number;
  };
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportPayload | null>(null);
  const [stores, setStores] = useState<Array<{ id: string; store_name: string }>>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [storeId, setStoreId] = useState("");
  const [tab, setTab] = useState<"sales" | "purchases" | "inventory" | "financial">("sales");

  const load = async () => {
    const qs = new URLSearchParams();
    if (startDate) qs.set("startDate", startDate);
    if (endDate) qs.set("endDate", endDate);
    if (storeId) qs.set("storeId", storeId);

    const [rRes, sRes] = await Promise.all([
      fetch(`/api/reports?${qs.toString()}`),
      fetch("/api/stores"),
    ]);
    const [rD, sD] = await Promise.all([rRes.json(), sRes.json()]);
    setData(rD);
    setStores(sD.stores ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const exportCurrent = () => {
    if (!data) return;
    if (tab === "sales") {
      exportRowsToExcel(
        "celestials-sales-report",
        "Sales",
        data.salesInvoices.map((i) => ({
          Invoice: i.invoice_number,
          Date: i.invoice_date,
          Customer: i.customer?.name ?? "",
          Store: i.store?.store_name ?? "",
          Total: i.grand_total,
          Due: i.due_amount,
        }))
      );
    } else if (tab === "purchases") {
      exportRowsToExcel(
        "celestials-purchase-report",
        "Purchases",
        data.purchaseOrders.map((p) => ({
          PO: p.po_number,
          Date: p.order_date,
          Supplier: p.supplier?.supplier_name ?? "",
          Store: p.store?.store_name ?? "",
          Status: p.status,
          Total: p.grand_total,
        }))
      );
    } else if (tab === "inventory") {
      exportRowsToExcel(
        "celestials-inventory-valuation",
        "Inventory",
        data.inventory.map((i) => ({
          SKU: i.product?.sku ?? "",
          Product: i.product?.name ?? "",
          Store: i.store?.store_name ?? "",
          Available: i.available_qty,
          Total: i.total_qty,
          Valuation: i.available_qty * Number(i.product?.purchase_price ?? 0),
        }))
      );
    } else {
      exportRowsToExcel("celestials-financial-summary", "Financial", [
        data.financialSummary,
      ]);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports</h1>
          <p className="text-xs text-slate-500">
            Sales, Purchase, Inventory Valuation, and Financial Reports
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={exportCurrent} disabled={!data}>
          <Download className="h-3.5 w-3.5" />
          Export Excel
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-1">
            <Label>Start Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>End Date</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Store</Label>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-sm"
            >
              <option value="">All Authorized Stores</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.store_name}</option>
              ))}
            </select>
          </div>
          <Button size="sm" onClick={load}>Apply Filters</Button>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        {(["sales", "purchases", "inventory", "financial"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              tab === t ? "bg-white text-[#016AB9] shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t} Reports
          </button>
        ))}
      </div>

      {data && tab === "financial" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Sales Revenue</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.financialSummary.totalRevenue)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Purchase Expenses</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.financialSummary.totalPurchaseExpenses)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Gross Profit (Est.)</p><p className="mt-1 font-mono text-xl font-bold text-[#016AB9]">{formatCurrency(data.financialSummary.grossProfit)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Customer Outstanding</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.financialSummary.totalCustomerOutstanding)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Supplier Outstanding</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.financialSummary.totalSupplierOutstanding)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Cost of Goods Sold</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.financialSummary.estimatedCogs)}</p></CardContent></Card>
        </div>
      )}

      {data && tab === "sales" && (
        <Card>
          <CardHeader><CardTitle>Sales Report</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-2">Invoice #</th><th className="py-2">Date</th><th className="py-2">Customer</th><th className="py-2">Store</th><th className="py-2 text-right">Total</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.salesInvoices.map((inv) => (
                  <tr key={inv.invoice_number} className="h-9">
                    <td className="font-mono">{inv.invoice_number}</td>
                    <td>{formatDate(inv.invoice_date)}</td>
                    <td>{inv.customer?.name}</td>
                    <td>{inv.store?.store_name}</td>
                    <td className="text-right font-mono tabular-nums">{formatCurrency(inv.grand_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {data && tab === "purchases" && (
        <Card>
          <CardHeader><CardTitle>Purchase Report</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-2">PO #</th><th className="py-2">Date</th><th className="py-2">Supplier</th><th className="py-2">Store</th><th className="py-2 text-right">Total</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.purchaseOrders.map((po) => (
                  <tr key={po.po_number} className="h-9">
                    <td className="font-mono">{po.po_number}</td>
                    <td>{formatDate(po.order_date)}</td>
                    <td>{po.supplier?.supplier_name}</td>
                    <td>{po.store?.store_name}</td>
                    <td className="text-right font-mono tabular-nums">{formatCurrency(po.grand_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {data && tab === "inventory" && (
        <Card>
          <CardHeader><CardTitle>Stock Valuation Report</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-2">SKU</th><th className="py-2">Product</th><th className="py-2">Store</th><th className="py-2 text-right">Available</th><th className="py-2 text-right">Valuation</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.inventory.map((row, idx) => (
                  <tr key={idx} className="h-9">
                    <td className="font-mono">{row.product?.sku}</td>
                    <td>{row.product?.name}</td>
                    <td>{row.store?.store_name}</td>
                    <td className="text-right font-mono tabular-nums">{row.available_qty}</td>
                    <td className="text-right font-mono tabular-nums">
                      {formatCurrency(row.available_qty * Number(row.product?.purchase_price ?? 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
