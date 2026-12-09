"use client";

import React, { useState } from "react";
import { Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseSpreadsheetFile } from "@/lib/csv";

export interface ImportFieldSpec {
  key: string;
  label: string;
  required?: boolean;
}

interface CsvImporterProps {
  entityLabel: string;
  fields: ImportFieldSpec[];
  onImportConfirm: (rows: Record<string, string>[]) => Promise<{
    importedCount: number;
    errors: string[];
  }>;
  onComplete?: () => void;
}

export function CsvImporter({
  entityLabel,
  fields,
  onImportConfirm,
  onComplete,
}: CsvImporterProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [mappedRows, setMappedRows] = useState<Record<string, string>[]>([]);
  const [summary, setSummary] = useState<{
    importedCount: number;
    errors: string[];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { headers: hdrs, rows } = await parseSpreadsheetFile(file);
    setHeaders(hdrs);
    setRawRows(rows);
    const autoMap: Record<string, string> = {};
    for (const f of fields) {
      const match = hdrs.find(
        (h) =>
          h.toLowerCase() === f.key.toLowerCase() ||
          h.toLowerCase().replace(/\s+/g, "_") === f.key.toLowerCase()
      );
      if (match) autoMap[f.key] = match;
    }
    setMapping(autoMap);
    setStep(2);
  };

  const handleValidatePreview = () => {
    const errs: string[] = [];
    const output: Record<string, string>[] = [];

    for (const f of fields) {
      if (f.required && !mapping[f.key]) {
        errs.push(`Required column mapping missing for "${f.label}"`);
      }
    }

    rawRows.forEach((r, idx) => {
      const obj: Record<string, string> = {};
      for (const f of fields) {
        const src = mapping[f.key];
        obj[f.key] = src ? r[src] ?? "" : "";
        if (f.required && !obj[f.key]) {
          errs.push(`Row ${idx + 2}: missing required value for "${f.label}"`);
        }
      }
      output.push(obj);
    });

    setValidationErrors(errs);
    setMappedRows(output);
    setStep(3);
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const res = await onImportConfirm(mappedRows);
      setSummary(res);
      setStep(4);
      onComplete?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-xs text-slate-500">
        <span className={step === 1 ? "font-semibold text-[#016AB9]" : ""}>
          1. Upload File
        </span>
        <span>·</span>
        <span className={step === 2 ? "font-semibold text-[#016AB9]" : ""}>
          2. Map Columns
        </span>
        <span>·</span>
        <span className={step === 3 ? "font-semibold text-[#016AB9]" : ""}>
          3. Validate & Preview
        </span>
        <span>·</span>
        <span className={step === 4 ? "font-semibold text-[#016AB9]" : ""}>
          4. Import Summary
        </span>
      </div>

      {step === 1 && (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center hover:border-[#016AB9]">
          <Upload className="mb-2 h-6 w-6 text-[#016AB9]" />
          <span className="text-sm font-medium text-slate-800">
            Upload {entityLabel} CSV or Excel (.xlsx)
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Select a spreadsheet file matching your template
          </span>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={handleFile}
          />
        </label>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            Detected {rawRows.length} rows. Map spreadsheet columns to{" "}
            {entityLabel} fields:
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.key} className="flex flex-col gap-1">
                <label className="text-xs font-medium text-slate-700">
                  {f.label} {f.required ? "*" : ""}
                </label>
                <select
                  value={mapping[f.key] ?? ""}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="">-- Ignore --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={handleValidatePreview}>Validate & Preview</Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          {validationErrors.length > 0 && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                {validationErrors.length} validation issue(s) found
              </div>
              <ul className="list-disc space-y-0.5 pl-4">
                {validationErrors.slice(0, 6).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="max-h-56 overflow-auto rounded-md border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {fields.slice(0, 5).map((f) => (
                    <th key={f.key} className="px-3 py-2">
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mappedRows.slice(0, 8).map((r, i) => (
                  <tr key={i}>
                    {fields.slice(0, 5).map((f) => (
                      <td key={f.key} className="px-3 py-1.5 text-slate-800">
                        {r[f.key] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button
              disabled={validationErrors.length > 0 || submitting}
              onClick={handleConfirm}
            >
              {submitting
                ? "Importing..."
                : `Confirm Import (${mappedRows.length} rows)`}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && summary && (
        <div className="rounded-lg border border-slate-200 bg-[#FEE2B3]/30 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Import Complete
          </div>
          <p className="mt-1 text-xs text-slate-700">
            Successfully imported {summary.importedCount} {entityLabel} record(s).
          </p>
          {summary.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-4 text-xs text-red-700">
              {summary.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
