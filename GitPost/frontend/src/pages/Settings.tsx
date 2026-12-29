import { useRef, useState, type DragEvent } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, type DatasetStatusResponse } from '../lib/api';
import { formatNumber } from '../lib/format';
import { useDataset } from '../context/DatasetContext';
import {
  ErrorBanner,
  LimitedHistoryBanner,
  SimulatedStockBadge,
} from '../components/StatusBadge';

interface MappingField {
  canonical: string;
  label: string;
  required: boolean;
  aliases: string[];
}

const MAPPING_FIELDS: MappingField[] = [
  { canonical: 'InvoiceDate', label: 'Date', required: true, aliases: ['invoicedate', 'date', 'billdate', 'orderdate', 'dt'] },
  { canonical: 'ProductName', label: 'Product', required: true, aliases: ['productname', 'product', 'item', 'itemname', 'description', 'name'] },
  { canonical: 'Quantity', label: 'Quantity', required: true, aliases: ['quantity', 'qty', 'units', 'count'] },
  { canonical: 'UnitPrice', label: 'UnitPrice', required: true, aliases: ['unitprice', 'price', 'rate', 'cost', 'mrp'] },
  { canonical: 'InvoiceNo', label: 'InvoiceNo', required: true, aliases: ['invoiceno', 'invoice', 'billno', 'bill', 'orderid', 'receiptno'] },
  { canonical: 'CustomerID', label: 'CustomerID (Optional)', required: false, aliases: ['customerid', 'customer', 'custid', 'buyerid', 'clientid'] },
  { canonical: 'CurrentStock', label: 'CurrentStock (Optional)', required: false, aliases: ['currentstock', 'stock', 'inventory', 'onhand', 'stockqty'] },
  { canonical: 'StockCode', label: 'StockCode (Optional)', required: false, aliases: ['stockcode', 'sku', 'productid', 'itemcode', 'code'] },
  { canonical: 'Category', label: 'Category (Optional)', required: false, aliases: ['category', 'dept', 'department', 'group'] },
];

function parseCsvHeaderLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result.filter((h) => h.length > 0);
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function autoMapHeaders(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();
  for (const field of MAPPING_FIELDS) {
    const targetNorm = norm(field.canonical);
    const exact = headers.find((h) => !usedHeaders.has(h) && norm(h) === targetNorm);
    if (exact) {
      mapping[field.canonical] = exact;
      usedHeaders.add(exact);
      continue;
    }
    const aliasMatch = headers.find(
      (h) => !usedHeaders.has(h) && field.aliases.includes(norm(h))
    );
    if (aliasMatch) {
      mapping[field.canonical] = aliasMatch;
      usedHeaders.add(aliasMatch);
    }
  }
  return mapping;
}

export default function Settings() {
  const { status, notifyDatasetChanged } = useDataset();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [needsManualMap, setNeedsManualMap] = useState(false);

  const [currency, setCurrency] = useState<'INR' | 'GBP'>('INR');
  const [gbpRate, setGbpRate] = useState('105.0');

  const [uploading, setUploading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<DatasetStatusResponse | null>(null);

  const activeSummary = (lastResult ?? status)?.cleaning_summary;
  const isSimulated = Boolean((lastResult ?? status)?.is_stock_simulated);
  const isLimited = Boolean(activeSummary?.is_limited_history);

  const inspectFile = (file: File) => {
    setError(null);
    setSuccessMsg(null);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a valid .csv file.');
      return;
    }
    if (file.size === 0) {
      setError('The selected CSV file is empty.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const cleanedText = text.replace(/^\uFEFF/, '');
      const firstLine = cleanedText.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
      const parsedHeaders = parseCsvHeaderLine(firstLine);
      if (parsedHeaders.length === 0) {
        setError('Could not detect any column headers in this CSV file.');
        return;
      }

      const auto = autoMapHeaders(parsedHeaders);
      const exactCanonical = MAPPING_FIELDS.filter((f) => f.required).every((f) =>
        parsedHeaders.includes(f.canonical)
      );

      setSelectedFile(file);
      setHeaders(parsedHeaders);
      setMapping(auto);
      setNeedsManualMap(!exactCanonical);
    };
    reader.onerror = () => {
      setError('Failed to read the selected CSV file in the browser.');
    };
    reader.readAsText(file.slice(0, 65536));
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) inspectFile(file);
  };

  const clearFile = () => {
    setSelectedFile(null);
    setHeaders([]);
    setMapping({});
    setNeedsManualMap(false);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const missingRequired = MAPPING_FIELDS.filter((f) => f.required && !mapping[f.canonical]);
  const selectedSourceValues = Object.values(mapping).filter(Boolean);
  const duplicateSources = selectedSourceValues.filter(
    (val, idx, arr) => arr.indexOf(val) !== idx
  );

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;
    setError(null);
    setSuccessMsg(null);

    if (missingRequired.length > 0) {
      setError(
        `Please map all required field(s): ${missingRequired.map((f) => f.label).join(', ')}.`
      );
      return;
    }
    if (duplicateSources.length > 0) {
      setError(
        `Each CSV column can only be mapped once. Duplicate selection: ${Array.from(
          new Set(duplicateSources)
        ).join(', ')}.`
      );
      return;
    }

    const rateNum = Number(gbpRate);
    if (currency === 'GBP' && (!Number.isFinite(rateNum) || rateNum <= 0)) {
      setError('Please enter a valid positive GBP to INR conversion rate.');
      return;
    }

    const columnMap: Record<string, string> = {};
    for (const [canonical, sourceCol] of Object.entries(mapping)) {
      if (sourceCol && sourceCol !== canonical) {
        columnMap[sourceCol] = canonical;
      }
    }

    setUploading(true);
    try {
      const res = await api.uploadDataset({
        file: selectedFile,
        currency,
        gbpToInr: currency === 'GBP' ? rateNum : 105.0,
        columnMap: Object.keys(columnMap).length > 0 ? columnMap : undefined,
      });
      setLastResult(res);
      notifyDatasetChanged(res);
      setSuccessMsg(
        `Successfully uploaded "${selectedFile.name}". All ShopSense pages are now using this dataset.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleResetDemo = async () => {
    if (resetting) return;
    setError(null);
    setSuccessMsg(null);
    setResetting(true);
    try {
      const res = await api.resetDemo();
      setLastResult(res);
      notifyDatasetChanged(res);
      setConfirmReset(false);
      clearFile();
      setSuccessMsg('Demo dataset regenerated and activated across all pages.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset to demo dataset.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0 text-white">
      {isSimulated && (
        <div className="flex justify-end">
          <SimulatedStockBadge />
        </div>
      )}

      {error && <ErrorBanner message={error} />}
      {isLimited && <LimitedHistoryBanner />}

      {successMsg && (
        <div
          className="flex items-start gap-2.5 rounded-2xl border border-teal-400/35 bg-teal-500/15 px-4 py-3 text-sm text-teal-100"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Upload + Mapping + Currency */}
        <div className="space-y-4 xl:col-span-7 min-w-0">
          <div className="axon-card p-5">
            <h3 className="text-base font-medium text-white mb-3">1. CSV Upload</h3>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition ${
                dragActive
                  ? 'border-teal-300 bg-teal-500/10'
                  : 'border-white/20 bg-white/[0.03] hover:border-teal-300/50 hover:bg-white/[0.06]'
              }`}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              aria-label="Upload CSV file"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) inspectFile(file);
                }}
              />
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-teal-300">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-medium text-white">
                Drag &amp; drop your billing CSV here, or click to browse
              </p>
              <p className="mt-1 text-xs text-white/55">
                Supports standard or custom column names. Headers preview instantly before upload.
              </p>
            </div>

            {selectedFile && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="h-5 w-5 shrink-0 text-teal-300" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-white/55">
                      {(selectedFile.size / 1024).toFixed(1)} KB · {headers.length} column(s) detected
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearFile();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            )}

            {headers.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-teal-200 mb-1.5">
                  Detected CSV Headers:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {headers.map((h) => (
                    <span
                      key={h}
                      className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-xs text-white/85"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Column Mapping */}
          {headers.length > 0 && (
            <div className="axon-card p-5">
              <div className="mb-3">
                <h3 className="text-base font-medium text-white">2. Column Mapping</h3>
                <p className="text-xs text-white/55">
                  {needsManualMap
                    ? 'Some headers differ from the default schema. Please confirm each mapping.'
                    : 'Default ShopSense columns matched automatically. You can still adjust if needed.'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {MAPPING_FIELDS.map((field) => (
                  <label key={field.canonical} className="block space-y-1">
                    <span className="text-xs font-medium text-white/75">
                      {field.label}
                      {field.required && <span className="text-rose-400 ml-0.5">*</span>}
                    </span>
                    <select
                      value={mapping[field.canonical] || ''}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.canonical]: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0E1B] px-3 text-sm text-white focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
                    >
                      <option value="">
                        {field.required ? '— Select column —' : '— Not included —'}
                      </option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Currency Selector & Submit */}
          <div className="axon-card p-5 space-y-4">
            <h3 className="text-base font-medium text-white">
              {headers.length > 0 ? '3. Currency Configuration' : '2. Currency Configuration'}
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-white/75">Input File Currency</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'INR' | 'GBP')}
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0E1B] px-3 text-sm font-medium text-white focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
                >
                  <option value="INR">INR ₹</option>
                  <option value="GBP">GBP £ -&gt; INR ₹</option>
                </select>
              </label>

              {currency === 'GBP' && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-white/75">
                    GBP to INR Conversion Rate
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.1"
                    value={gbpRate}
                    onChange={(e) => setGbpRate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0E1B] px-3 text-sm text-white tabular-nums focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
                  />
                  <span className="block text-[11px] text-white/55">
                    Prices will be multiplied by {gbpRate || '105.0'} (1 GBP = ₹{gbpRate || '105.0'}).
                  </span>
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={handleUpload}
              disabled={!selectedFile || uploading || missingRequired.length > 0 || duplicateSources.length > 0}
              className="axon-chip axon-chip-active inline-flex w-full sm:w-auto items-center justify-center gap-2 px-6 py-2.5 disabled:opacity-45"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              <span>{uploading ? 'Uploading & Cleaning…' : 'Upload & Analyze CSV'}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Data Cleaning Summary + Reset to Demo Data */}
        <div className="space-y-4 xl:col-span-5 min-w-0">
          <div className="axon-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-medium text-white">Data Cleaning Summary</h3>
              <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] text-teal-200">
                {(lastResult ?? status)?.is_demo ? 'Demo Dataset' : 'Uploaded CSV'}
              </span>
            </div>

            <p className="text-xs text-white/60 break-all">
              Active file: <strong className="text-white">{(lastResult ?? status)?.filename || '—'}</strong>
            </p>

            {activeSummary ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">Rows loaded</p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {formatNumber(activeSummary.rows_received)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-teal-400/25 bg-teal-500/12 p-3">
                    <p className="text-[11px] text-teal-200">Valid rows active</p>
                    <p className="mt-1 text-xl font-semibold text-teal-300 tabular-nums">
                      {formatNumber(activeSummary.rows_remaining)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">Duplicates removed</p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {formatNumber(activeSummary.duplicates_removed)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">Returns filtered</p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {formatNumber(activeSummary.returns_filtered)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 col-span-2">
                    <p className="text-[11px] text-white/55">Missing CustomerIDs (retained for sales, excluded from RFM)</p>
                    <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                      {formatNumber(activeSummary.missing_customer_ids_retained)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3 text-xs text-white/70">
                  <div className="flex items-center justify-between gap-2">
                    <span>Stock simulation status</span>
                    {isSimulated ? (
                      <SimulatedStockBadge compact />
                    ) : (
                      <span className="rounded-full border border-teal-400/30 bg-teal-500/15 px-2.5 py-0.5 text-[11px] text-teal-200">
                        Actual stock supplied
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Zero / invalid prices removed</span>
                    <span className="font-medium text-white tabular-nums">
                      {formatNumber(
                        (activeSummary.zero_price_removed ?? 0) +
                          (activeSummary.invalid_price_removed ?? 0)
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Currency handling</span>
                    <span className="font-medium text-white">
                      {activeSummary.currency_converted
                        ? `Converted GBP → INR (×${activeSummary.gbp_to_inr ?? 105})`
                        : 'INR preserved'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-white/55">No dataset metadata loaded yet.</p>
            )}
          </div>

          {/* Reset to Demo Data */}
          <div className="axon-card p-5 space-y-3">
            <h3 className="text-base font-medium text-white">Reset Dataset</h3>
            <p className="text-xs text-white/60 leading-relaxed">
              Restore the built-in ~5,000-row Indian retail demo dataset inside your isolated workspace.
            </p>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="axon-chip inline-flex items-center gap-2 px-4 py-2"
              >
                <RotateCcw className="h-4 w-4 text-teal-300" />
                <span>Reset to Demo Data</span>
              </button>
            ) : (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/12 p-3.5 space-y-2.5">
                <p className="text-xs font-medium text-amber-100">
                  Replace your currently active dataset with a freshly generated demo dataset?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    disabled={resetting}
                    className="axon-chip axon-chip-active inline-flex items-center gap-1.5 px-4 py-1.5 disabled:opacity-60"
                  >
                    {resetting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{resetting ? 'Resetting…' : 'Confirm Reset'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    disabled={resetting}
                    className="axon-chip px-4 py-1.5"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
