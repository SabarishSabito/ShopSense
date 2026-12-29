"""Analytics REST router for ShopSense."""

from __future__ import annotations

import html
import io
import math
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.routers.auth import get_current_user

from app.schemas import (
    ActionsResponse,
    DashboardResponse,
    ForecastListResponse,
    ProductForecastDetailResponse,
    RfmResponse,
)
from app.services.actions import ACTION_CATEGORIES, generate_actions
from app.services.forecasting import (
    LIMITED_HISTORY_WARNING,
    generate_product_forecasts,
    get_product_forecast_detail,
    get_top_stockout_warning,
)
from app.services.rfm import compute_rfm
from app.store import get_active_dataset

router = APIRouter(prefix="/api", tags=["analytics"])

VALID_RANGES = {"3m": 90, "6m": 180, "12m": 365, "all": None}
VALID_GRANULARITIES = {"monthly", "weekly", "daily"}


def _format_inr(amount: float) -> str:
    """Format a number in Indian numbering style (e.g. ₹2,48,750)."""
    if not math.isfinite(amount):
        return "₹0"
    neg = amount < 0
    val = int(round(abs(amount)))
    s = str(val)
    if len(s) <= 3:
        grouped = s
    else:
        last3 = s[-3:]
        rest = s[:-3]
        parts: List[str] = []
        while len(rest) > 2:
            parts.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.insert(0, rest)
        grouped = ",".join(parts) + "," + last3
    return f"{'-' if neg else ''}₹{grouped}"


def _calc_delta_pct(current: float, previous: Optional[float]) -> Optional[float]:
    if previous is None or not math.isfinite(previous) or previous <= 0:
        return None
    if not math.isfinite(current):
        return None
    return round(((current - previous) / previous) * 100.0, 1)


def _split_range(
    df: pd.DataFrame,
    range_key: str,
) -> Tuple[pd.DataFrame, Optional[pd.DataFrame]]:
    """Slice active dataframe into current window and equal preceding comparison window."""
    if df.empty:
        return df, None
    days = VALID_RANGES[range_key]
    if days is None:
        return df, None

    dates = pd.to_datetime(df["InvoiceDate"])
    max_dt = dates.max()
    current_start = max_dt - pd.Timedelta(days=days - 1)
    prev_end = current_start - pd.Timedelta(seconds=1)
    prev_start = current_start - pd.Timedelta(days=days)

    curr_df = df.loc[dates >= current_start].copy()
    prev_df = df.loc[(dates >= prev_start) & (dates <= prev_end)].copy()
    return curr_df, (prev_df if not prev_df.empty else None)


def _build_sales_trend(df: pd.DataFrame, granularity: str) -> List[Dict[str, Any]]:
    if df.empty:
        return []
    work = df.copy()
    work["InvoiceDate"] = pd.to_datetime(work["InvoiceDate"])

    if granularity == "monthly":
        freq = "ME"
        label_fmt = "%b %Y"
    elif granularity == "weekly":
        freq = "W-MON"
        label_fmt = "%d %b"
    else:
        freq = "D"
        label_fmt = "%d %b"

    grouped = (
        work.set_index("InvoiceDate")
        .resample(freq)
        .agg(
            revenue_inr=("LineTotal", "sum"),
            orders=("InvoiceNo", "nunique"),
            units=("Quantity", "sum"),
        )
        .reset_index()
    )

    series: List[Dict[str, Any]] = []
    for row in grouped.itertuples(index=False):
        dt = pd.Timestamp(row.InvoiceDate)
        rev = float(row.revenue_inr) if math.isfinite(float(row.revenue_inr)) else 0.0
        series.append(
            {
                "period": dt.date().isoformat(),
                "label": dt.strftime(label_fmt),
                "revenue_inr": round(rev, 2),
                "orders": int(row.orders),
                "units": int(row.units),
            }
        )
    return series


def _require_state(username: str):
    try:
        return get_active_dataset(username)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(
    range_key: str = Query(default="6m", alias="range"),
    granularity: str = Query(default="monthly"),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return consolidated KPIs, sales trend, forecasts, RFM donut, top 3 actions, and summary."""
    rkey = range_key.strip().lower()
    gkey = granularity.strip().lower()
    if rkey not in VALID_RANGES:
        raise HTTPException(status_code=400, detail=f"Invalid range '{range_key}'. Allowed: 3m, 6m, 12m, all.")
    if gkey not in VALID_GRANULARITIES:
        raise HTTPException(status_code=400, detail=f"Invalid granularity '{granularity}'. Allowed: monthly, weekly, daily.")

    state = _require_state(current_user["username"])
    df = state.df
    cleaning_summary = state.cleaning_summary or {}
    is_limited = bool(cleaning_summary.get("is_limited_history", False))
    has_cid_col = bool(cleaning_summary.get("has_customer_id_column", True))

    curr_df, prev_df = _split_range(df, rkey)

    curr_rev = round(float(curr_df["LineTotal"].sum()), 2) if not curr_df.empty else 0.0
    prev_rev = round(float(prev_df["LineTotal"].sum()), 2) if prev_df is not None else None

    curr_orders = int(curr_df["InvoiceNo"].nunique()) if not curr_df.empty else 0
    prev_orders = int(prev_df["InvoiceNo"].nunique()) if prev_df is not None else None

    if not curr_df.empty and has_cid_col:
        curr_cust_mask = curr_df["rfm_eligible"].astype(bool) if "rfm_eligible" in curr_df.columns else curr_df["CustomerID"].notna()
        curr_customers = int(curr_df.loc[curr_cust_mask, "CustomerID"].nunique())
    else:
        curr_customers = 0

    if prev_df is not None and not prev_df.empty and has_cid_col:
        prev_cust_mask = prev_df["rfm_eligible"].astype(bool) if "rfm_eligible" in prev_df.columns else prev_df["CustomerID"].notna()
        prev_customers: Optional[int] = int(prev_df.loc[prev_cust_mask, "CustomerID"].nunique())
    else:
        prev_customers = None

    if not curr_df.empty:
        top_prod_df = (
            curr_df.groupby(["StockCode", "ProductName", "Category"], as_index=False)
            .agg(revenue_inr=("LineTotal", "sum"), units_sold=("Quantity", "sum"))
            .sort_values("revenue_inr", ascending=False)
        )
        top_row = top_prod_df.iloc[0]
        top_product = {
            "stock_code": str(top_row["StockCode"]),
            "product_name": str(top_row["ProductName"]),
            "category": str(top_row["Category"]),
            "revenue_inr": round(float(top_row["revenue_inr"]), 2),
            "units_sold": int(top_row["units_sold"]),
        }
    else:
        top_product = {
            "stock_code": None,
            "product_name": "No sales yet",
            "category": None,
            "revenue_inr": 0.0,
            "units_sold": 0,
        }

    sales_trend = _build_sales_trend(curr_df, gkey)
    spark_source = sales_trend if gkey == "monthly" else _build_sales_trend(curr_df, "monthly")
    if len(spark_source) < 2 and len(sales_trend) >= 2:
        spark_source = sales_trend[-12:]
    revenue_sparkline = [
        {"label": pt["label"], "value": pt["revenue_inr"]}
        for pt in spark_source[-12:]
    ]

    forecasts = generate_product_forecasts(df, is_limited_history=is_limited)
    rfm_result = compute_rfm(df, use_kmeans=False, has_customer_id_column=has_cid_col)
    action_result = generate_actions(df, forecasts, rfm_result)
    stockout_warning = get_top_stockout_warning(forecasts)

    # Top 6 most relevant products for Demand Forecasting grouped bar chart
    # Prioritize Critical/Watch products, then highest predicted demand
    bar_candidates = sorted(
        forecasts,
        key=lambda p: (
            0 if p["status"] == "Critical" else (1 if p["status"] == "Watch" else 2),
            -p["shortage_units"],
            -p["predicted_demand"],
        ),
    )[:6]
    forecast_bars = [
        {
            "stock_code": p["stock_code"],
            "product_name": p["product_name"],
            "category": p["category"],
            "predicted_demand": p["predicted_demand"],
            "current_stock": p["current_stock"],
            "status": p["status"],
            "shortage_units": p["shortage_units"],
        }
        for p in bar_candidates
    ]

    # Plain-language key insights grounded in live calculations
    rev_delta = _calc_delta_pct(curr_rev, prev_rev)
    key_insights: List[str] = []
    if rev_delta is not None:
        direction = "grew" if rev_delta >= 0 else "declined"
        key_insights.append(
            f"Revenue {direction} by {abs(rev_delta):.1f}% vs the previous period ({_format_inr(curr_rev)} total)."
        )
    elif not curr_df.empty:
        key_insights.append(
            f"{top_product['product_name']} leads sales with {_format_inr(top_product['revenue_inr'])} across {top_product['units_sold']} units."
        )
    if stockout_warning is not None:
        key_insights.append(
            f"{stockout_warning['product_name']} faces a potential shortfall of {stockout_warning['shortage_units']} units."
        )
    else:
        key_insights.append("Current stock covers predicted 30-day demand across all tracked products.")
    if rfm_result["available"]:
        at_risk_count = next(
            (s["count"] for s in rfm_result["segment_summary"] if s["segment"] == "At-Risk Customers"),
            0,
        )
        vip_count = next(
            (s["count"] for s in rfm_result["segment_summary"] if s["segment"] == "VIP Customers"),
            0,
        )
        key_insights.append(
            f"{vip_count} VIP customers drive repeat value, while {at_risk_count} At-Risk customers need follow-up."
        )
    else:
        key_insights.append("Upload a CSV with CustomerID to unlock VIP and At-Risk customer insights.")

    # Quick Summary bullets
    critical_count = sum(1 for p in forecasts if p["status"] == "Critical")
    quick_summary: List[str] = [
        f"Total revenue is {_format_inr(curr_rev)} across {curr_orders:,} orders (top item: {top_product['product_name']}).",
        (
            f"{critical_count} product(s) are at Critical stockout risk — review Forecast alerts promptly."
            if critical_count > 0
            else "No products are currently at Critical stockout risk over the next 30 days."
        ),
        (
            f"{action_result['total_actions']} ranked actions unlock an estimated {_format_inr(action_result['total_opportunity_inr'])} in opportunity."
            if action_result["total_actions"] > 0
            else "No urgent revenue actions were triggered for this dataset."
        ),
    ]

    return {
        "range": rkey,
        "granularity": gkey,
        "kpis": {
            "total_revenue_inr": {
                "value": curr_rev,
                "delta_pct": rev_delta,
                "previous_value": prev_rev,
            },
            "total_orders": {
                "value": float(curr_orders),
                "delta_pct": _calc_delta_pct(float(curr_orders), float(prev_orders) if prev_orders is not None else None),
                "previous_value": float(prev_orders) if prev_orders is not None else None,
            },
            "top_product": top_product,
            "active_customers": {
                "value": float(curr_customers),
                "delta_pct": (
                    _calc_delta_pct(
                        float(curr_customers),
                        float(prev_customers) if prev_customers is not None else None,
                    )
                    if has_cid_col
                    else None
                ),
                "previous_value": float(prev_customers) if prev_customers is not None else None,
            },
            "revenue_sparkline": revenue_sparkline,
        },
        "sales_trend": sales_trend,
        "key_insights": key_insights[:3],
        "forecast_bars": forecast_bars,
        "stockout_warning": stockout_warning,
        "rfm_available": rfm_result["available"],
        "rfm_unavailable_reason": rfm_result["unavailable_reason"],
        "rfm_total_customers": rfm_result["total_customers"],
        "rfm_summary": rfm_result["segment_summary"],
        "recommended_actions": action_result["actions"][:3],
        "total_opportunity_inr": action_result["total_opportunity_inr"],
        "quick_summary": quick_summary[:3],
        "is_limited_history": is_limited,
        "limited_history_warning": LIMITED_HISTORY_WARNING if is_limited else None,
        "is_stock_simulated": state.is_stock_simulated,
        "is_demo": state.is_demo,
        "cleaning_summary": cleaning_summary,
    }


@router.get("/forecast", response_model=ForecastListResponse)
def get_forecasts(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Return full product-level 30-day demand forecasts and stockout risk table."""
    state = _require_state(current_user["username"])
    cleaning_summary = state.cleaning_summary or {}
    is_limited = bool(cleaning_summary.get("is_limited_history", False))
    products = generate_product_forecasts(state.df, is_limited_history=is_limited)

    return {
        "products": products,
        "total_products": len(products),
        "critical_count": sum(1 for p in products if p["status"] == "Critical"),
        "watch_count": sum(1 for p in products if p["status"] == "Watch"),
        "healthy_count": sum(1 for p in products if p["status"] == "Healthy"),
        "slow_moving_count": sum(1 for p in products if p["status"] == "Slow-Moving"),
        "is_stock_simulated": state.is_stock_simulated,
        "is_limited_history": is_limited,
        "limited_history_warning": LIMITED_HISTORY_WARNING if is_limited else None,
        "is_demo": state.is_demo,
        "cleaning_summary": cleaning_summary,
    }


@router.get("/forecast/{stock_code}", response_model=ProductForecastDetailResponse)
def get_product_forecast(
    stock_code: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return historical sales series and 30-day forecast series for a single product."""
    state = _require_state(current_user["username"])
    cleaning_summary = state.cleaning_summary or {}
    is_limited = bool(cleaning_summary.get("is_limited_history", False))
    detail = get_product_forecast_detail(state.df, stock_code, is_limited_history=is_limited)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Product '{stock_code}' not found in active dataset.")

    return {
        **detail,
        "is_stock_simulated": state.is_stock_simulated,
        "is_limited_history": is_limited,
        "limited_history_warning": LIMITED_HISTORY_WARNING if is_limited else None,
    }


@router.get("/rfm", response_model=RfmResponse)
def get_rfm(
    use_kmeans: bool = Query(default=False),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return customer RFM segmentation summary, scatter plot points, and customer table."""
    state = _require_state(current_user["username"])
    cleaning_summary = state.cleaning_summary or {}
    has_cid_col = bool(cleaning_summary.get("has_customer_id_column", True))
    result = compute_rfm(state.df, use_kmeans=use_kmeans, has_customer_id_column=has_cid_col)
    return {
        **result,
        "is_demo": state.is_demo,
        "is_stock_simulated": state.is_stock_simulated,
    }


@router.get("/actions", response_model=ActionsResponse)
def get_actions(
    category: str = Query(default="all"),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return unified action recommendations ranked descending by estimated_value_inr."""
    cat = category.strip()
    if cat.lower() == "all":
        cat_filter = "all"
    elif cat in ACTION_CATEGORIES:
        cat_filter = cat
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid category '{category}'. Allowed: all, {', '.join(ACTION_CATEGORIES)}.",
        )

    state = _require_state(current_user["username"])
    cleaning_summary = state.cleaning_summary or {}
    is_limited = bool(cleaning_summary.get("is_limited_history", False))
    has_cid_col = bool(cleaning_summary.get("has_customer_id_column", True))

    forecasts = generate_product_forecasts(state.df, is_limited_history=is_limited)
    rfm_result = compute_rfm(state.df, use_kmeans=False, has_customer_id_column=has_cid_col)
    result = generate_actions(state.df, forecasts, rfm_result)

    all_actions = result["actions"]
    if cat_filter == "all":
        filtered_actions = all_actions
    else:
        filtered_actions = [a for a in all_actions if a["category"] == cat_filter]

    filtered_opp = round(sum(float(a["estimated_value_inr"]) for a in filtered_actions), 2)

    return {
        "category": cat_filter,
        "actions": filtered_actions,
        "total_actions": result["total_actions"],
        "total_opportunity_inr": result["total_opportunity_inr"],
        "filtered_opportunity_inr": filtered_opp,
        "counts_by_category": result["counts_by_category"],
        "is_demo": state.is_demo,
        "is_stock_simulated": state.is_stock_simulated,
        "rfm_available": rfm_result["available"],
    }


@router.get("/report/download")
def download_report(current_user: Dict[str, Any] = Depends(get_current_user)) -> StreamingResponse:
    """Generate and stream a downloadable HTML business summary report."""
    state = _require_state(current_user["username"])
    dash = get_dashboard(range_key="6m", granularity="monthly", current_user=current_user)
    forecasts = generate_product_forecasts(
        state.df,
        is_limited_history=bool(state.cleaning_summary.get("is_limited_history", False)),
    )
    rfm_result = compute_rfm(
        state.df,
        use_kmeans=False,
        has_customer_id_column=bool(state.cleaning_summary.get("has_customer_id_column", True)),
    )
    action_result = generate_actions(state.df, forecasts, rfm_result)

    at_risk_products = [p for p in forecasts if p["shortage_units"] > 0][:10]
    top_actions = action_result["actions"][:10]

    stock_rows = "".join(
        f"<tr><td>{html.escape(p['product_name'])}</td><td>{html.escape(p['category'])}</td>"
        f"<td>{p['current_stock']}</td><td>{p['predicted_demand']}</td>"
        f"<td>{p['shortage_units']}</td><td>{_format_inr(p['estimated_stockout_loss_inr'])}</td>"
        f"<td>{html.escape(p['status'])}</td></tr>"
        for p in at_risk_products
    ) or "<tr><td colspan='7'>No stockout warnings detected for the next 30 days.</td></tr>"

    action_rows = "".join(
        f"<tr><td>#{a['rank']}</td><td>{html.escape(a['category'])}</td>"
        f"<td><strong>{html.escape(a['title'])}</strong><br/><span style='color:#6B6A88;font-size:12px;'>{html.escape(a['reason'])}</span></td>"
        f"<td style='text-align:right;font-weight:600;color:#059669;'>{_format_inr(a['estimated_value_inr'])}</td></tr>"
        for a in top_actions
    ) or "<tr><td colspan='4'>No recommended actions generated.</td></tr>"

    sim_note = (
        "<p style='background:#FEF3C7;color:#92400E;padding:10px 14px;border-radius:8px;font-size:13px;'>"
        "<strong>Note:</strong> Stock levels are simulated because the uploaded dataset did not include CurrentStock.</p>"
        if state.is_stock_simulated
        else ""
    )

    limited_note = (
        f"<p style='background:#FEF3C7;color:#92400E;padding:10px 14px;border-radius:8px;font-size:13px;'>"
        f"<strong>Note:</strong> {html.escape(LIMITED_HISTORY_WARNING)}.</p>"
        if dash["is_limited_history"]
        else ""
    )

    report_html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>ShopSense Business Summary Report</title>
  <style>
    body {{ font-family: Inter, -apple-system, Segoe UI, Arial, sans-serif; background: #F5F6FA; color: #1E1B4B; margin: 0; padding: 32px; }}
    .card {{ background: #FFFFFF; border-radius: 14px; padding: 24px; max-width: 960px; margin: 0 auto 20px; box-shadow: 0 2px 12px rgba(45,30,95,0.06); }}
    .header {{ background: linear-gradient(135deg, #2D1E5F, #4B3494); color: #FFFFFF; }}
    h1 {{ margin: 0 0 6px; font-size: 26px; }}
    h2 {{ margin: 0 0 12px; font-size: 18px; color: #2D1E5F; }}
    .kpis {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }}
    .kpi {{ background: #F8F7FC; border-radius: 10px; padding: 14px; }}
    .kpi-label {{ font-size: 12px; color: #6B6A88; }}
    .kpi-val {{ font-size: 20px; font-weight: 700; margin-top: 4px; color: #1E1B4B; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
    th, td {{ padding: 10px 8px; border-bottom: 1px solid #ECEAF5; text-align: left; vertical-align: top; }}
    th {{ background: #F8F7FC; color: #4B3494; font-weight: 600; }}
  </style>
</head>
<body>
  <div class="card header">
    <h1>ShopSense — Business Summary Report</h1>
    <p style="margin:0;opacity:0.9;">Dataset: {html.escape(state.filename)} ({'Demo Dataset' if state.is_demo else 'Uploaded Dataset'}) | Period: Last 6 Months</p>
  </div>
  <div class="card">
    {sim_note}
    {limited_note}
    <h2>Current KPIs</h2>
    <div class="kpis">
      <div class="kpi"><div class="kpi-label">Total Revenue</div><div class="kpi-val">{_format_inr(dash['kpis']['total_revenue_inr']['value'])}</div></div>
      <div class="kpi"><div class="kpi-label">Total Orders</div><div class="kpi-val">{int(dash['kpis']['total_orders']['value']):,}</div></div>
      <div class="kpi"><div class="kpi-label">Top Product</div><div class="kpi-val" style="font-size:15px;">{html.escape(dash['kpis']['top_product']['product_name'])}</div></div>
      <div class="kpi"><div class="kpi-label">Active Customers</div><div class="kpi-val">{int(dash['kpis']['active_customers']['value']):,}</div></div>
    </div>
  </div>
  <div class="card">
    <h2>Stockout Warnings (Next 30 Days)</h2>
    <table>
      <thead><tr><th>Product</th><th>Category</th><th>Stock</th><th>Predicted Demand</th><th>Shortage</th><th>Est. Loss</th><th>Status</th></tr></thead>
      <tbody>{stock_rows}</tbody>
    </table>
  </div>
  <div class="card">
    <h2>Top Recommended Actions (Total Est. Opportunity: {_format_inr(action_result['total_opportunity_inr'])})</h2>
    <table>
      <thead><tr><th>Rank</th><th>Category</th><th>Recommendation</th><th style="text-align:right;">Est. Value</th></tr></thead>
      <tbody>{action_rows}</tbody>
    </table>
    <p style="font-size:12px;color:#6B6A88;margin-top:16px;">Financial figures represent estimates derived from historical sales and forecast assumptions, not guaranteed revenue.</p>
  </div>
</body>
</html>"""

    buf = io.BytesIO(report_html.encode("utf-8"))
    return StreamingResponse(
        buf,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="shopsense-report.html"'},
    )
