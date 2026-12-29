import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  Package,
  Search,
  X,
} from 'lucide-react';
import {
  api,
  type ForecastListResponse,
  type ProductForecastDetailResponse,
  type ProductForecastItem,
} from '../lib/api';
import { formatDays, formatINR, formatNumber } from '../lib/format';
import { useDataset } from '../context/DatasetContext';
import {
  ErrorBanner,
  LimitedHistoryBanner,
  ProductStatusPill,
  SimulatedStockBadge,
  SkeletonCard,
} from '../components/StatusBadge';

type SortKey =
  | 'product_name'
  | 'category'
  | 'current_stock'
  | 'predicted_demand'
  | 'days_until_stockout'
  | 'status'
  | 'shortage_units';

const STATUS_RANK: Record<string, number> = {
  Critical: 0,
  Watch: 1,
  Healthy: 2,
  'Slow-Moving': 3,
};

const MODEL_LABELS: Record<string, string> = {
  ridge_regression: 'Ridge Regression (ML)',
  weighted_moving_average: 'Weighted Moving Average',
  simple_average: 'Simple Average (Limited History)',
};

export default function Forecasting() {
  const { datasetVersion } = useDataset();
  const [data, setData] = useState<ForecastListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('status');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductForecastDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadForecasts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getForecasts();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load product forecasts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSelectedCode(null);
    setDetail(null);
    void loadForecasts();
  }, [datasetVersion, loadForecasts]);

  useEffect(() => {
    if (!selectedCode) return;
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    api
      .getProductForecast(selectedCode)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) {
          setDetailError(
            err instanceof Error ? err.message : 'Unable to load product forecast details.'
          );
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCode]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'product_name' || key === 'category' || key === 'status' ? 'asc' : 'desc');
    }
  };

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const list = q
      ? data.products.filter(
          (p) =>
            p.product_name.toLowerCase().includes(q) ||
            p.stock_code.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
        )
      : data.products;

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'product_name' || sortKey === 'category') {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      } else if (sortKey === 'status') {
        cmp = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
      } else if (sortKey === 'days_until_stockout') {
        const av = a.days_until_stockout ?? Number.POSITIVE_INFINITY;
        const bv = b.days_until_stockout ?? Number.POSITIVE_INFINITY;
        cmp = av - bv;
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [data, search, sortKey, sortDir]);

  const chartData = useMemo(() => {
    if (!detail) return [];
    const hist = detail.historical_series.map((pt) => ({
      label: pt.label,
      historical: pt.quantity,
      forecast: null as number | null,
    }));
    const fc = detail.forecast_series.map((pt) => ({
      label: pt.label,
      historical: null as number | null,
      forecast: pt.quantity,
    }));
    return [...hist, ...fc];
  }, [detail]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3.5 w-3.5 text-white/35" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-teal-300" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-teal-300" />
    );
  };

  return (
    <div className="space-y-4 min-w-0 text-white">
      {data?.is_stock_simulated && (
        <div className="flex justify-end">
          <SimulatedStockBadge />
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={loadForecasts} />}
      {data?.is_limited_history && <LimitedHistoryBanner />}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonCard key={i} className="h-24" />
            ))}
          </div>
          <SkeletonCard className="h-[420px]" />
        </div>
      ) : (
        data && (
          <>
            {/* Summary Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="axon-card p-4">
                <p className="text-xs text-white/60">Total Products</p>
                <p className="mt-1 text-2xl font-semibold text-white tabular-nums">
                  {formatNumber(data.total_products)}
                </p>
              </div>
              <div className="axon-card p-4 border-rose-400/30">
                <p className="text-xs text-rose-200">Critical</p>
                <p className="mt-1 text-2xl font-semibold text-rose-300 tabular-nums">
                  {formatNumber(data.critical_count)}
                </p>
              </div>
              <div className="axon-card p-4 border-amber-400/30">
                <p className="text-xs text-amber-200">Watch</p>
                <p className="mt-1 text-2xl font-semibold text-amber-300 tabular-nums">
                  {formatNumber(data.watch_count)}
                </p>
              </div>
              <div className="axon-card p-4 border-teal-400/30">
                <p className="text-xs text-teal-200">Healthy</p>
                <p className="mt-1 text-2xl font-semibold text-teal-300 tabular-nums">
                  {formatNumber(data.healthy_count)}
                </p>
              </div>
              <div className="axon-card p-4 border-violet-400/30 col-span-2 sm:col-span-1">
                <p className="text-xs text-violet-200">Slow-Moving</p>
                <p className="mt-1 text-2xl font-semibold text-violet-300 tabular-nums">
                  {formatNumber(data.slow_moving_count)}
                </p>
              </div>
            </div>

            {/* Table Card */}
            <div className="axon-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search product, SKU, or category..."
                    className="h-10 w-full rounded-full border border-white/15 bg-white/[0.05] pl-9 pr-4 text-sm text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
                  />
                </div>
                <p className="text-xs text-white/55">
                  Click any product row to view historical sales &amp; 30-day forecast chart.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.03] text-xs font-medium text-white/70">
                    <tr>
                      {(
                        [
                          ['product_name', 'Product'],
                          ['category', 'Category'],
                          ['current_stock', 'Current Stock'],
                          ['predicted_demand', 'Predicted 30-Day Demand'],
                          ['days_until_stockout', 'Days Until Stockout'],
                          ['status', 'Status'],
                          ['shortage_units', 'Suggested Reorder Qty'],
                        ] as [SortKey, string][]
                      ).map(([key, label]) => (
                        <th key={key} className="px-4 py-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort(key)}
                            className="inline-flex items-center gap-1.5 hover:text-white"
                          >
                            <span>{label}</span>
                            {renderSortIcon(key)}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {filteredProducts.length > 0 ? (
                      filteredProducts.map((p: ProductForecastItem) => (
                        <tr
                          key={p.stock_code}
                          onClick={() => setSelectedCode(p.stock_code)}
                          className="cursor-pointer transition hover:bg-white/[0.06]"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-white">{p.product_name}</div>
                            <div className="text-[11px] text-white/50">{p.stock_code}</div>
                          </td>
                          <td className="px-4 py-3 text-white/70">{p.category}</td>
                          <td className="px-4 py-3 tabular-nums text-teal-200">
                            {formatNumber(p.current_stock)} units
                          </td>
                          <td className="px-4 py-3 font-medium text-violet-300 tabular-nums">
                            {formatNumber(p.predicted_demand)} units
                          </td>
                          <td className="px-4 py-3 tabular-nums text-white/80">
                            {formatDays(p.days_until_stockout)}
                          </td>
                          <td className="px-4 py-3">
                            <ProductStatusPill status={p.status} />
                          </td>
                          <td className="px-4 py-3 tabular-nums font-medium">
                            {p.shortage_units > 0 ? (
                              <span className="text-rose-300">
                                {formatNumber(p.shortage_units)} units
                              </span>
                            ) : (
                              <span className="text-teal-300">0 (Sufficient)</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-white/55">
                          No products match your search query.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}

      {/* Product Detail Modal */}
      {selectedCode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Product forecast details"
          onClick={() => setSelectedCode(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-[#0A0A12]/90 p-6 shadow-2xl backdrop-blur-xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-teal-300">
                  <Package className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-medium text-white truncate">
                    {detail?.product.product_name || selectedCode}
                  </h3>
                  <p className="text-xs text-white/55">
                    SKU: {selectedCode}
                    {detail ? ` · ${detail.product.category}` : ''}
                    {detail ? ` · Model: ${MODEL_LABELS[detail.product.model_used] || detail.product.model_used}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCode(null)}
                className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                aria-label="Close product forecast detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading && (
              <div className="flex h-64 items-center justify-center gap-2 text-sm text-white/65">
                <Loader2 className="h-5 w-5 animate-spin text-teal-300" />
                <span>Loading forecast history…</span>
              </div>
            )}

            {detailError && (
              <div className="mt-4">
                <ErrorBanner message={detailError} />
              </div>
            )}

            {detail && !detailLoading && (
              <div className="mt-5 space-y-5">
                {detail.is_stock_simulated && <SimulatedStockBadge />}
                {detail.is_limited_history && <LimitedHistoryBanner />}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">Current Stock</p>
                    <p className="mt-1 text-lg font-semibold text-teal-200 tabular-nums">
                      {formatNumber(detail.product.current_stock)} units
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">30-Day Forecast</p>
                    <p className="mt-1 text-lg font-semibold text-violet-300 tabular-nums">
                      {formatNumber(detail.product.predicted_demand)} units
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">Shortage Units</p>
                    <p className="mt-1 text-lg font-semibold text-rose-300 tabular-nums">
                      {formatNumber(detail.product.shortage_units)} units
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-[11px] text-white/55">Est. Stockout Loss</p>
                    <p className="mt-1 text-lg font-semibold text-amber-200 tabular-nums">
                      {formatINR(detail.product.estimated_stockout_loss_inr)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-white/65">
                  <ProductStatusPill status={detail.product.status} />
                  <span>Days until stockout: <strong className="text-white">{formatDays(detail.product.days_until_stockout)}</strong></span>
                  <span>Avg unit price: <strong className="text-white">{formatINR(detail.product.unit_price_inr, 2)}</strong></span>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <h4 className="mb-3 text-sm font-medium text-white">
                    Historical Sales &amp; Next 30-Day Forecast ({detail.granularity})
                  </h4>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={chartData} margin={{ top: 10, right: 18, left: 0, bottom: 5 }}>
                        <defs>
                          <linearGradient id="fcHistFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={14} />
                        <YAxis tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 11 }} axisLine={false} tickLine={false} width={42} />
                        <Tooltip
                          contentStyle={{
                            background: '#0F0E1B',
                            border: '1px solid rgba(255,255,255,0.16)',
                            borderRadius: '12px',
                            fontSize: '12px',
                            color: '#fff',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Area
                          type="monotone"
                          dataKey="historical"
                          name="Historical Sales"
                          stroke="#2DD4BF"
                          strokeWidth={2.5}
                          fill="url(#fcHistFill)"
                          isAnimationActive={false}
                          dot={{ r: 3, fill: '#2DD4BF' }}
                        />
                        <Line
                          type="monotone"
                          dataKey="forecast"
                          name="30-Day Forecast"
                          stroke="#A78BFA"
                          strokeWidth={2.5}
                          strokeDasharray="6 4"
                          isAnimationActive={false}
                          dot={{ r: 5, fill: '#A78BFA', stroke: '#050508', strokeWidth: 2 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
