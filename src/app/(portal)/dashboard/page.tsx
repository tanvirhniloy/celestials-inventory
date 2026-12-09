"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton, StatusText } from "@/components/ui/status";
import { formatCurrency, formatDate } from "@/lib/utils";

const CHART_COLORS = ["#016AB9", "#31A0E1", "#FFC872", "#0f766e", "#64748b"];

interface DashboardPayload {
  role: "admin" | "stock_manager" | "shop_manager" | "supplier";
  kpis: Record<string, number>;
  charts?: {
    salesVsPurchases: { period: string; sales: number; purchases: number }[];
    inventoryByCategory: { name: string; value: number }[];
    storePerformance: { store: string; sales: number; stockValue: number }[];
    topSellingProducts: { product: string; qty: number; revenue: number }[];
  };
  recentInvoices?: Array<{
    id: string;
    invoice_number: string;
    invoice_date: string;
    grand_total: number;
    payment_status: string;
    customer?: { name: string };
  }>;
  recentPurchaseOrders?: Array<{
    id: string;
    po_number: string;
    order_date: string;
    grand_total: number;
    status: string;
    supplier?: { supplier_name: string };
  }>;
  recentMovements?: Array<{
    id: string;
    movement_number: string;
    movement_type: string;
    qty_in: number;
    qty_out: number;
    created_at: string;
    product?: { name: string };
    store?: { store_name: string };
  }>;
  lowStockAlerts?: Array<{
    id: string;
    alert_type: string;
    severity: string;
    message: string;
  }>;
  recentOrders?: Array<{
    id: string;
    po_number: string;
    order_date: string;
    expected_delivery_date: string | null;
    grand_total: number;
    status: string;
    supplier_delivery_status: string;
  }>;
}

function MetricCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const { role, kpis } = data;

  if (role === "supplier") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Supplier Portal</h1>
            <p className="text-xs text-slate-500">
              Assigned Purchase Orders and delivery status for The Celestials
            </p>
          </div>
          <Button asChild>
            <Link href="/documents/purchase-orders">Manage Assigned POs</Link>
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <MetricCard label="Pending Purchase Orders" value={kpis.pendingOrders ?? 0} />
          <MetricCard label="Confirmed Orders" value={kpis.confirmedOrders ?? 0} />
          <MetricCard label="Orders in Progress" value={kpis.inProgressOrders ?? 0} />
          <MetricCard label="Delivered Orders" value={kpis.deliveredOrders ?? 0} />
          <MetricCard label="Rejected Orders" value={kpis.rejectedOrders ?? 0} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Assigned Purchase Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2">PO Number</th>
                    <th className="py-2">Order Date</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Delivery</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.recentOrders ?? []).map((po) => (
                    <tr key={po.id} className="h-10">
                      <td className="font-mono text-xs font-medium">{po.po_number}</td>
                      <td className="text-xs text-slate-600">{formatDate(po.order_date)}</td>
                      <td><StatusText status={po.status} /></td>
                      <td><StatusText status={po.supplier_delivery_status || "pending"} /></td>
                      <td className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(po.grand_total)}
                      </td>
                    </tr>
                  ))}
                  {(data.recentOrders ?? []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                        No purchase orders assigned yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Dashboard</h1>
          <p className="text-xs text-slate-500">
            Live operational overview · Role: {role.replace(/_/g, " ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {role === "admin" && (
            <>
              <Button size="sm" asChild><Link href="/inventory">Add Product</Link></Button>
              <Button size="sm" variant="secondary" asChild><Link href="/documents/sales-orders">Create Sales Order</Link></Button>
              <Button size="sm" variant="accent" asChild><Link href="/documents/purchase-orders">Create Purchase Order</Link></Button>
              <Button size="sm" variant="outline" asChild><Link href="/inventory/transfers">Transfer Stock</Link></Button>
            </>
          )}
          {role === "stock_manager" && (
            <>
              <Button size="sm" asChild><Link href="/documents/purchase-orders">Receive Stock</Link></Button>
              <Button size="sm" variant="outline" asChild><Link href="/inventory/adjustments">Stock Adjustment</Link></Button>
              <Button size="sm" variant="outline" asChild><Link href="/inventory/transfers">Transfer Stock</Link></Button>
            </>
          )}
          {role === "shop_manager" && (
            <>
              <Button size="sm" asChild><Link href="/documents/sales-orders">New Sales Order</Link></Button>
              <Button size="sm" variant="outline" asChild><Link href="/accounts/customers">Customers</Link></Button>
              <Button size="sm" variant="outline" asChild><Link href="/documents/invoices">Invoices</Link></Button>
            </>
          )}
        </div>
      </div>

      {role === "admin" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <MetricCard label="Total Sales" value={formatCurrency(kpis.totalSales)} />
          <MetricCard label="Total Purchases" value={formatCurrency(kpis.totalPurchases)} />
          <MetricCard label="Total Products" value={kpis.totalProducts ?? 0} />
          <MetricCard label="Total Stock Qty" value={kpis.totalStockQuantity ?? 0} />
          <MetricCard label="Inventory Value" value={formatCurrency(kpis.totalInventoryValue)} />
          <MetricCard label="Outstanding Payments" value={formatCurrency(kpis.outstandingPayments)} />
          <MetricCard label="Total Customers" value={kpis.totalCustomers ?? 0} />
          <MetricCard label="Total Suppliers" value={kpis.totalSuppliers ?? 0} />
          <MetricCard label="Total Stores" value={kpis.totalStores ?? 0} />
          <MetricCard label="Pending Purchase Orders" value={kpis.pendingPurchaseOrders ?? 0} />
          <MetricCard label="Pending Sales Orders" value={kpis.pendingSalesOrders ?? 0} />
          <MetricCard label="Low Stock Products" value={kpis.lowStockCount ?? 0} />
        </div>
      )}

      {role === "stock_manager" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Total Products" value={kpis.totalProducts ?? 0} />
          <MetricCard label="Total Stock" value={kpis.totalStockQuantity ?? 0} />
          <MetricCard label="Low Stock" value={kpis.lowStockCount ?? 0} />
          <MetricCard label="Out of Stock" value={kpis.outOfStockCount ?? 0} />
          <MetricCard label="Pending Stock Receipts" value={kpis.pendingPurchaseOrders ?? 0} />
          <MetricCard label="Pending Transfers" value={kpis.pendingTransfers ?? 0} />
          <MetricCard label="Damaged Stock" value={kpis.damagedStockQuantity ?? 0} />
          <MetricCard label="Inventory Value" value={formatCurrency(kpis.totalInventoryValue)} />
        </div>
      )}

      {role === "shop_manager" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <MetricCard label="Today's Sales" value={formatCurrency(kpis.todaySales)} />
          <MetricCard label="Monthly Sales" value={formatCurrency(kpis.monthlySales)} />
          <MetricCard label="Total Invoices" value={kpis.totalInvoices ?? 0} />
          <MetricCard label="Pending Orders" value={kpis.pendingSalesOrders ?? 0} />
          <MetricCard label="Available Stock" value={kpis.availableStockQuantity ?? 0} />
        </div>
      )}

      {data.charts && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Sales vs Purchases</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {data.charts.salesVsPurchases.length === 0 ? (
                <p className="py-16 text-center text-xs text-slate-500">
                  No sales or purchase transactions recorded yet.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.charts.salesVsPurchases}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="sales" stroke="#016AB9" strokeWidth={2} name="Sales" />
                    <Line type="monotone" dataKey="purchases" stroke="#31A0E1" strokeWidth={2} name="Purchases" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Inventory by Category</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {data.charts.inventoryByCategory.length === 0 ? (
                <p className="py-16 text-center text-xs text-slate-500">
                  No inventory balances recorded yet.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.charts.inventoryByCategory}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {data.charts.inventoryByCategory.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Store Performance</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {data.charts.storePerformance.length === 0 ? (
                <p className="py-16 text-center text-xs text-slate-500">
                  No store performance records yet.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.storePerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="store" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="sales" fill="#016AB9" name="Sales" />
                    <Bar dataKey="stockValue" fill="#FFC872" name="Stock Value" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Top Selling Products</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {data.charts.topSellingProducts.length === 0 ? (
                <p className="py-16 text-center text-xs text-slate-500">
                  No product sales recorded yet.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.topSellingProducts} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="product" type="category" width={120} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="#31A0E1" name="Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Stock Movements</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Product</th>
                    <th className="py-2">Store</th>
                    <th className="py-2">Type</th>
                    <th className="py-2 text-right">In / Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.recentMovements ?? []).map((m) => (
                    <tr key={m.id} className="h-9">
                      <td className="font-medium text-slate-900">{m.product?.name ?? "—"}</td>
                      <td className="text-slate-600">{m.store?.store_name ?? "—"}</td>
                      <td><StatusText status={m.movement_type} /></td>
                      <td className="text-right font-mono tabular-nums">
                        {m.qty_in > 0 ? `+${m.qty_in}` : `-${m.qty_out}`}
                      </td>
                    </tr>
                  ))}
                  {(data.recentMovements ?? []).length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        No stock movements yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Low Stock Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(data.lowStockAlerts ?? []).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-md border border-slate-200 bg-[#FEE2B3]/30 px-3 py-2 text-xs"
                >
                  <span className="text-slate-800">{a.message}</span>
                  <StatusText status={a.severity} />
                </div>
              ))}
              {(data.lowStockAlerts ?? []).length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  No active stock alerts.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
