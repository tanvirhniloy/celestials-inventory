"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import type { CompanySettings } from "@/types/database";

export default function SettingsPage() {
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => setSettings(d.settings ?? null));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaved(false);
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    setSaved(true);
  };

  if (!settings) {
    return <p className="text-sm text-slate-500">Loading settings...</p>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Company Settings</h1>
          <p className="text-xs text-slate-500">
            Configure The Celestials branding, document prefixes, stock rules, and approval workflows
          </p>
        </div>
        <Button type="submit">Save Settings</Button>
      </div>

      {saved && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
          Settings saved and logged in the audit trail.
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>Company Profile</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Company Name</Label>
            <Input value={settings.company_name} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Email</Label>
            <Input value={settings.email ?? ""} onChange={(e) => setSettings({ ...settings, email: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Phone</Label>
            <Input value={settings.phone ?? ""} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Website</Label>
            <Input value={settings.website ?? ""} onChange={(e) => setSettings({ ...settings, website: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Address</Label>
            <Input value={settings.address ?? ""} onChange={(e) => setSettings({ ...settings, address: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Default Currency</Label>
            <Input value={settings.default_currency} onChange={(e) => setSettings({ ...settings, default_currency: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Time Zone</Label>
            <Input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Document Prefixes & Stock Controls</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label>Invoice Prefix</Label>
            <Input value={settings.invoice_prefix} onChange={(e) => setSettings({ ...settings, invoice_prefix: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>PO Prefix</Label>
            <Input value={settings.po_prefix} onChange={(e) => setSettings({ ...settings, po_prefix: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Sales Order Prefix</Label>
            <Input value={settings.so_prefix} onChange={(e) => setSettings({ ...settings, so_prefix: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Dead Stock Days</Label>
            <Input type="number" value={settings.dead_stock_days} onChange={(e) => setSettings({ ...settings, dead_stock_days: Number(e.target.value) })} />
          </div>
          <div className="sm:col-span-3 space-y-2 pt-2 text-xs text-slate-700">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.reserve_stock_on_order_confirm} onChange={(e) => setSettings({ ...settings, reserve_stock_on_order_confirm: e.target.checked })} />
              Reserve stock automatically when Sales Order is approved
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.require_po_approval} onChange={(e) => setSettings({ ...settings, require_po_approval: e.target.checked })} />
              Require Admin approval before sending Purchase Orders
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.require_adjustment_approval} onChange={(e) => setSettings({ ...settings, require_adjustment_approval: e.target.checked })} />
              Require Admin approval for Stock Adjustments
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.require_transfer_approval} onChange={(e) => setSettings({ ...settings, require_transfer_approval: e.target.checked })} />
              Require Admin approval for Stock Transfers
            </label>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
