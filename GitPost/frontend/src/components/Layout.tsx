import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Upload } from 'lucide-react';
import Sidebar from './Sidebar';
import ParticleBackground from './ParticleBackground';
import { useDataset } from '../context/DatasetContext';
import type { DateRangeKey } from '../lib/api';

const RANGE_OPTIONS: { value: DateRangeKey; label: string }[] = [
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '12m', label: '12M' },
  { value: 'all', label: 'All' },
];

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': {
    title: 'Welcome back, Shop Owner!',
    subtitle: 'Sales, demand forecasts, RFM segments, and ranked ₹ actions.',
  },
  '/forecasting': {
    title: 'Demand Forecasting',
    subtitle: 'Predicted 30-day unit demand, stock coverage, and reorder quantities.',
  },
  '/segmentation': {
    title: 'Customer Segmentation',
    subtitle: 'VIP, Regular, and At-Risk buyers scored via RFM or K-Means clustering.',
  },
  '/actions': {
    title: 'Action Recommendations',
    subtitle: 'Unified opportunities ranked descending by estimated ₹ value.',
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Upload billing CSVs, map columns, set currency conversion, or reset demo data.',
  },
};

export default function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { range, setRange, status, sidebarOpen, setSidebarOpen, alertCount } = useDataset();
  const meta = PAGE_TITLES[location.pathname] ?? PAGE_TITLES['/dashboard'];

  return (
    <div className="axon-shell relative min-h-screen text-white">
      {/* Shared GPU particle cloud across ALL 5 authenticated workspace pages */}
      <ParticleBackground />

      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="relative z-10 lg:pl-64 flex min-h-screen flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050508]/55 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-7">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white hover:border-teal-300/60 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="axon-heading-gradient text-lg sm:text-xl font-light tracking-tight truncate">
                    {meta.title}
                  </h1>
                  {status?.cleaning_summary?.currency_converted && (
                    <span className="inline-flex items-center rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-medium text-violet-200">
                      Converted to ₹
                    </span>
                  )}
                  {status?.is_demo && (
                    <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium text-white/65">
                      Demo Data
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/55 truncate">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {/* Date Range Pills */}
              <div
                className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] p-0.5 backdrop-blur-md"
                role="group"
                aria-label="Date range"
              >
                {RANGE_OPTIONS.map((opt) => {
                  const active = range === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRange(opt.value)}
                      className={`px-3 py-1 text-xs font-medium rounded-full transition ${
                        active
                          ? 'bg-white text-[#0B0A14]'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-4 text-xs font-medium text-white transition hover:bg-white/15"
              >
                <Upload className="h-3.5 w-3.5 text-teal-300" />
                <span>Upload CSV</span>
              </button>

              {/* Top-right circular alert counter badge (44x44) */}
              <button
                type="button"
                onClick={() => navigate('/actions')}
                title={`${alertCount} ranked actions & stock alerts`}
                aria-label={`${alertCount} ranked actions and stock alerts`}
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-white/18 bg-black/40 text-xs font-semibold text-teal-200 tabular-nums transition hover:border-teal-300 hover:text-white"
              >
                {alertCount}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-[1520px] flex-1 px-4 py-5 sm:px-6 lg:px-7 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
