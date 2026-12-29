"""Pydantic v2 response schemas for ShopSense analytics API."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

ProductStatus = Literal["Critical", "Watch", "Healthy", "Slow-Moving"]
SegmentName = Literal["VIP Customers", "Regular Customers", "At-Risk Customers"]
ActionCategory = Literal["Reorder", "Win-Back", "Slow-Moving Offer"]


class DatasetMetadata(BaseModel):
    is_demo: bool
    is_stock_simulated: bool
    filename: str
    loaded_at: str
    cleaning_summary: Dict[str, Any] = Field(default_factory=dict)


class KpiMetric(BaseModel):
    value: float
    delta_pct: Optional[float] = None
    previous_value: Optional[float] = None


class TopProductKpi(BaseModel):
    stock_code: Optional[str] = None
    product_name: str
    category: Optional[str] = None
    revenue_inr: float = 0.0
    units_sold: int = 0


class SparklinePoint(BaseModel):
    label: str
    value: float


class DashboardKpis(BaseModel):
    total_revenue_inr: KpiMetric
    total_orders: KpiMetric
    top_product: TopProductKpi
    active_customers: KpiMetric
    revenue_sparkline: List[SparklinePoint] = Field(default_factory=list)


class SalesTrendPoint(BaseModel):
    period: str
    label: str
    revenue_inr: float
    orders: int
    units: int


class ForecastBarItem(BaseModel):
    stock_code: str
    product_name: str
    category: str
    predicted_demand: int
    current_stock: int
    status: ProductStatus
    shortage_units: int


class StockoutWarning(BaseModel):
    stock_code: str
    product_name: str
    category: str
    current_stock: int
    predicted_demand: int
    days_until_stockout: Optional[float] = None
    shortage_units: int
    estimated_stockout_loss_inr: float
    status: ProductStatus
    message: str


class RfmSegmentSummaryItem(BaseModel):
    segment: SegmentName
    count: int
    percentage: float


class ActionItem(BaseModel):
    id: str
    rank: int
    category: ActionCategory
    title: str
    reason: str
    estimated_value_inr: float
    details: Dict[str, Any] = Field(default_factory=dict)


class DashboardResponse(BaseModel):
    range: str
    granularity: str
    kpis: DashboardKpis
    sales_trend: List[SalesTrendPoint]
    key_insights: List[str]
    forecast_bars: List[ForecastBarItem]
    stockout_warning: Optional[StockoutWarning] = None
    rfm_available: bool
    rfm_unavailable_reason: Optional[str] = None
    rfm_total_customers: int
    rfm_summary: List[RfmSegmentSummaryItem]
    recommended_actions: List[ActionItem]
    total_opportunity_inr: float
    quick_summary: List[str]
    is_limited_history: bool = False
    limited_history_warning: Optional[str] = None
    is_stock_simulated: bool
    is_demo: bool
    cleaning_summary: Dict[str, Any] = Field(default_factory=dict)


class ProductForecastItem(BaseModel):
    stock_code: str
    product_name: str
    category: str
    unit_price_inr: float
    current_stock: int
    predicted_demand: int
    days_until_stockout: Optional[float] = None
    shortage_units: int
    estimated_stockout_loss_inr: float
    status: ProductStatus
    model_used: str
    periods_available: int


class ForecastListResponse(BaseModel):
    products: List[ProductForecastItem]
    total_products: int
    critical_count: int
    watch_count: int
    healthy_count: int
    slow_moving_count: int
    is_stock_simulated: bool
    is_limited_history: bool
    limited_history_warning: Optional[str] = None
    is_demo: bool
    cleaning_summary: Dict[str, Any] = Field(default_factory=dict)


class ProductSeriesPoint(BaseModel):
    period: str
    label: str
    quantity: float
    is_forecast: bool


class ProductForecastDetailResponse(BaseModel):
    product: ProductForecastItem
    granularity: str
    historical_series: List[ProductSeriesPoint]
    forecast_series: List[ProductSeriesPoint]
    is_stock_simulated: bool
    is_limited_history: bool
    limited_history_warning: Optional[str] = None


class RfmCustomerRow(BaseModel):
    customer_id: str
    recency: int
    frequency: int
    monetary: float
    r_score: int
    f_score: int
    m_score: int
    rfm_score: str
    segment: SegmentName
    avg_order_value: float


class RfmScatterPoint(BaseModel):
    customer_id: str
    recency: int
    frequency: int
    monetary: float
    segment: SegmentName


class RfmResponse(BaseModel):
    available: bool
    unavailable_reason: Optional[str] = None
    use_kmeans_requested: bool
    kmeans_applied: bool
    clustering_note: Optional[str] = None
    reference_date: Optional[str] = None
    total_customers: int
    missing_customer_ids_excluded: int
    segment_summary: List[RfmSegmentSummaryItem]
    scatter_points: List[RfmScatterPoint]
    customers: List[RfmCustomerRow]
    is_demo: bool
    is_stock_simulated: bool


class ActionsResponse(BaseModel):
    category: str
    actions: List[ActionItem]
    total_actions: int
    total_opportunity_inr: float
    filtered_opportunity_inr: float
    counts_by_category: Dict[str, int]
    is_demo: bool
    is_stock_simulated: bool
    rfm_available: bool
