export type ProductStatus = 'Critical' | 'Watch' | 'Healthy' | 'Slow-Moving';
export type SegmentName = 'VIP Customers' | 'Regular Customers' | 'At-Risk Customers';
export type ActionCategory = 'Reorder' | 'Win-Back' | 'Slow-Moving Offer';
export type DateRangeKey = '3m' | '6m' | '12m' | 'all';
export type GranularityKey = 'monthly' | 'weekly' | 'daily';

export interface CleaningSummary {
  rows_received?: number;
  rows_remaining?: number;
  duplicates_removed?: number;
  zero_price_removed?: number;
  invalid_price_removed?: number;
  invalid_qty_removed?: number;
  returns_filtered?: number;
  invalid_dates_removed?: number;
  missing_customer_ids_retained?: number;
  has_customer_id_column?: boolean;
  rfm_eligible_rows?: number;
  unique_customers?: number;
  unique_products?: number;
  date_range_start?: string | null;
  date_range_end?: string | null;
  currency_input?: string;
  currency_output?: string;
  gbp_to_inr?: number;
  currency_converted?: boolean;
  is_stock_simulated?: boolean;
  is_limited_history?: boolean;
  derived_columns?: string[];
  applied_column_map?: Record<string, string>;
}

export interface DatasetStatusResponse {
  status: string;
  is_demo: boolean;
  is_stock_simulated: boolean;
  filename: string;
  loaded_at: string;
  cleaning_summary: CleaningSummary;
  message?: string;
}

export interface KpiMetric {
  value: number;
  delta_pct: number | null;
  previous_value: number | null;
}

export interface TopProductKpi {
  stock_code: string | null;
  product_name: string;
  category: string | null;
  revenue_inr: number;
  units_sold: number;
}

export interface SparklinePoint {
  label: string;
  value: number;
}

export interface SalesTrendPoint {
  period: string;
  label: string;
  revenue_inr: number;
  orders: number;
  units: number;
}

export interface ForecastBarItem {
  stock_code: string;
  product_name: string;
  category: string;
  predicted_demand: number;
  current_stock: number;
  status: ProductStatus;
  shortage_units: number;
}

export interface StockoutWarning {
  stock_code: string;
  product_name: string;
  category: string;
  current_stock: number;
  predicted_demand: number;
  days_until_stockout: number | null;
  shortage_units: number;
  estimated_stockout_loss_inr: number;
  status: ProductStatus;
  message: string;
}

export interface RfmSegmentSummaryItem {
  segment: SegmentName;
  count: number;
  percentage: number;
}

export interface ActionItem {
  id: string;
  rank: number;
  category: ActionCategory;
  title: string;
  reason: string;
  estimated_value_inr: number;
  details: Record<string, unknown>;
}

export interface DashboardResponse {
  range: string;
  granularity: string;
  kpis: {
    total_revenue_inr: KpiMetric;
    total_orders: KpiMetric;
    top_product: TopProductKpi;
    active_customers: KpiMetric;
    revenue_sparkline: SparklinePoint[];
  };
  sales_trend: SalesTrendPoint[];
  key_insights: string[];
  forecast_bars: ForecastBarItem[];
  stockout_warning: StockoutWarning | null;
  rfm_available: boolean;
  rfm_unavailable_reason: string | null;
  rfm_total_customers: number;
  rfm_summary: RfmSegmentSummaryItem[];
  recommended_actions: ActionItem[];
  total_opportunity_inr: number;
  quick_summary: string[];
  is_limited_history: boolean;
  limited_history_warning: string | null;
  is_stock_simulated: boolean;
  is_demo: boolean;
  cleaning_summary: CleaningSummary;
}

export interface ProductForecastItem {
  stock_code: string;
  product_name: string;
  category: string;
  unit_price_inr: number;
  current_stock: number;
  predicted_demand: number;
  days_until_stockout: number | null;
  shortage_units: number;
  estimated_stockout_loss_inr: number;
  status: ProductStatus;
  model_used: string;
  periods_available: number;
}

export interface ForecastListResponse {
  products: ProductForecastItem[];
  total_products: number;
  critical_count: number;
  watch_count: number;
  healthy_count: number;
  slow_moving_count: number;
  is_stock_simulated: boolean;
  is_limited_history: boolean;
  limited_history_warning: string | null;
  is_demo: boolean;
  cleaning_summary: CleaningSummary;
}

export interface ProductSeriesPoint {
  period: string;
  label: string;
  quantity: number;
  is_forecast: boolean;
}

export interface ProductForecastDetailResponse {
  product: ProductForecastItem;
  granularity: string;
  historical_series: ProductSeriesPoint[];
  forecast_series: ProductSeriesPoint[];
  is_stock_simulated: boolean;
  is_limited_history: boolean;
  limited_history_warning: string | null;
}

export interface RfmCustomerRow {
  customer_id: string;
  recency: number;
  frequency: number;
  monetary: number;
  r_score: number;
  f_score: number;
  m_score: number;
  rfm_score: string;
  segment: SegmentName;
  avg_order_value: number;
}

export interface RfmScatterPoint {
  customer_id: string;
  recency: number;
  frequency: number;
  monetary: number;
  segment: SegmentName;
}

export interface RfmResponse {
  available: boolean;
  unavailable_reason: string | null;
  use_kmeans_requested: boolean;
  kmeans_applied: boolean;
  clustering_note: string | null;
  reference_date: string | null;
  total_customers: number;
  missing_customer_ids_excluded: number;
  segment_summary: RfmSegmentSummaryItem[];
  scatter_points: RfmScatterPoint[];
  customers: RfmCustomerRow[];
  is_demo: boolean;
  is_stock_simulated: boolean;
}

export interface ActionsResponse {
  category: string;
  actions: ActionItem[];
  total_actions: number;
  total_opportunity_inr: number;
  filtered_opportunity_inr: number;
  counts_by_category: Record<string, number>;
  is_demo: boolean;
  is_stock_simulated: boolean;
  rfm_available: boolean;
}

export const AUTH_TOKEN_KEY = 'shopsense_auth_token';

export interface AuthUser {
  id: number;
  username: string;
  google_email: string | null;
  google_name: string | null;
  is_default_admin: boolean;
  db_name: string;
  created_at: string;
}

export interface AuthSessionResponse {
  status: string;
  token: string;
  user: AuthUser;
  temp_users_count: number;
  temp_users_limit: number;
}

export interface AuthMeResponse {
  status: string;
  user: AuthUser;
  temp_users_count: number;
  temp_users_limit: number;
}

export interface GoogleVerifyResponse {
  verified: boolean;
  mode: string;
  email: string;
  name: string;
  note?: string;
}

function getAuthHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  } catch {
    // ignore storage errors
  }
  return headers;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = getAuthHeaders(init?.headers);
  const response = await fetch(url, { ...init, headers });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body && typeof body.detail === 'string') {
        message = body.detail;
      }
    } catch {
      // Keep default status message
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const api = {
  googleVerify: (params: { credential?: string; email?: string; name?: string }) =>
    fetchJson<GoogleVerifyResponse>('/api/auth/google-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  signup: (params: {
    google_email?: string;
    google_name?: string;
    username: string;
    password: string;
  }) =>
    fetchJson<AuthSessionResponse>('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  login: (username: string, password: string) =>
    fetchJson<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),

  authMe: () => fetchJson<AuthMeResponse>('/api/auth/me'),

  getDatasetStatus: () => fetchJson<DatasetStatusResponse>('/api/dataset/status'),

  getDashboard: (range: DateRangeKey, granularity: GranularityKey) =>
    fetchJson<DashboardResponse>(
      `/api/dashboard?range=${encodeURIComponent(range)}&granularity=${encodeURIComponent(granularity)}`
    ),

  getForecasts: () => fetchJson<ForecastListResponse>('/api/forecast'),

  getProductForecast: (stockCode: string) =>
    fetchJson<ProductForecastDetailResponse>(`/api/forecast/${encodeURIComponent(stockCode)}`),

  getRfm: (useKmeans: boolean) =>
    fetchJson<RfmResponse>(`/api/rfm?use_kmeans=${useKmeans ? 'true' : 'false'}`),

  getActions: (category: string = 'all') =>
    fetchJson<ActionsResponse>(`/api/actions?category=${encodeURIComponent(category)}`),

  uploadDataset: async (params: {
    file: File;
    currency: 'INR' | 'GBP';
    gbpToInr: number;
    columnMap?: Record<string, string>;
  }) => {
    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('currency', params.currency);
    formData.append('gbp_to_inr', String(params.gbpToInr));
    if (params.columnMap && Object.keys(params.columnMap).length > 0) {
      formData.append('column_map', JSON.stringify(params.columnMap));
    }
    return fetchJson<DatasetStatusResponse>('/api/dataset/upload', {
      method: 'POST',
      body: formData,
    });
  },

  resetDemo: () =>
    fetchJson<DatasetStatusResponse>('/api/dataset/reset-demo', {
      method: 'POST',
    }),

  downloadReport: async () => {
    const response = await fetch('/api/report/download', {
      headers: getAuthHeaders(),
    });
    if (!response.ok) {
      throw new Error(`Could not generate report (${response.status}).`);
    }
    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') ?? '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || 'shopsense-report.html';

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
