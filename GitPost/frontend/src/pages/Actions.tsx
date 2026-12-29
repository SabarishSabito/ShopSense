import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Gift,
  Mail,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { api, type ActionCategory, type ActionsResponse } from '../lib/api';
import { formatINR, formatNumber } from '../lib/format';
import { useDataset } from '../context/DatasetContext';
import { ErrorBanner, SimulatedStockBadge, SkeletonCard } from '../components/StatusBadge';

type TabOption = 'all' | ActionCategory;

const TABS: { value: TabOption; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'Reorder', label: 'Reorder' },
  { value: 'Win-Back', label: 'Win-Back' },
  { value: 'Slow-Moving Offer', label: 'Slow-Moving Offer' },
];

const ACTION_ICONS: Record<ActionCategory, typeof ShoppingCart> = {
  Reorder: ShoppingCart,
  'Win-Back': Mail,
  'Slow-Moving Offer': Gift,
};

const CATEGORY_STYLES: Record<ActionCategory, string> = {
  Reorder: 'bg-rose-500/20 text-rose-200 border-rose-400/35',
  'Win-Back': 'bg-teal-500/20 text-teal-200 border-teal-400/35',
  'Slow-Moving Offer': 'bg-violet-500/20 text-violet-200 border-violet-400/35',
};

export default function Actions() {
  const { datasetVersion } = useDataset();
  const [activeTab, setActiveTab] = useState<TabOption>('all');
  const [data, setData] = useState<ActionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const loadActions = useCallback(async (tab: TabOption) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getActions(tab);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load action recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActions(activeTab);
  }, [activeTab, datasetVersion, loadActions]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4 min-w-0 text-white">
      {data?.is_stock_simulated && (
        <div className="flex justify-end">
          <SimulatedStockBadge />
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void loadActions(activeTab)} />}

      {/* Total Estimated Opportunity Banner */}
      <div className="axon-card border-teal-400/25 bg-gradient-to-r from-teal-500/15 via-violet-500/12 to-fuchsia-500/12 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
            <TrendingUp className="h-6 w-6 text-teal-300" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-200">
              Total Estimated Opportunity (₹)
            </p>
            <p className="mt-0.5 text-3xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums">
              {data ? formatINR(data.total_opportunity_inr) : '—'}
            </p>
            <p className="mt-1 text-xs text-white/65">
              Estimated combined value across all {data ? formatNumber(data.total_actions) : 0} ranked actions (not guaranteed revenue).
            </p>
          </div>
        </div>

        {data && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-medium tabular-nums">
              Reorder: {data.counts_by_category?.Reorder ?? 0}
            </span>
            <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-medium tabular-nums">
              Win-Back: {data.counts_by_category?.['Win-Back'] ?? 0}
            </span>
            <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-medium tabular-nums">
              Slow-Moving: {data.counts_by_category?.['Slow-Moving Offer'] ?? 0}
            </span>
          </div>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Action categories">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.value}
            onClick={() => setActiveTab(tab.value)}
            className={`axon-chip px-4 py-2 ${
              activeTab === tab.value ? 'axon-chip-active' : ''
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Action Cards */}
      {loading && !data ? (
        <div className="space-y-3">
          <SkeletonCard className="h-24" />
          <SkeletonCard className="h-24" />
          <SkeletonCard className="h-24" />
        </div>
      ) : data && data.actions.length > 0 ? (
        <div className="space-y-3">
          {data.actions.map((act) => {
            const Icon = ACTION_ICONS[act.category] || Sparkles;
            const expanded = Boolean(expandedIds[act.id]);
            const formula = typeof act.details.formula === 'string' ? act.details.formula : null;
            const targetProducts = Array.isArray(act.details.target_products)
              ? (act.details.target_products as string[])
              : [];
            const targetCustomers = Array.isArray(act.details.target_customers)
              ? (act.details.target_customers as string[])
              : [];

            return (
              <div
                key={act.id}
                className="axon-card overflow-hidden transition hover:border-teal-300/35"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(act.id)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-4 p-4 sm:p-5 text-left"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-teal-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-white/80 tabular-nums">
                          #{act.rank}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            CATEGORY_STYLES[act.category]
                          }`}
                        >
                          {act.category}
                        </span>
                        <h3 className="text-sm sm:text-base font-medium text-white">
                          {act.title}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-white/65 leading-relaxed">
                        {act.reason}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs sm:text-sm font-semibold text-emerald-200 tabular-nums">
                      {formatINR(act.estimated_value_inr)}
                    </span>
                    {expanded ? (
                      <ChevronUp className="h-5 w-5 text-white/60" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-white/60" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-white/10 bg-white/[0.02] px-5 py-4 space-y-3 text-xs sm:text-sm">
                    {formula && (
                      <div className="rounded-xl border border-teal-400/25 bg-white/[0.04] px-4 py-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-teal-200">
                          Exact Calculation
                        </p>
                        <p className="mt-1 font-medium text-white tabular-nums break-words">
                          {formula}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {typeof act.details.predicted_demand === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Predicted 30d Demand</span>
                          <p className="font-semibold text-white tabular-nums">{formatNumber(act.details.predicted_demand)} units</p>
                        </div>
                      )}
                      {typeof act.details.current_stock === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Current Stock</span>
                          <p className="font-semibold text-teal-200 tabular-nums">{formatNumber(act.details.current_stock)} units</p>
                        </div>
                      )}
                      {typeof act.details.shortage_units === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Shortage Units</span>
                          <p className="font-semibold text-rose-300 tabular-nums">{formatNumber(act.details.shortage_units)} units</p>
                        </div>
                      )}
                      {typeof act.details.unit_price_inr === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Unit Price</span>
                          <p className="font-semibold text-white tabular-nums">{formatINR(act.details.unit_price_inr, 2)}</p>
                        </div>
                      )}
                      {typeof act.details.recency_days === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Inactive Days</span>
                          <p className="font-semibold text-white tabular-nums">{formatNumber(act.details.recency_days)} days</p>
                        </div>
                      )}
                      {typeof act.details.frequency === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Past Orders</span>
                          <p className="font-semibold text-white tabular-nums">{formatNumber(act.details.frequency)} orders</p>
                        </div>
                      )}
                      {typeof act.details.avg_order_value_inr === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Avg Order Value</span>
                          <p className="font-semibold text-teal-300 tabular-nums">{formatINR(act.details.avg_order_value_inr, 2)}</p>
                        </div>
                      )}
                      {typeof act.details.historical_monetary_inr === 'number' && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                          <span className="text-[11px] text-white/55">Historical Spend</span>
                          <p className="font-semibold text-white tabular-nums">{formatINR(act.details.historical_monetary_inr)}</p>
                        </div>
                      )}
                    </div>

                    {(targetProducts.length > 0 || targetCustomers.length > 0) && (
                      <div className="flex flex-wrap gap-4 pt-1">
                        {targetProducts.length > 0 && (
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-white/55 mb-1">
                              Target Product ID(s)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {targetProducts.map((pid) => (
                                <span
                                  key={pid}
                                  className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-200"
                                >
                                  {pid}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {targetCustomers.length > 0 && (
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-white/55 mb-1">
                              Matched Customer ID(s)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {targetCustomers.map((cid) => (
                                <span
                                  key={cid}
                                  className="rounded-full border border-teal-400/30 bg-teal-500/15 px-2.5 py-0.5 text-[11px] font-medium text-teal-200"
                                >
                                  {cid}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="axon-card p-10 text-center">
          <p className="text-sm font-medium text-white">
            No recommendations in this category right now.
          </p>
          <p className="mt-1 text-xs text-white/55">
            {activeTab === 'Win-Back' && data && !data.rfm_available
              ? 'Customer segmentation is unavailable because this dataset does not contain CustomerID information.'
              : 'Try switching to All or uploading a CSV with richer sales history.'}
          </p>
        </div>
      )}
    </div>
  );
}
