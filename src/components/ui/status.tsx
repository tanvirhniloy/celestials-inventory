import * as React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-slate-100", className)}
      {...props}
    />
  );
}

export function StatusText({
  status,
}: {
  status: string;
}) {
  const s = status.toLowerCase();
  const color =
    s === "active" ||
    s === "paid" ||
    s === "completed" ||
    s === "received" ||
    s === "delivered" ||
    s === "in_stock" ||
    s === "approved" ||
    s === "confirmed"
      ? "text-emerald-700"
      : s === "out_of_stock" ||
          s === "overdue" ||
          s === "cancelled" ||
          s === "rejected" ||
          s === "critical" ||
          s === "failed"
        ? "text-red-600"
        : s === "low_stock" ||
            s === "partially_paid" ||
            s === "partially_received" ||
            s === "pending" ||
            s === "pending_approval" ||
            s === "warning"
          ? "text-amber-700"
          : "text-[#016AB9]";

  return (
    <span className={cn("text-xs font-medium capitalize", color)}>
      {status.replace(/_/g, " ")}
    </span>
  );
}
