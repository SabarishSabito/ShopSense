import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Download, Info, Search, Users } from 'lucide-react';
import { api, type RfmResponse, type SegmentName } from '../lib/api';
import { formatCompactINR, formatINR, formatNumber } from '../lib/format';
import { useDataset } from '../context/DatasetContext';
import { ErrorBanner, SkeletonCard } from '../components/StatusBadge';

type FilterOption = 'All' | SegmentName;

const FILTER_OPTIONS: FilterOption[] = [
  'All',
  'VIP Customers',
  'Regular Customers',
  'At-Risk Customers',
];

const SEGMENT_COLORS: Record<SegmentName, string> = {
  'VIP Customers': '#A78BFA',
  'Regular Customers': '#2DD4BF',
  'At-Risk Customers': '#FB7185',
};

const SEGMENT_BADGE: Record<SegmentName, string> = {
  'VIP Customers': 'bg-violet-500/20 text-violet-200 border-violet-400/35',
  'Regular Customers': 'bg-teal-500/20 text-teal-200 border-teal-400/35',
  'At-Risk Customers': 'bg-rose-500/20 text-rose-200 border-rose-400/35',
};

export default function Segmentation() {
  const { datasetVersion } = useDataset();
  const [useKmeans, setUseKmeans] = useState(false);
  const [segmentFilter, setSegmentFilter] = useState<FilterOption>('All');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<RfmResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRfm = useCallback(async (kmeans: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRfm(kmeans);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer segmentation.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRfm(useKmeans);
  }, [useKmeans, datasetVersion, loadRfm]);

  const filteredCustomers = useMemo(() => {
    if (!data?.available) return [];
    const q = search.trim().toLowerCase();
    return data.customers.filter((c) => {
      const matchSeg = segmentFilter === 'All' || c.segment === segmentFilter;
      const matchSearch = !q || c.customer_id.toLowerCase().includes(q);
      return matchSeg && matchSearch;
    });
  }, [data, segmentFilter, search]);

  const scatterBySegment = useMemo(() => {
    const groups: Record<SegmentName, RfmResponse['scatter_points']> = {
      'VIP Customers': [],
      'Regular Customers': [],
      'At-Risk Customers': [],
    };
    if (!data?.available) return groups;
    for (const pt of data.scatter_points) {
      if (segmentFilter === 'All' || pt.segment === segmentFilter) {
        groups[pt.segment].push(pt);
      }
    }
    return groups;
  }, [data, segmentFilter]);

  const handleDownloadCsv = () => {
    if (filteredCustomers.length === 0) return;
    const headers = [
      'CustomerID',
      'Recency',
      'Frequency',
      'Monetary',
      'R_Score',
      'F_Score',
      'M_Score',
      'RFM_Score',
      'Segment',
    ];
    const rows = filteredCustomers.map((c) => [
      c.customer_id,
      c.recency,
      c.frequency,
      c.monetary.toFixed(2),
      c.r_score,
      c.f_score,
      c.m_score,
      c.rfm_score,
      `"${c.segment}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const modeSlug = data?.kmeans_applied ? 'kmeans' : 'quantile';
    const segSlug = segmentFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const link = document.createElement('a');
    link.href = url;
    link.download = `shopsense-rfm-${modeSlug}-${segSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 min-w-0 text-white">
      <div className="flex flex-wrap items-center justify-end gap-3">
        {/* Quantile RFM vs K-Means Toggle */}
        <div
          className="inline-flex rounded-full border border-white/15 bg-white/[0.04] p-1 backdrop-blur-md"
          role="group"
          aria-label="Clustering mode"
        >
          <button
            type="button"
            disabled={data !== null && !data.available}
            onClick={() => setUseKmeans(false)}
            className={`axon-chip px-3.5 py-1.5 disabled:opacity-40 ${
              !useKmeans ? 'axon-chip-active' : 'border-transparent bg-transparent'
            }`}
          >
            Quantile RFM
          </button>
          <button
            type="button"
            disabled={data !== null && !data.available}
            onClick={() => setUseKmeans(true)}
            className={`axon-chip px-3.5 py-1.5 disabled:opacity-40 ${
              useKmeans ? 'axon-chip-active' : 'border-transparent bg-transparent'
            }`}
          >
            K-Means Clustering
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadRfm(useKmeans)} />}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SkeletonCard className="h-24" />
            <SkeletonCard className="h-24" />
            <SkeletonCard className="h-24" />
          </div>
          <SkeletonCard className="h-[340px]" />
          <SkeletonCard className="h-[280px]" />
        </div>
      ) : data && !data.available ? (
        <div className="axon-card p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-teal-300">
            <Users className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-medium text-white">
            Customer Segmentation Unavailable
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-white/60 leading-relaxed">
            {data.unavailable_reason ||
              'Customer segmentation is unavailable because this dataset does not contain CustomerID information. Sales and product analytics are still available.'}
          </p>
        </div>
      ) : (
        data && (
          <>
            {data.clustering_note && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>{data.clustering_note}</span>
              </div>
            )}

            {/* Segment Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {data.segment_summary.map((seg) => (
                <div
                  key={seg.segment}
                  className="axon-card p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: SEGMENT_COLORS[seg.segment] }}
                      />
                      <span className="text-xs text-white/65">{seg.segment}</span>
                    </div>
                    <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                      {formatNumber(seg.count)}
                    </p>
                  </div>
                  <span className="rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-teal-200 tabular-nums">
                    {seg.percentage.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>

            {/* Filter Pills + Export */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Customer segments">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    role="tab"
                    aria-selected={segmentFilter === opt}
                    onClick={() => setSegmentFilter(opt)}
                    className={`axon-chip px-4 py-1.5 ${
                      segmentFilter === opt ? 'axon-chip-active' : ''
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={filteredCustomers.length === 0}
                className="axon-chip axon-chip-active inline-flex items-center gap-2 px-4 py-2 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>Download Segment CSV</span>
              </button>
            </div>

            {/* Bubble Scatter Plot */}
            <div className="axon-card p-5 min-w-0">
              <div className="mb-3">
                <h3 className="text-base font-medium text-white">
                  Recency vs Monetary (Bubble size = Frequency)
                </h3>
                <p className="text-xs text-white/55">
                  Mode: {data.kmeans_applied ? 'K-Means Clustering' : 'Quantile RFM'}
                  {data.missing_customer_ids_excluded > 0
                    ? ` · ${formatNumber(data.missing_customer_ids_excluded)} anonymous transaction row(s) excluded from RFM`
                    : ''}
                </p>
              </div>
              <div className="h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 12, right: 20, left: 6, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis
                      type="number"
                      dataKey="recency"
                      name="Recency"
                      unit="d"
                      tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }}
                      label={{
                        value: 'Recency (days since last purchase)',
                        position: 'insideBottom',
                        offset: -8,
                        fill: 'rgba(255,255,255,0.55)',
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="monetary"
                      name="Monetary"
                      tickFormatter={(v) => formatCompactINR(Number(v))}
                      tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }}
                      width={60}
                    />
                    <ZAxis type="number" dataKey="frequency" range={[45, 340]} name="Frequency" />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3', stroke: 'rgba(255,255,255,0.25)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload as RfmResponse['scatter_points'][number];
                        return (
                          <div className="rounded-xl border border-white/15 bg-[#0F0E1B]/95 px-3.5 py-2.5 text-xs shadow-2xl">
                            <p className="font-semibold text-white">{pt.customer_id}</p>
                            <p className="text-white/60">{pt.segment}</p>
                            <div className="mt-1.5 space-y-0.5 tabular-nums text-white/85">
                              <p>Recency: <strong>{formatNumber(pt.recency)} days</strong></p>
                              <p>Frequency: <strong>{formatNumber(pt.frequency)} orders</strong></p>
                              <p>Monetary: <strong className="text-teal-300">{formatINR(pt.monetary)}</strong></p>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    {(Object.keys(scatterBySegment) as SegmentName[]).map((seg) =>
                      scatterBySegment[seg].length > 0 ? (
                        <Scatter
                          key={seg}
                          name={seg}
                          data={scatterBySegment[seg]}
                          fill={SEGMENT_COLORS[seg]}
                          fillOpacity={0.82}
                          isAnimationActive={false}
                        />
                      ) : null
                    )}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Customer Table */}
            <div className="axon-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search CustomerID..."
                    className="h-10 w-full rounded-full border border-white/15 bg-white/[0.05] pl-9 pr-4 text-sm text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
                  />
                </div>
                <span className="text-xs text-white/60 tabular-nums">
                  Showing {formatNumber(filteredCustomers.length)} customer(s)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.03] text-xs font-medium text-white/70">
                    <tr>
                      <th className="px-4 py-3">CustomerID</th>
                      <th className="px-4 py-3">Recency</th>
                      <th className="px-4 py-3">Frequency</th>
                      <th className="px-4 py-3">Monetary (₹)</th>
                      <th className="px-4 py-3">RFM Scores</th>
                      <th className="px-4 py-3">Segment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {filteredCustomers.length > 0 ? (
                      filteredCustomers.map((c) => (
                        <tr key={c.customer_id} className="hover:bg-white/[0.05]">
                          <td className="px-4 py-3 font-medium text-white">{c.customer_id}</td>
                          <td className="px-4 py-3 tabular-nums text-white/75">{formatNumber(c.recency)} days</td>
                          <td className="px-4 py-3 tabular-nums text-white/75">{formatNumber(c.frequency)} orders</td>
                          <td className="px-4 py-3 font-medium text-teal-300 tabular-nums">
                            {formatINR(c.monetary)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-violet-200 tabular-nums">
                              {c.rfm_score}
                            </span>
                            <span className="ml-2 text-[11px] text-white/50">
                              R{c.r_score}·F{c.f_score}·M{c.m_score}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
                                SEGMENT_BADGE[c.segment]
                              }`}
                            >
                              {c.segment}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-white/55">
                          No customers match your current filter.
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
    </div>
  );
}
