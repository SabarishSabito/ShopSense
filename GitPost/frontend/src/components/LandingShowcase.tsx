import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Gift,
  Lock,
  Mail,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  UploadCloud,
  Users,
  Zap,
} from 'lucide-react';

export type LandingTab =
  | 'home'
  | 'dashboard'
  | 'forecasting'
  | 'segmentation'
  | 'actions'
  | 'how-it-works';

const SAMPLE_SALES = [
  { m: 'Jul', rev: 142000 },
  { m: 'Aug', rev: 168000 },
  { m: 'Sep', rev: 159000 },
  { m: 'Oct', rev: 214000 },
  { m: 'Nov', rev: 229000 },
  { m: 'Dec', rev: 198000 },
];

const SAMPLE_FORECAST = [
  { name: 'Rice 5kg', demand: 70, stock: 18 },
  { name: 'Oil 1L', demand: 84, stock: 22 },
  { name: 'Tea 500g', demand: 52, stock: 16 },
  { name: 'Atta 5kg', demand: 69, stock: 24 },
  { name: 'Dal 1kg', demand: 48, stock: 54 },
];

const SAMPLE_RFM = [
  { name: 'VIP Customers', value: 56, color: '#A78BFA' },
  { name: 'Regular Customers', value: 78, color: '#2DD4BF' },
  { name: 'At-Risk Customers', value: 46, color: '#FB7185' },
];

const SAMPLE_ACTIONS = [
  {
    rank: '#1',
    type: 'Reorder',
    title: 'Reorder Basmati Rice 5kg',
    detail: 'Predicted 70 units vs 18 in stock · 52 unit shortfall',
    value: '₹28,080',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
    Icon: ShoppingCart,
  },
  {
    rank: '#2',
    type: 'Slow-Moving Offer',
    title: 'Promote Olive Oil 500ml',
    detail: '78 units in stock · matched to 10 past Cooking Oil buyers',
    value: '₹50,700',
    badge: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
    Icon: Gift,
  },
  {
    rank: '#3',
    type: 'Win-Back',
    title: 'Win Back CUST-1142',
    detail: 'Inactive 88 days · ₹4,850 historical average order value',
    value: '₹4,850',
    badge: 'bg-teal-500/20 text-teal-200 border-teal-400/30',
    Icon: Mail,
  },
];

export default function LandingShowcase({
  tab,
  ctaHref,
}: {
  tab: Exclude<LandingTab, 'home'>;
  ctaHref: string;
}) {
  if (tab === 'dashboard') {
    return (
      <div className="mx-auto w-full max-w-5xl rounded-3xl border border-white/15 bg-[#0A0A12]/75 p-5 sm:p-7 backdrop-blur-xl shadow-2xl text-left landing-rise landing-delay-1">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1 text-[11px] font-medium text-teal-200">
              <Sparkles className="h-3 w-3" />
              Example Preview · Sales Dashboard
            </span>
            <h2
              className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Your Entire Shop at a Single Glance
            </h2>
            <p className="mt-1.5 max-w-xl text-xs sm:text-sm text-white/70">
              Monitor live Indian Rupee (₹) revenue, order volume, top-selling products, and period-over-period growth trends with interactive Monthly, Weekly, and Daily charts.
            </p>
          </div>
          <Link
            to={ctaHref}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-[#0B0A14] hover:bg-white/90 transition shrink-0"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Sample KPI Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Total Revenue', val: '₹11,10,000', delta: '+12.4%', tone: 'text-teal-300' },
            { label: 'Total Orders', val: '776', delta: '+6.1%', tone: 'text-teal-300' },
            { label: 'Top Product', val: 'Basmati Rice 5kg', delta: '₹2,16,262', tone: 'text-violet-200' },
            { label: 'Active Customers', val: '180', delta: 'RFM tracked', tone: 'text-pink-200' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
            >
              <p className="text-[11px] text-white/55">{kpi.label}</p>
              <p className="mt-1 text-base sm:text-lg font-semibold text-white truncate tabular-nums">
                {kpi.val}
              </p>
              <p className={`mt-0.5 text-[11px] font-medium ${kpi.tone}`}>{kpi.delta}</p>
            </div>
          ))}
        </div>

        {/* Sample Chart */}
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-white/65">
            <span>Sample 6-Month Revenue Trend (₹)</span>
            <span className="text-teal-300">Monthly · Sample Data</span>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={SAMPLE_SALES} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="landingAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.45} />
                    <stop offset="55%" stopColor="#8B5CF6" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis dataKey="m" tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                  tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={50}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0F0E1B',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                  formatter={(v: number) => [`₹${v.toLocaleString('en-IN')}`, 'Revenue']}
                />
                <Area
                  type="monotone"
                  dataKey="rev"
                  stroke="#2DD4BF"
                  strokeWidth={2.5}
                  fill="url(#landingAreaGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'forecasting') {
    return (
      <div className="mx-auto w-full max-w-5xl rounded-3xl border border-white/15 bg-[#0A0A12]/75 p-5 sm:p-7 backdrop-blur-xl shadow-2xl text-left landing-rise landing-delay-1">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-[11px] font-medium text-sky-200">
              <TrendingUp className="h-3 w-3" />
              Example Preview · Demand Forecasting
            </span>
            <h2
              className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Predict Next 30-Day Stockouts Early
            </h2>
            <p className="mt-1.5 max-w-xl text-xs sm:text-sm text-white/70">
              Powered by scikit-learn Ridge Regression (with weighted moving average fallback for short histories). Compare forecasted demand against current stock and spot exact reorder shortages.
            </p>
          </div>
          <Link
            to={ctaHref}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-[#0B0A14] hover:bg-white/90 transition shrink-0"
          >
            <span>Try Forecasting</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-white/65">
              <span>Predicted 30-Day Demand vs Current Stock (Units)</span>
              <span className="text-teal-300">Sample Data</span>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={SAMPLE_FORECAST} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#0F0E1B',
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="demand" name="Predicted Demand" fill="#A78BFA" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="stock" name="Current Stock" fill="#2DD4BF" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2.5 flex flex-col justify-center">
            {[
              { name: 'Basmati Rice 5kg', status: 'Critical', info: 'Stock: 18 · Demand: 70 · Reorder 52', tone: 'border-rose-400/30 bg-rose-500/15 text-rose-200' },
              { name: 'Sunflower Oil 1L', status: 'Critical', info: 'Stock: 22 · Demand: 84 · Reorder 62', tone: 'border-rose-400/30 bg-rose-500/15 text-rose-200' },
              { name: 'Assam Gold Tea 500g', status: 'Watch', info: 'Stock: 16 · Demand: 52 · Reorder 36', tone: 'border-amber-400/30 bg-amber-500/15 text-amber-200' },
              { name: 'Toor Dal 1kg', status: 'Healthy', info: 'Stock: 54 · Demand: 48 · Sufficient', tone: 'border-teal-400/30 bg-teal-500/15 text-teal-200' },
            ].map((item) => (
              <div key={item.name} className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{item.name}</p>
                  <p className="text-[11px] text-white/55">{item.info}</p>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium shrink-0 ${item.tone}`}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'segmentation') {
    return (
      <div className="mx-auto w-full max-w-5xl rounded-3xl border border-white/15 bg-[#0A0A12]/75 p-5 sm:p-7 backdrop-blur-xl shadow-2xl text-left landing-rise landing-delay-1">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/15 px-3 py-1 text-[11px] font-medium text-pink-200">
              <Users className="h-3 w-3" />
              Example Preview · Customer Segmentation
            </span>
            <h2
              className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Know Your VIP &amp; At-Risk Shoppers
            </h2>
            <p className="mt-1.5 max-w-xl text-xs sm:text-sm text-white/70">
              Automatic RFM scoring (Recency, Frequency, Monetary) with an optional K-Means clustering switch. Export any customer segment straight to CSV.
            </p>
          </div>
          <Link
            to={ctaHref}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-[#0B0A14] hover:bg-white/90 transition shrink-0"
          >
            <span>Explore Segments</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12 items-center">
          <div className="md:col-span-5 relative h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={SAMPLE_RFM}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={86}
                  paddingAngle={4}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {SAMPLE_RFM.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: '#0F0E1B',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-semibold text-white tabular-nums">180</span>
              <span className="text-[11px] text-white/55">Sample Buyers</span>
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            {[
              { name: 'VIP Customers', count: '56 (31.1%)', color: 'bg-violet-400', desc: 'Frequent recent buyers driving repeat ₹ revenue — reward with loyalty perks.' },
              { name: 'Regular Customers', count: '78 (43.3%)', color: 'bg-teal-400', desc: 'Steady everyday shoppers — ideal candidates for bundle & cross-sell offers.' },
              { name: 'At-Risk Customers', count: '46 (25.6%)', color: 'bg-rose-400', desc: 'Inactive 60–90+ days — automatically queued for Win-Back recommendations.' },
            ].map((seg) => (
              <div key={seg.name} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${seg.color}`} />
                    <span className="text-sm font-medium text-white">{seg.name}</span>
                  </div>
                  <span className="text-xs font-medium text-white/75 tabular-nums">{seg.count}</span>
                </div>
                <p className="mt-1 text-xs text-white/60">{seg.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'actions') {
    return (
      <div className="mx-auto w-full max-w-5xl rounded-3xl border border-white/15 bg-[#0A0A12]/75 p-5 sm:p-7 backdrop-blur-xl shadow-2xl text-left landing-rise landing-delay-1">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-medium text-violet-200">
              <Zap className="h-3 w-3" />
              Example Preview · Ranked Action Engine
            </span>
            <h2
              className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Every Insight Ranked in Rupees (₹)
            </h2>
            <p className="mt-1.5 max-w-xl text-xs sm:text-sm text-white/70">
              ShopSense combines forecasts and RFM into one unified action list—Reorder shortages, Win-Back offers, and Slow-Moving category promos—sorted descending by estimated ₹ opportunity.
            </p>
          </div>
          <Link
            to={ctaHref}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-[#0B0A14] hover:bg-white/90 transition shrink-0"
          >
            <span>View Full Actions</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-5 rounded-2xl border border-teal-400/25 bg-gradient-to-r from-teal-500/15 via-violet-500/15 to-fuchsia-500/15 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-teal-200">
            Example Combined Opportunity
          </span>
          <span className="text-2xl font-semibold text-white tabular-nums">₹3,86,051</span>
        </div>

        <div className="mt-4 space-y-2.5">
          {SAMPLE_ACTIONS.map(({ rank, type, title, detail, value, badge, Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-teal-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-white/55">{rank}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge}`}>
                      {type}
                    </span>
                    <span className="text-sm font-medium text-white">{title}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-white/60">{detail}</p>
                </div>
              </div>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 tabular-nums shrink-0">
                {value}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // How it works (everything not covered in the 4 feature tabs)
  return (
    <div className="mx-auto w-full max-w-5xl rounded-3xl border border-white/15 bg-[#0A0A12]/75 p-5 sm:p-7 backdrop-blur-xl shadow-2xl text-left landing-rise landing-delay-1">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1 text-[11px] font-medium text-teal-200">
            <ShieldCheck className="h-3 w-3" />
            Complete Platform Overview
          </span>
          <h2
            className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight text-white"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            How ShopSense Works End-to-End
          </h2>
          <p className="mt-1.5 max-w-2xl text-xs sm:text-sm text-white/70">
            Built for everyday retail owners—no spreadsheets, SQL, or ML setup needed. Everything runs securely with per-user isolated databases.
          </p>
        </div>
        <Link
          to={ctaHref}
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-[#0B0A14] hover:bg-white/90 transition shrink-0"
        >
          <span>Get Started</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 4-Step Workflow */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            step: '01',
            Icon: UploadCloud,
            title: 'Upload & Map CSV',
            text: 'Drag-and-drop any billing CSV with instant browser header preview and interactive column mapping.',
          },
          {
            step: '02',
            Icon: FileSpreadsheet,
            title: 'Clean & Convert',
            text: 'Removes duplicates, returns, and zero prices; retains missing CustomerIDs for sales; converts GBP → INR.',
          },
          {
            step: '03',
            Icon: Database,
            title: 'Isolated Storage',
            text: 'Default Admin account plus up to 7 temporary logins—each with its own separate SQLite DB & memory.',
          },
          {
            step: '04',
            Icon: Lock,
            title: 'Export & Act',
            text: 'Download HTML business summary reports and filtered segment CSVs anytime with zero data mixing.',
          },
        ].map(({ step, Icon, title, text }) => (
          <div key={step} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center justify-between">
              <Icon className="h-4 w-4 text-teal-300" />
              <span className="text-[11px] font-semibold text-white/35">{step}</span>
            </div>
            <h3 className="mt-3 text-sm font-medium text-white">{title}</h3>
            <p className="mt-1 text-xs text-white/60 leading-relaxed">{text}</p>
          </div>
        ))}
      </div>

      {/* Built-in Guardrails & Transparency */}
      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-200 mb-2.5">
          Built-in Reliability &amp; Honest Data Guardrails
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-white/75">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-300" />
            <span><strong className="text-white">Simulated Stock Badge:</strong> Clearly flags when CurrentStock was absent and simulated.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-300" />
            <span><strong className="text-white">Limited History Warning:</strong> CSVs with fewer than 20 rows switch to simple averages.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-300" />
            <span><strong className="text-white">No CustomerID Crash:</strong> Sales and forecasting keep working even if customer IDs are omitted.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-300" />
            <span><strong className="text-white">One-Click Demo Reset:</strong> Restore the ~5,000-row Indian retail demo dataset in your own workspace.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
