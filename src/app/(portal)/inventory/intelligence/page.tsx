"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Skeleton, StatusText } from "@/components/ui/status";
import { formatCurrency, formatDate } from "@/lib/utils";
import type {
  DeadStockEntry,
  ReorderRecommendation,
  StockoutPrediction,
  StoreHealthScore,
  UnusualMovementAlert,
} from "@/lib/intelligence";

interface IntelligencePayload {
  deadStockThresholdDays: number;
  hasHistoricalSales: boolean;
  stockoutPredictions: StockoutPrediction[];
  reorderRecommendations: ReorderRecommendation[];
  deadStock: DeadStockEntry[];
  unusualMovements: UnusualMovementAlert[];
  storeHealthScores: StoreHealthScore[];
}

export default function StockIntelligencePage() {
  const router = useRouter();
  const [data, setData] = useState<IntelligencePayload | null>(null);
  const [deadDays, setDeadDays] = useState("60");
  const [loading, setLoading] = useState(true);
  const [creatingPoKey, setCreatingPoKey] = useState<string | null>(null);

  const load = async (days: string) => {
    setLoading(true);
    const res = await fetch(`/api/intelligence?deadStockDays=${encodeURIComponent(days)}`);
    const d = await res.json();
    setData(d);
    setLoading(false);
  };

  useEffect(() => {
    load(deadDays);
  }, []);

  const createDraftPo = async (rec: ReorderRecommendation) => {
    if (!rec.supplierId) return;
    setCreatingPoKey(`${rec.productId}:${rec.storeId}`);
    await fetch("/api/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplier_id: rec.supplierId,
        destination_store_id: rec.storeId,
        notes: `Created from Celestials Stock Intelligence reorder recommendation for ${rec.sku}`,
        submit: false,
        items: [
          {
            product_id: rec.productId,
            quantity: rec.recommendedOrderQty,
            unit_price:
              rec.recommendedOrderQty > 0
                ? Number((rec.estimatedCost / rec.recommendedOrderQty).toFixed(2))
                : 0,
            discount_amount: 0,
            tax_rate: 0,
          },
        ],
      }),
    });
    setCreatingPoKey(null);
    router.push("/documents/purchase-orders");
  };

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Sparkles className="h-5 w-5 text-[#016AB9]" />
            Celestials Stock Intelligence
          </h1>
          <p className="text-xs text-slate-500">
            Real-time inventory decision support computed from actual sales velocity and stock movements
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label>Dead Stock Window (Days)</Label>
            <Input
              type="number"
              min={7}
              value={deadDays}
              onChange={(e) => setDeadDays(e.target.value)}
              className="w-32"
            />
          </div>
          <Button size="sm" variant="outline" onClick={() => load(deadDays)}>
            Recalculate
          </Button>
        </div>
      </div>

      {!data.hasHistoricalSales && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#FFC872] bg-[#FEE2B3]/40 p-4 text-xs text-slate-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <strong>Insufficient Historical Sales Data:</strong> No 30-day sales issues were found in the ledger yet. Stockout forecasting and velocity-based reorder recommendations will activate automatically once invoices are issued.
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {data.storeHealthScores.map((st) => (
          <Card key={st.storeId}>
            <CardHeader>
              <CardTitle>{st.storeName} · Inventory Health</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-2xl font-bold text-[#016AB9] tabular-nums">
                  {st.score} / 100
                </span>
                <span className="text-xs text-slate-500">
                  Availability {st.availabilityRatio}% · Accuracy {st.movementAccuracyRatio}%
                </span>
              </div>
              <p className="text-xs text-slate-600">{st.explanation}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stockout Prediction</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Product</th>
                <th className="py-2">Store</th>
                <th className="py-2 text-right">Current</th>
                <th className="py-2 text-right">Avg Daily Sales</th>
                <th className="py-2 text-right">Est. Days Left</th>
                <th className="py-2">Risk Level</th>
                <th className="py-2">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.stockoutPredictions.map((p) => (
                <tr key={`${p.productId}:${p.storeName}`} className="h-9">
                  <td className="font-medium text-slate-900">{p.productName}</td>
                  <td className="text-slate-600">{p.storeName}</td>
                  <td className="text-right font-mono tabular-nums">{p.currentStock}</td>
                  <td className="text-right font-mono tabular-nums">{p.avgDailySales}</td>
                  <td className="text-right font-mono tabular-nums">
                    {p.estimatedDaysRemaining === null ? "—" : `${p.estimatedDaysRemaining}d`}
                  </td>
                  <td><StatusText status={p.riskLevel} /></td>
                  <td className="text-slate-600">{p.recommendedAction}</td>
                </tr>
              ))}
              {data.stockoutPredictions.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No inventory items recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Smart Reorder Recommendations</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Product</th>
                <th className="py-2">Store</th>
                <th className="py-2 text-right">Available</th>
                <th className="py-2 text-right">Incoming</th>
                <th className="py-2 text-right">Recommended Qty</th>
                <th className="py-2 text-right">Est. Cost</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.reorderRecommendations.map((r) => (
                <tr key={`${r.productId}:${r.storeId}`} className="h-10">
                  <td className="font-medium text-slate-900">{r.productName}</td>
                  <td>{r.storeName}</td>
                  <td className="text-right font-mono tabular-nums">{r.currentStock}</td>
                  <td className="text-right font-mono tabular-nums">{r.incomingStock}</td>
                  <td className="text-right font-mono font-semibold text-[#016AB9] tabular-nums">
                    {r.recommendedOrderQty}
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {formatCurrency(r.estimatedCost)}
                  </td>
                  <td className="text-right">
                    <Button
                      size="sm"
                      variant="accent"
                      disabled={!r.supplierId || creatingPoKey === `${r.productId}:${r.storeId}`}
                      onClick={() => createDraftPo(r)}
                    >
                      {r.supplierId ? "Create Draft PO" : "Assign Supplier First"}
                    </Button>
                  </td>
                </tr>
              ))}
              {data.reorderRecommendations.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No reorder recommendations triggered with current historical demand.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dead Stock Detection ({data.deadStockThresholdDays}+ days)</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Product</th>
                  <th className="py-2">Store</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.deadStock.map((d) => (
                  <tr key={`${d.productId}:${d.storeName}`} className="h-9">
                    <td className="font-medium">{d.productName}</td>
                    <td>{d.storeName}</td>
                    <td className="text-right font-mono tabular-nums">{d.availableQty}</td>
                    <td className="text-right font-mono tabular-nums">
                      {formatCurrency(d.inventoryValue)}
                    </td>
                  </tr>
                ))}
                {data.deadStock.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No dead stock detected.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Unusual Stock Movement Alerts</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Product</th>
                  <th className="py-2">Flag</th>
                  <th className="py-2 text-right">Delta</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.unusualMovements.map((u) => (
                  <tr key={u.movementId} className="h-9">
                    <td className="font-medium">{u.productName}</td>
                    <td className="text-amber-700">{u.flagReason}</td>
                    <td className="text-right font-mono tabular-nums">{u.qtyChange}</td>
                    <td>{formatDate(u.createdAt)}</td>
                  </tr>
                ))}
                {data.unusualMovements.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No unusual stock movements flagged.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
