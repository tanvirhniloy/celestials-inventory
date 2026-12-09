import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatCurrency, formatDate } from "@/lib/utils";

export interface PdfLineItem {
  name: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  lineTotal: number;
}

export interface PdfDocumentPayload {
  docType: "SALES ORDER" | "PURCHASE ORDER" | "SALES INVOICE" | "DELIVERY NOTE" | "REPORT";
  docNumber: string;
  date: string;
  dueDate?: string;
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  counterpartyLabel: string;
  counterpartyName: string;
  counterpartyAddress?: string;
  storeName?: string;
  status?: string;
  currency?: string;
  items: PdfLineItem[];
  subtotal?: number;
  discountTotal?: number;
  taxTotal?: number;
  grandTotal?: number;
  paidAmount?: number;
  dueAmount?: number;
  notes?: string;
}

export function generateBrandedDocumentPdf(payload: PdfDocumentPayload) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const currency = payload.currency || "USD";

  // Deep Blue Brand Header (#016AB9)
  doc.setFillColor(1, 106, 185);
  doc.rect(0, 0, 595, 84, "F");

  // Warm Gold accent strip (#FFC872)
  doc.setFillColor(255, 200, 114);
  doc.rect(0, 84, 595, 4, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(payload.companyName || "The Celestials", 40, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    [payload.companyAddress, payload.companyPhone, payload.companyEmail]
      .filter(Boolean)
      .join("  |  ") || "Celestials Inventory Management",
    40,
    58
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(payload.docType, 555, 38, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`#${payload.docNumber}`, 555, 56, { align: "right" });

  // Metadata block
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(payload.counterpartyLabel, 40, 118);
  doc.setFont("helvetica", "normal");
  doc.text(payload.counterpartyName, 40, 134);
  if (payload.counterpartyAddress) {
    doc.setTextColor(71, 85, 105);
    doc.text(payload.counterpartyAddress, 40, 149);
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.text("Document Details", 370, 118);
  doc.setFont("helvetica", "normal");
  doc.text(`Date: ${formatDate(payload.date)}`, 370, 134);
  if (payload.dueDate) {
    doc.text(`Due Date: ${formatDate(payload.dueDate)}`, 370, 149);
  }
  if (payload.storeName) {
    doc.text(`Store: ${payload.storeName}`, 370, 164);
  }
  if (payload.status) {
    doc.text(`Status: ${payload.status.toUpperCase()}`, 370, 179);
  }

  const showPrices = payload.docType !== "DELIVERY NOTE";

  autoTable(doc, {
    startY: 200,
    head: showPrices
      ? [["Item", "SKU", "Qty", "Unit Price", "Discount", "Total"]]
      : [["Item", "SKU", "Quantity"]],
    body: payload.items.map((item) =>
      showPrices
        ? [
            item.name,
            item.sku || "—",
            String(item.quantity),
            formatCurrency(item.unitPrice, currency),
            formatCurrency(item.discount || 0, currency),
            formatCurrency(item.lineTotal, currency),
          ]
        : [item.name, item.sku || "—", String(item.quantity)]
    ),
    headStyles: {
      fillColor: [1, 106, 185],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [254, 226, 179], // Subtle Soft Cream tint (#FEE2B3)
    },
    styles: {
      fontSize: 9,
      cellPadding: 7,
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 260;

  if (showPrices && payload.grandTotal !== undefined) {
    let y = finalY + 24;
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    if (payload.subtotal !== undefined) {
      doc.text("Subtotal:", 400, y);
      doc.text(formatCurrency(payload.subtotal, currency), 555, y, { align: "right" });
      y += 16;
    }
    if (payload.discountTotal) {
      doc.text("Discount:", 400, y);
      doc.text(`-${formatCurrency(payload.discountTotal, currency)}`, 555, y, { align: "right" });
      y += 16;
    }
    if (payload.taxTotal) {
      doc.text("Tax:", 400, y);
      doc.text(formatCurrency(payload.taxTotal, currency), 555, y, { align: "right" });
      y += 16;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(1, 106, 185);
    doc.text("Grand Total:", 400, y + 4);
    doc.text(formatCurrency(payload.grandTotal, currency), 555, y + 4, { align: "right" });
    y += 22;

    if (payload.paidAmount !== undefined) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text("Paid Amount:", 400, y);
      doc.text(formatCurrency(payload.paidAmount, currency), 555, y, { align: "right" });
      y += 16;
      doc.setFont("helvetica", "bold");
      doc.text("Balance Due:", 400, y);
      doc.text(formatCurrency(payload.dueAmount ?? 0, currency), 555, y, { align: "right" });
    }
  }

  if (payload.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("Notes:", 40, finalY + 24);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(payload.notes, 40, finalY + 38, { maxWidth: 320 });
  }

  doc.save(`${payload.docNumber}.pdf`);
}
