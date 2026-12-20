"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import {
  ensurePriceList,
  importProductRows,
  parseCsvProducts,
  type PriceListChoice,
} from "../../../lib/storefront-catalogue-client";

const SAMPLE_CSV = `name,price,category,description,image
Smoked Jollof Rice,8500,mains,Slow-cooked over open flame,
Charred Suya Skewers,7000,grill,House yaji and lime,`;

export function BulkImportPanel({
  storefrontId,
  businessId,
  priceLists,
  categories,
}: {
  storefrontId: string;
  businessId: string;
  priceLists: readonly PriceListChoice[];
  categories: ReadonlyArray<{ id: string; slug: string; name: string }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string>("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState<Array<{ index: number; message: string }>>([]);

  async function runImport() {
    setError("");
    setResult("");
    setFailed([]);
    setBusy(true);
    try {
      const rows = parseCsvProducts(csv);
      const priceListId = await ensurePriceList(businessId, priceLists);
      const outcome = await importProductRows({
        rows,
        businessId,
        storefrontId,
        priceListId,
        categories,
      });
      setResult(
        `${outcome.created} product${outcome.created === 1 ? "" : "s"} imported as drafts. Publish each approved product from the catalogue list.`,
      );
      setFailed(outcome.failed);
      if (outcome.failed.length === 0) {
        toast.success("Bulk import complete.");
        setOpen(false);
      } else {
        toast.error(`${outcome.failed.length} row(s) need attention.`);
      }
      router.refresh();
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "The import could not run.");
    } finally {
      setBusy(false);
    }
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    setCsv(await file.text());
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="bs-kicker">Bulk import</p>
          <h2 className="bs-display mt-1 text-2xl">Bring your menu in one go.</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Upload a simple CSV with name, price and optional category, description and image URL.
            Each imported product is priced and saved as a draft. Publish approved products
            separately. Imported image URLs start as pending media and need approval in the Media
            library before customers see them.
          </p>
        </div>
        <button type="button" className="bs-btn bs-btn-light" onClick={() => setOpen(!open)}>
          {open ? "Close importer" : "Open CSV importer"}
        </button>
      </div>
      {open ? (
        <div className="mt-5 grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="bs-btn bs-btn-light cursor-pointer text-xs">
              Choose CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(event) => void readFile(event.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              className="text-xs font-medium text-[var(--bs-accent)] underline-offset-4 hover:underline"
              onClick={() => setCsv(SAMPLE_CSV)}
            >
              Load example format
            </button>
          </div>
          <textarea
            className="bs-textarea min-h-44 font-mono text-xs"
            value={csv}
            onChange={(event) => setCsv(event.target.value)}
            aria-label="CSV products"
          />
          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
            >
              {error}
            </p>
          ) : null}
          {result ? (
            <p
              role="status"
              className="rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-sm text-[#1f6b4a]"
            >
              {result}
            </p>
          ) : null}
          {failed.length > 0 ? (
            <ul className="space-y-1 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs text-[#7a4a12]">
              {failed.map((item) => (
                <li key={`${item.index}-${item.message}`}>
                  Row {item.index + 1}: {item.message}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex justify-end">
            <button
              type="button"
              className="bs-btn bs-btn-primary"
              disabled={busy}
              onClick={() => void runImport()}
            >
              {busy ? "Importing…" : "Import as drafts"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
