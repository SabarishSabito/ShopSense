"""Product-level 30-day demand forecasting and stockout risk service."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge

# Centralized classification thresholds used across forecasting and actions
CRITICAL_DAYS_THRESHOLD = 14.0
WATCH_DAYS_THRESHOLD = 30.0
SLOW_MOVING_DAYS_THRESHOLD = 90.0
SLOW_MOVING_STOCK_MULTIPLIER = 3.0
SLOW_MOVING_MIN_STOCK = 10
LIMITED_HISTORY_WARNING = "Limited history: forecasts use simple averages"


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        num = float(value)
        return num if math.isfinite(num) else default
    except (TypeError, ValueError):
        return default


def _weighted_moving_average(values: np.ndarray) -> float:
    """Compute recency-weighted moving average (1, 2, ..., k weights)."""
    clean = np.asarray(values, dtype=float)
    clean = clean[np.isfinite(clean)]
    if clean.size == 0:
        return 0.0
    if clean.size == 1:
        return float(max(0.0, clean[0]))
    weights = np.arange(1, clean.size + 1, dtype=float)
    return float(max(0.0, np.dot(clean, weights) / weights.sum()))


def _classify_status(
    current_stock: int,
    predicted_demand: int,
    days_until_stockout: Optional[float],
) -> str:
    """Classify product stock condition into exactly one of the 4 required labels."""
    if predicted_demand > 0:
        shortage = predicted_demand - current_stock
        if (days_until_stockout is not None and days_until_stockout <= CRITICAL_DAYS_THRESHOLD) or (
            shortage > 0 and current_stock <= predicted_demand * 0.5
        ):
            return "Critical"
        if shortage > 0 or (days_until_stockout is not None and days_until_stockout <= WATCH_DAYS_THRESHOLD):
            return "Watch"

    if current_stock > 0 and (
        predicted_demand == 0
        or (
            days_until_stockout is not None
            and days_until_stockout >= SLOW_MOVING_DAYS_THRESHOLD
            and current_stock >= max(SLOW_MOVING_MIN_STOCK, int(round(predicted_demand * SLOW_MOVING_STOCK_MULTIPLIER)))
        )
    ):
        return "Slow-Moving"

    return "Healthy"


def _build_product_period_series(
    df: pd.DataFrame,
    freq: str = "ME",
) -> Tuple[pd.DataFrame, pd.DatetimeIndex]:
    """Aggregate quantities sold per StockCode and chronological period."""
    if df.empty:
        return pd.DataFrame(columns=["StockCode", "Period", "Quantity"]), pd.DatetimeIndex([])

    work = df[["StockCode", "InvoiceDate", "Quantity"]].copy()
    work["InvoiceDate"] = pd.to_datetime(work["InvoiceDate"])

    grouped = (
        work.set_index("InvoiceDate")
        .groupby("StockCode")["Quantity"]
        .resample(freq)
        .sum()
        .reset_index()
        .rename(columns={"InvoiceDate": "Period"})
    )

    min_p = grouped["Period"].min()
    max_p = grouped["Period"].max()
    if pd.isna(min_p) or pd.isna(max_p):
        return grouped, pd.DatetimeIndex([])
    all_periods = pd.date_range(start=min_p, end=max_p, freq=freq)
    return grouped, all_periods


def _forecast_series_ridge(
    periods: pd.DatetimeIndex,
    quantities: np.ndarray,
) -> float:
    """Predict next-period quantity with Ridge regression on time index, seasonality, and lags."""
    n = len(quantities)
    months = np.array([p.month for p in periods], dtype=float)
    time_idx = np.arange(n, dtype=float)
    month_sin = np.sin(2.0 * np.pi * months / 12.0)
    month_cos = np.cos(2.0 * np.pi * months / 12.0)

    lag_1 = np.roll(quantities, 1)
    lag_1[0] = quantities[0]
    lag_2 = np.roll(quantities, 2)
    lag_2[0] = quantities[0]
    lag_2[1] = quantities[0]

    X = np.column_stack([time_idx, month_sin, month_cos, lag_1, lag_2])
    y = quantities.astype(float)

    # Train only on indices >= 1 so lag_1 strictly uses prior period observations
    X_train = X[1:]
    y_train = y[1:]

    model = Ridge(alpha=1.0)
    model.fit(X_train, y_train)

    next_period = periods[-1] + (periods[-1] - periods[-2] if len(periods) >= 2 else pd.Timedelta(days=30))
    next_month = float(next_period.month)
    next_features = np.array(
        [
            [
                float(n),
                np.sin(2.0 * np.pi * next_month / 12.0),
                np.cos(2.0 * np.pi * next_month / 12.0),
                float(quantities[-1]),
                float(quantities[-2]),
            ]
        ],
        dtype=float,
    )
    pred = float(model.predict(next_features)[0])
    # Guard against wild linear extrapolation on short or seasonal noisy series
    wma = _weighted_moving_average(quantities)
    hist_max = float(np.max(quantities))
    hist_mean = float(np.mean(quantities))
    upper_bound = max(hist_max * 1.6, hist_mean * 2.5, 1.0)
    lower_bound = max(0.0, 0.25 * wma) if hist_mean > 0 else 0.0
    if not math.isfinite(pred):
        return wma
    return float(np.clip(pred, lower_bound, upper_bound))


def _forecast_single_product(
    periods: pd.DatetimeIndex,
    quantities: np.ndarray,
    days_per_period: float,
    is_limited_history: bool,
    total_span_days: float,
) -> Tuple[int, str, float]:
    """Return (predicted_30d_demand, model_used, next_period_forecast)."""
    if len(quantities) == 0:
        return 0, "simple_average", 0.0

    if is_limited_history:
        total_qty = float(np.sum(quantities))
        daily_rate = total_qty / max(1.0, total_span_days)
        pred_30d = max(0.0, daily_rate * 30.0)
        return int(round(pred_30d)), "simple_average", float(pred_30d * (days_per_period / 30.0))

    if len(quantities) < 4:
        next_period_qty = _weighted_moving_average(quantities)
        pred_30d = next_period_qty * (30.0 / days_per_period)
        return int(round(max(0.0, pred_30d))), "weighted_moving_average", float(max(0.0, next_period_qty))

    next_period_qty = _forecast_series_ridge(periods, quantities)
    pred_30d = next_period_qty * (30.0 / days_per_period)
    return int(round(max(0.0, pred_30d))), "ridge_regression", float(max(0.0, next_period_qty))


def generate_product_forecasts(
    df: pd.DataFrame,
    is_limited_history: bool = False,
) -> List[Dict[str, Any]]:
    """Generate 30-day unit demand forecasts and stockout risk metrics for every product."""
    if df.empty:
        return []

    date_min = pd.to_datetime(df["InvoiceDate"]).min()
    date_max = pd.to_datetime(df["InvoiceDate"]).max()
    total_span_days = max(1.0, float((date_max - date_min).days) + 1.0)

    # Prefer monthly aggregation when >= 4 monthly periods exist; otherwise weekly
    monthly_grouped, monthly_periods = _build_product_period_series(df, freq="ME")
    if len(monthly_periods) >= 4:
        freq = "ME"
        days_per_period = 30.4375
        grouped, all_periods = monthly_grouped, monthly_periods
        # Exclude an incomplete trailing month from training so mid-month uploads don't skew demand downward
        if len(all_periods) >= 5 and int(date_max.day) < 25:
            all_periods = all_periods[:-1]
            grouped = grouped.loc[grouped["Period"].isin(all_periods)].copy()
    else:
        freq = "W-MON"
        days_per_period = 7.0
        grouped, all_periods = _build_product_period_series(df, freq=freq)

    # Product metadata (latest stock level & revenue-weighted average unit price)
    meta = (
        df.sort_values("InvoiceDate")
        .groupby("StockCode", as_index=False)
        .agg(
            product_name=("ProductName", "last"),
            category=("Category", "last"),
            current_stock=("CurrentStock", "last"),
            total_revenue=("LineTotal", "sum"),
            total_units=("Quantity", "sum"),
            last_price=("UnitPrice", "last"),
        )
    )

    series_map: Dict[str, pd.Series] = {}
    if not grouped.empty:
        for code, grp in grouped.groupby("StockCode"):
            s = grp.set_index("Period")["Quantity"].reindex(all_periods, fill_value=0.0)
            series_map[str(code)] = s

    results: List[Dict[str, Any]] = []
    for row in meta.itertuples(index=False):
        code = str(row.StockCode)
        s = series_map.get(code)
        if s is not None:
            # Trim leading zeros before first sale so newly introduced items aren't penalized
            nonzero = np.flatnonzero(s.to_numpy(dtype=float) > 0)
            if nonzero.size > 0:
                s_trimmed = s.iloc[int(nonzero[0]):]
            else:
                s_trimmed = s
            periods = pd.DatetimeIndex(s_trimmed.index)
            quantities = s_trimmed.to_numpy(dtype=float)
        else:
            periods = pd.DatetimeIndex([])
            quantities = np.array([], dtype=float)

        total_units = max(0.0, _safe_float(row.total_units))
        avg_price = (
            _safe_float(row.total_revenue) / total_units
            if total_units > 0
            else _safe_float(row.last_price)
        )
        avg_price = round(max(0.0, avg_price), 2)
        current_stock = max(0, int(round(_safe_float(row.current_stock))))

        pred_demand, model_used, _ = _forecast_single_product(
            periods=periods,
            quantities=quantities,
            days_per_period=days_per_period,
            is_limited_history=is_limited_history,
            total_span_days=total_span_days,
        )

        if pred_demand > 0:
            daily_demand = pred_demand / 30.0
            days_until_stockout: Optional[float] = round(current_stock / daily_demand, 1)
        else:
            days_until_stockout = None

        shortage_units = max(0, pred_demand - current_stock)
        estimated_loss = round(shortage_units * avg_price, 2)
        status = _classify_status(current_stock, pred_demand, days_until_stockout)

        results.append(
            {
                "stock_code": code,
                "product_name": str(row.product_name),
                "category": str(row.category),
                "unit_price_inr": avg_price,
                "current_stock": current_stock,
                "predicted_demand": int(pred_demand),
                "days_until_stockout": days_until_stockout,
                "shortage_units": int(shortage_units),
                "estimated_stockout_loss_inr": estimated_loss,
                "status": status,
                "model_used": model_used,
                "periods_available": int(len(quantities)),
            }
        )

    status_rank = {"Critical": 0, "Watch": 1, "Healthy": 2, "Slow-Moving": 3}
    results.sort(
        key=lambda r: (
            status_rank.get(r["status"], 4),
            -r["estimated_stockout_loss_inr"],
            -r["shortage_units"],
            r["product_name"],
        )
    )
    return results


def get_product_forecast_detail(
    df: pd.DataFrame,
    stock_code: str,
    is_limited_history: bool = False,
) -> Optional[Dict[str, Any]]:
    """Return product forecast summary plus historical and next-30-day forecast series."""
    if df.empty:
        return None

    matches = generate_product_forecasts(df, is_limited_history=is_limited_history)
    target = next((item for item in matches if item["stock_code"].lower() == stock_code.strip().lower()), None)
    if target is None:
        return None

    canonical_code = target["stock_code"]
    prod_df = df.loc[df["StockCode"] == canonical_code].copy()
    prod_df["InvoiceDate"] = pd.to_datetime(prod_df["InvoiceDate"])

    date_min = pd.to_datetime(df["InvoiceDate"]).min()
    date_max = pd.to_datetime(df["InvoiceDate"]).max()
    total_span_days = max(1.0, float((date_max - date_min).days) + 1.0)

    if total_span_days >= 95:
        freq = "ME"
        granularity = "monthly"
        label_fmt = "%b %Y"
    else:
        freq = "W-MON"
        granularity = "weekly"
        label_fmt = "%d %b"

    grouped, all_periods = _build_product_period_series(prod_df, freq=freq)
    if not grouped.empty and len(all_periods) > 0:
        s = grouped.set_index("Period")["Quantity"].reindex(all_periods, fill_value=0.0)
        historical_series = [
            {
                "period": pd.Timestamp(idx).date().isoformat(),
                "label": pd.Timestamp(idx).strftime(label_fmt),
                "quantity": round(float(max(0.0, val)), 2),
                "is_forecast": False,
            }
            for idx, val in s.items()
        ]
        last_period = pd.Timestamp(all_periods[-1])
    else:
        historical_series = []
        last_period = pd.Timestamp(date_max)

    # Forecast next 30 days as 4 weekly steps or 1 monthly step matching chart granularity
    if granularity == "monthly":
        next_dt = (last_period + pd.DateOffset(months=1))
        forecast_series = [
            {
                "period": next_dt.date().isoformat(),
                "label": f"{next_dt.strftime('%b %Y')} (Est.)",
                "quantity": float(target["predicted_demand"]),
                "is_forecast": True,
            }
        ]
    else:
        weekly_val = round(target["predicted_demand"] * (7.0 / 30.0), 1)
        forecast_series = []
        for w in range(1, 5):
            next_dt = last_period + pd.Timedelta(days=7 * w)
            forecast_series.append(
                {
                    "period": next_dt.date().isoformat(),
                    "label": f"{next_dt.strftime('%d %b')} (Est.)",
                    "quantity": weekly_val,
                    "is_forecast": True,
                }
            )

    return {
        "product": target,
        "granularity": granularity,
        "historical_series": historical_series,
        "forecast_series": forecast_series,
    }


def get_top_stockout_warning(forecasts: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Return the highest-risk product stockout warning, or None if stock is healthy."""
    at_risk = [p for p in forecasts if p["shortage_units"] > 0]
    if not at_risk:
        return None
    top = max(
        at_risk,
        key=lambda p: (
            1 if p["status"] == "Critical" else 0,
            p["estimated_stockout_loss_inr"],
            p["shortage_units"],
        ),
    )
    days_txt = (
        f"in ~{top['days_until_stockout']:.0f} days"
        if top["days_until_stockout"] is not None
        else "soon"
    )
    message = (
        f"{top['product_name']} may run out {days_txt} "
        f"(Stock: {top['current_stock']} vs Demand: {top['predicted_demand']}, "
        f"Shortage: {top['shortage_units']} units)."
    )
    return {
        "stock_code": top["stock_code"],
        "product_name": top["product_name"],
        "category": top["category"],
        "current_stock": top["current_stock"],
        "predicted_demand": top["predicted_demand"],
        "days_until_stockout": top["days_until_stockout"],
        "shortage_units": top["shortage_units"],
        "estimated_stockout_loss_inr": top["estimated_stockout_loss_inr"],
        "status": top["status"],
        "message": message,
    }
