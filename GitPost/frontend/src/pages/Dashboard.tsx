import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Download,
  Gift,
  IndianRupee,
  Loader2,
  Mail,
  Package,
  ShoppingCart,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  api,
  type ActionCategory,
  type DashboardResponse,
  type GranularityKey,
} from '../lib/api';
import {
  formatCompactINR,
  formatDeltaPct,
  formatINR,
  formatNumber,
  formatShortLabel,
} from '../lib/format';
import { useDataset } from '../context/DatasetContext';
import { ErrorBanner, LimitedHistoryBanner, SimulatedStockBadge } from '../components/StatusBadge';

const SEGMENT_COLORS: Record<string, string> = {
  'VIP Customers': '#A78BFA',
  'Regular Customers': '#2DD4BF',
  'At-Risk Customers': '#FB7185',
};

const ACTION_ICON: Record<ActionCategory, typeof ShoppingCart> = {
  Reorder: ShoppingCart,
  'Win-Back': Mail,
  'Slow-Moving Offer': Gift,
};

function DeltaChip({ delta }: { delta: number | null | undefined }) {
  if (typeof delta !== 'number' || !Number.isFinite(delta)) {
    return (
      <span className="inline-flex items-center rounded-full border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[10px] text-white/55">
        N/A
      </span>
    );
  }
  const positive = delta >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
        positive
          ? 'border-teal-400/35 bg-teal-500/15 text-teal-200'
          : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      {formatDeltaPct(delta)}
    </span>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { range, datasetVersion, setAlertCount } = useDataset();
  const [granularity, setGranularity] = useState<GranularityKey>('monthly');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboard(range, granularity);
      setData(res);
      setAlertCount(
        (res.recommended_actions?.length ?? 0) + (res.stockout_warning ? 1 : 0)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, [range, granularity, setAlertCount]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getDashboard(range, granularity)
      .then((res) => {
        if (active) {
          setData(res);
          setAlertCount(
            (res.recommended_actions?.length ?? 0) + (res.stockout_warning ? 1 : 0)
          );
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load dashboard analytics.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, granularity, datasetVersion, setAlertCount]);

  const handleDownloadReport = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await api.downloadReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download report.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="axon-card h-[380px] animate-pulse md:col-span-7" />
        <div className="axon-card h-[380px] animate-pulse md:col-span-5" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="axon-card h-36 animate-pulse md:col-span-2" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4 min-w-0 text-white">
      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}
      {data?.is_limited_history && <LimitedHistoryBanner />}

      {data && (
        <>
          {/* FIBONACCI GRID — 5 (Anchor) : 3 (Secondary) : 2 (Actions) */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* 5-UNIT ANCHOR CARD — SALES PERFORMANCE */}
            <article className="axon-card p-5 sm:p-6 flex flex-col xl:col-span-7 xl:row-span-2 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-0.5 text-[11px] font-medium text-teal-200">
                    Sales Performance
                  </span>
                  <h2 className="mt-2 text-xl sm:text-2xl font-bold tracking-[0.01em] text-[#f5f3ff]">
                    Revenue Trend Across Selected Period
                  </h2>
                </div>

                {/* Granularity Pills */}
                <div
                  className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] p-0.5"
                  role="tablist"
                  aria-label="Sales chart granularity"
                >
                  {(['monthly', 'weekly', 'daily'] as GranularityKey[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      role="tab"
                      aria-selected={granularity === g}
                      onClick={() => setGranularity(g)}
                      className={`axon-chip px-3 py-1 capitalize ${
                        granularity === g ? 'axon-chip-active' : ''
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-[260px] w-full min-w-0">
                {data.sales_trend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.sales_trend}
                      margin={{ top: 10, right: 20, left: 0, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="dashTealVioletFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.45} />
                          <stop offset="55%" stopColor="#8B5CF6" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={18}
                        padding={{ left: 6, right: 14 }}
                      />
                      <YAxis
                        tickFormatter={(v) => formatCompactINR(Number(v))}
                        tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={58}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload as DashboardResponse['sales_trend'][number];
                          return (
                            <div className="rounded-xl border border-white/15 bg-[#0F0E1B]/95 px-3.5 py-2.5 text-xs shadow-2xl">
                              <p className="font-medium text-white/75">{pt.label}</p>
                              <p className="mt-1 font-semibold text-teal-300 tabular-nums">
                                {formatINR(pt.revenue_inr)}
                              </p>
                              <p className="text-white/65 tabular-nums">
                                {formatNumber(pt.orders)} orders · {formatNumber(pt.units)} units
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue_inr"
                        stroke="#2DD4BF"
                        strokeWidth={2.5}
                        fill="url(#dashTealVioletFill)"
                        isAnimationActive={false}
                        activeDot={{ r: 5, fill: '#2DD4BF', stroke: '#050508', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-white/10 text-sm text-white/55">
                    No sales records in this timeframe.
                  </div>
                )}
              </div>

              {/* Key Insights strip */}
              <div className="mt-4 border-t border-white/10 pt-3.5">
                <p className="text-xs font-medium text-white/60 mb-2">Key Insights</p>
                <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {data.key_insights.map((insight, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-white/85"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-300" />
                      <span className="break-words">{insight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>

            {/* 3-UNIT SECONDARY CARD — DEMAND FORECASTING */}
            <article className="axon-card p-5 flex flex-col xl:col-span-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-0.5 text-[11px] font-medium text-sky-200">
                    Demand Forecasting
                  </span>
                  <p className="mt-1.5 text-xs text-white/60">
                    Next 30-day predicted demand vs current stock (units)
                  </p>
                </div>
                {data.is_stock_simulated && <SimulatedStockBadge compact />}
              </div>

              <div className="h-[190px] w-full min-w-0">
                {data.forecast_bars.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.forecast_bars.map((item) => ({
                        ...item,
                        shortName: formatShortLabel(item.product_name.split(' ')[0], 8),
                      }))}
                      margin={{ top: 6, right: 6, left: -16, bottom: 2 }}
                      barGap={3}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                      <XAxis
                        dataKey="shortName"
                        tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const item = payload[0].payload as DashboardResponse['forecast_bars'][number];
                          return (
                            <div className="rounded-xl border border-white/15 bg-[#0F0E1B]/95 px-3 py-2 text-xs shadow-2xl">
                              <p className="font-medium text-white">{item.product_name}</p>
                              <p className="mt-1 text-violet-300 tabular-nums">
                                Demand: {formatNumber(item.predicted_demand)} units
                              </p>
                              <p className="text-teal-300 tabular-nums">
                                Stock: {formatNumber(item.current_stock)} units
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', color: 'rgba(255,255,255,0.7)' }} />
                      <Bar
                        dataKey="predicted_demand"
                        name="Predicted Demand"
                        fill="#A78BFA"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={18}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="current_stock"
                        name="Current Stock"
                        fill="#2DD4BF"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={18}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-white/10 text-xs text-white/55">
                    No products available.
                  </div>
                )}
              </div>

              {data.stockout_warning ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2 text-xs text-amber-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span className="break-words">{data.stockout_warning.message}</span>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-teal-400/30 bg-teal-500/10 px-3 py-2 text-xs text-teal-100">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                  <span>Stock covers predicted 30-day demand.</span>
                </div>
              )}
            </article>

            {/* 2-UNIT CARD — RECOMMENDED ACTIONS */}
            <article className="axon-card p-5 flex flex-col xl:col-span-5 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-0.5 text-[11px] font-medium text-violet-200">
                  Recommended Actions
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/actions')}
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-teal-300 hover:text-teal-200"
                >
                  <span>View All</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {data.recommended_actions.length > 0 ? (
                <div className="space-y-2.5">
                  {data.recommended_actions.map((act) => {
                    const Icon = ACTION_ICON[act.category] || Sparkles;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => navigate('/actions')}
                        className="w-full rounded-xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:border-teal-300/45 hover:bg-white/[0.08]"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-300">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-white truncate">
                                #{act.rank} {act.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-white/60 line-clamp-1">
                                {act.reason}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 tabular-nums">
                            {formatINR(act.estimated_value_inr)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-white/55">No urgent actions triggered.</p>
              )}
            </article>
          </section>

          {/* FIBONACCI BOTTOM ROW — 1 : 1 : 1 : 1 : 1 */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* Total Revenue */}
            <article className="axon-card p-4 flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-white/60">Total Revenue</span>
                <IndianRupee className="h-4 w-4 text-teal-300" />
              </div>
              <p className="mt-2.5 text-xl font-semibold text-white tabular-nums truncate">
                {formatINR(data.kpis.total_revenue_inr.value)}
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <DeltaChip delta={data.kpis.total_revenue_inr.delta_pct} />
                {data.kpis.revenue_sparkline.length >= 2 && (
                  <div className="h-7 w-16 shrink-0" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.kpis.revenue_sparkline}>
                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke="#2DD4BF"
                          strokeWidth={1.7}
                          fill="#2DD4BF"
                          fillOpacity={0.2}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </article>

            {/* Total Orders */}
            <article className="axon-card p-4 flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-white/60">Total Orders</span>
                <ShoppingCart className="h-4 w-4 text-violet-300" />
              </div>
              <p className="mt-2.5 text-2xl font-semibold text-white tabular-nums">
                {formatNumber(data.kpis.total_orders.value)}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <DeltaChip delta={data.kpis.total_orders.delta_pct} />
                <span className="text-[11px] text-white/50">vs prior</span>
              </div>
            </article>

            {/* Top Product */}
            <article className="axon-card p-4 flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-white/60">Top Product</span>
                <Package className="h-4 w-4 text-pink-300" />
              </div>
              <p
                className="mt-2.5 text-sm font-medium text-white leading-snug line-clamp-2"
                title={data.kpis.top_product.product_name}
              >
                {data.kpis.top_product.product_name}
              </p>
              <div className="mt-2 flex items-center justify-between gap-1 text-xs tabular-nums">
                <span className="font-semibold text-teal-300">
                  {formatINR(data.kpis.top_product.revenue_inr)}
                </span>
                <span className="text-white/55">
                  {formatNumber(data.kpis.top_product.units_sold)} units
                </span>
              </div>
            </article>

            {/* RFM Split */}
            <article className="axon-card p-4 flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-white/60">Active Customers</span>
                <Users className="h-4 w-4 text-pink-300" />
              </div>
              {data.rfm_available ? (
                <div className="mt-2 flex items-center gap-2.5 min-w-0">
                  <div className="relative h-14 w-14 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.rfm_summary}
                          dataKey="count"
                          nameKey="segment"
                          cx="50%"
                          cy="50%"
                          innerRadius={17}
                          outerRadius={25}
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {data.rfm_summary.map((entry) => (
                            <Cell
                              key={entry.segment}
                              fill={SEGMENT_COLORS[entry.segment] || '#94A3B8'}
                            />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-white tabular-nums">
                      {formatNumber(data.rfm_total_customers)}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5 text-[11px] tabular-nums">
                    {data.rfm_summary.map((seg) => (
                      <div key={seg.segment} className="flex items-center gap-1.5 truncate">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: SEGMENT_COLORS[seg.segment] || '#94A3B8' }}
                        />
                        <span className="text-white/60 truncate">
                          {seg.segment.replace(' Customers', '')}:
                        </span>
                        <span className="text-white font-medium">{seg.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-white/55">
                  RFM unavailable (no CustomerID).
                </p>
              )}
              <button
                type="button"
                onClick={() => navigate('/segmentation')}
                className="mt-2 text-left text-[11px] font-medium text-teal-300 hover:underline"
              >
                Inspect Segments →
              </button>
            </article>

            {/* Quick Summary + Download Report */}
            <article className="axon-card p-4 flex flex-col justify-between min-w-0">
              <div>
                <span className="text-xs text-white/60">Quick Summary</span>
                <p className="mt-2 text-xs leading-relaxed text-white/80 line-clamp-3">
                  {data.quick_summary[0] || 'Summary ready.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadReport}
                disabled={downloading}
                className="axon-chip axon-chip-active mt-3 inline-flex w-full items-center justify-center gap-1.5 py-2 disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{downloading ? 'Exporting…' : 'Download Report'}</span>
              </button>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
