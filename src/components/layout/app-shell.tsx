"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  Users,
  X,
} from "lucide-react";
import type { Profile, UserRole } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface NavChild {
  label: string;
  href: string;
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  label: string;
  href?: string;
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
  children?: NavChild[];
}

const NAV_ITEMS: NavGroup[] = [
  {
    label: "My Dashboard",
    href: "/dashboard",
    roles: ["admin", "stock_manager", "shop_manager", "supplier"],
    icon: LayoutDashboard,
  },
  {
    label: "Accounts",
    roles: ["admin", "stock_manager", "shop_manager"],
    icon: Users,
    children: [
      {
        label: "Customer List",
        href: "/accounts/customers",
        roles: ["admin", "shop_manager"],
        icon: Users,
      },
      {
        label: "Supplier List",
        href: "/accounts/suppliers",
        roles: ["admin", "stock_manager"],
        icon: Truck,
      },
    ],
  },
  {
    label: "Inventory",
    roles: ["admin", "stock_manager", "shop_manager"],
    icon: Boxes,
    children: [
      {
        label: "Inventory List",
        href: "/inventory",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: Package,
      },
      {
        label: "Manage Categories",
        href: "/inventory/categories",
        roles: ["admin", "stock_manager"],
        icon: FolderTree,
      },
      {
        label: "Stores",
        href: "/inventory/stores",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: Store,
      },
      {
        label: "Stock Movements",
        href: "/inventory/movements",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: Activity,
      },
      {
        label: "Stock Transfers",
        href: "/inventory/transfers",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: ArrowLeftRight,
      },
      {
        label: "Stock Adjustments",
        href: "/inventory/adjustments",
        roles: ["admin", "stock_manager"],
        icon: ClipboardCheck,
      },
      {
        label: "Stock Alerts",
        href: "/inventory/alerts",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: AlertTriangle,
      },
      {
        label: "Stock Intelligence",
        href: "/inventory/intelligence",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: Sparkles,
      },
    ],
  },
  {
    label: "Documents",
    roles: ["admin", "stock_manager", "shop_manager", "supplier"],
    icon: FileText,
    children: [
      {
        label: "Sales Orders",
        href: "/documents/sales-orders",
        roles: ["admin", "shop_manager"],
        icon: ShoppingBag,
      },
      {
        label: "Purchase Orders",
        href: "/documents/purchase-orders",
        roles: ["admin", "stock_manager", "supplier"],
        icon: FileSpreadsheet,
      },
      {
        label: "Invoices",
        href: "/documents/invoices",
        roles: ["admin", "shop_manager"],
        icon: FileText,
      },
      {
        label: "Delivery Notes",
        href: "/documents/delivery-notes",
        roles: ["admin", "stock_manager", "shop_manager"],
        icon: Truck,
      },
      {
        label: "Credit Notes",
        href: "/documents/credit-notes",
        roles: ["admin", "shop_manager"],
        icon: CreditCard,
      },
    ],
  },
  {
    label: "Reports",
    href: "/reports",
    roles: ["admin", "stock_manager", "shop_manager"],
    icon: BarChart3,
  },
  {
    label: "Users",
    href: "/users",
    roles: ["admin"],
    icon: ShieldCheck,
  },
  {
    label: "Settings",
    href: "/settings",
    roles: ["admin"],
    icon: Settings,
  },
];

interface SearchResult {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  href: string;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Accounts: true,
    Inventory: true,
    Documents: true,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showSearch, setShowSearch] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => setNotifications(d.notifications ?? []))
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => {
          setSearchResults(d.results ?? []);
          setShowSearch(true);
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markNotificationRead = async (id: string, linkUrl?: string | null) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setShowNotifications(false);
    if (linkUrl) router.push(linkUrl);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const allowedGroups = NAV_ITEMS.filter((g) => g.roles.includes(profile.role));

  const SidebarBody = () => (
    <div className="flex h-full flex-col bg-[#016AB9] text-white">
      <div className="flex h-14 items-center justify-between border-b border-white/15 px-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 overflow-hidden whitespace-nowrap"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#FFC872] text-slate-900">
            <Building2 className="h-4 w-4" />
          </div>
          {!collapsed && (
            <span className="text-sm font-semibold tracking-tight text-white">
              Celestials Inventory
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden rounded p-1 text-white/80 hover:bg-white/10 hover:text-white lg:inline-flex"
          aria-label="Toggle sidebar"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {allowedGroups.map((group) => {
          const GroupIcon = group.icon;
          if (group.href) {
            const active = pathname === group.href;
            return (
              <Link
                key={group.label}
                href={group.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#FFC872] text-slate-900"
                    : "text-white/90 hover:bg-white/10"
                }`}
              >
                <GroupIcon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{group.label}</span>}
              </Link>
            );
          }

          const allowedChildren = (group.children ?? []).filter((c) =>
            c.roles.includes(profile.role)
          );
          if (allowedChildren.length === 0) return null;
          const isOpen = openGroups[group.label] ?? true;

          return (
            <div key={group.label} className="pt-1">
              <button
                type="button"
                onClick={() =>
                  setOpenGroups((prev) => ({
                    ...prev,
                    [group.label]: !isOpen,
                  }))
                }
                className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-xs font-semibold text-white/75 hover:bg-white/10 hover:text-white"
              >
                <span className="flex items-center gap-2.5">
                  <GroupIcon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{group.label}</span>}
                </span>
                {!collapsed && (
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      isOpen ? "" : "-rotate-90"
                    }`}
                  />
                )}
              </button>
              {isOpen && !collapsed && (
                <div className="mt-1 space-y-0.5 pl-4">
                  {allowedChildren.map((child) => {
                    const ChildIcon = child.icon;
                    const active = pathname === child.href;
                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                          active
                            ? "bg-[#FFC872] font-semibold text-slate-900"
                            : "text-white/85 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {profile.role === "admin" && (
          <Link
            href="/audit-logs"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              pathname === "/audit-logs"
                ? "bg-[#FFC872] text-slate-900"
                : "text-white/90 hover:bg-white/10"
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Audit Logs</span>}
          </Link>
        )}
      </nav>

      <div className="border-t border-white/15 p-3">
        <div className="flex items-center justify-between gap-2">
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {profile.full_name}
              </p>
              <p className="truncate text-[11px] text-[#FEE2B3] capitalize">
                {profile.role.replace(/_/g, " ")}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white text-slate-900">
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarBody />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">
            <SidebarBody />
          </div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="text-sm font-semibold text-[#016AB9]">
              The Celestials
            </span>
          </div>

          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowSearch(true)}
              placeholder="Search SKU, barcode, customers, orders, invoices..."
              className="pl-8 pr-8"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setShowSearch(false);
                }}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {showSearch && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-40 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                {searchResults.map((res) => (
                  <button
                    key={`${res.type}-${res.id}`}
                    type="button"
                    onClick={() => {
                      setShowSearch(false);
                      setSearchQuery("");
                      router.push(res.href);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs hover:bg-[#FEE2B3]/35"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{res.title}</p>
                      <p className="text-slate-500">{res.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-medium text-[#016AB9]">
                      {res.type}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setShowNotifications((s) => !s)}
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4 text-slate-700" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FFC872] px-1 text-[10px] font-bold text-slate-900">
                  {unreadCount}
                </span>
              )}
            </Button>

            {showNotifications && (
              <div className="absolute right-0 top-11 z-40 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Notifications
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {unreadCount} unread
                  </span>
                </div>
                <div className="max-h-72 space-y-1.5 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      No notifications yet
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => markNotificationRead(n.id, n.link_url)}
                        className={`w-full rounded-md p-2 text-left text-xs transition-colors ${
                          n.is_read
                            ? "bg-white text-slate-600 hover:bg-slate-50"
                            : "bg-[#FEE2B3]/40 text-slate-900 hover:bg-[#FEE2B3]/60"
                        }`}
                      >
                        <p className="font-medium">{n.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {n.message}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 bg-slate-50/40 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
