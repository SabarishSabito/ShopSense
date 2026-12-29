import { AlertCircle, AlertTriangle, Info, RefreshCw } from 'lucide-react';
import type { ProductStatus } from '../lib/api';

export function SimulatedStockBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 font-medium text-amber-200 ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
      title="The active dataset did not include CurrentStock; inventory figures are simulated."
    >
      <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" />
      <span>{compact ? 'Simulated Stock' : 'Stock levels are simulated'}</span>
    </span>
  );
}

export function LimitedHistoryBanner() {
  return (
    <div
      className="flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-sm text-amber-100 backdrop-blur-md"
      role="alert"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
      <span>Limited history: forecasts use simple averages</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-100 backdrop-blur-md"
      role="alert"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/40 bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function ProductStatusPill({ status }: { status: ProductStatus }) {
  const styles: Record<ProductStatus, string> = {
    Critical: 'bg-rose-500/20 text-rose-200 border-rose-400/35',
    Watch: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
    Healthy: 'bg-teal-500/20 text-teal-200 border-teal-400/35',
    'Slow-Moving': 'bg-violet-500/20 text-violet-200 border-violet-400/35',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        styles[status] || styles.Healthy
      }`}
    >
      {status}
    </span>
  );
}

export function SkeletonCard({ className = 'h-32' }: { className?: string }) {
  return (
    <div
      className={`axon-card animate-pulse p-5 ${className}`}
      aria-hidden="true"
    >
      <div className="h-3.5 w-28 rounded bg-white/10" />
      <div className="mt-4 h-7 w-36 rounded bg-white/15" />
      <div className="mt-3 h-3 w-24 rounded bg-white/10" />
    </div>
  );
}
