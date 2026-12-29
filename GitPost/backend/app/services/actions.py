"""Unified business action recommendation engine for ShopSense."""

from __future__ import annotations

import math
from typing import Any, Dict, List

import numpy as np
import pandas as pd

ACTION_CATEGORIES = ["Reorder", "Win-Back", "Slow-Moving Offer"]
WINBACK_MIN_INACTIVE_DAYS = 60
MAX_WINBACK_ACTIONS = 20
MAX_CATEGORY_MATCHED_CUSTOMERS = 10


def _is_valid_value(val: Any) -> bool:
    try:
        f = float(val)
        return math.isfinite(f) and f > 0
    except (TypeError, ValueError):
        return False


def _match_customers_by_category(df: pd.DataFrame, category: str) -> List[str]:
    """Find identifiable customers who previously bought from the given product category."""
    if df.empty or "Category" not in df.columns or "CustomerID" not in df.columns:
        return []
    mask = (df["Category"] == category) & df["CustomerID"].notna()
    if "rfm_eligible" in df.columns:
        mask = mask & df["rfm_eligible"].astype(bool)
    subset = df.loc[mask]
    if subset.empty:
        return []
    top_buyers = (
        subset.groupby("CustomerID")["LineTotal"]
        .sum()
        .sort_values(ascending=False)
        .head(MAX_CATEGORY_MATCHED_CUSTOMERS)
    )
    return [str(cid) for cid in top_buyers.index.tolist()]


def generate_actions(
    df: pd.DataFrame,
    forecasts: List[Dict[str, Any]],
    rfm_result: Dict[str, Any],
) -> Dict[str, Any]:
    """Build a single unified action list sorted descending by estimated_value_inr."""
    raw_actions: List[Dict[str, Any]] = []

    # 1. Reorder actions: predicted 30-day demand > current stock
    for p in forecasts:
        if p["predicted_demand"] > p["current_stock"] and _is_valid_value(p["estimated_stockout_loss_inr"]):
            shortage = int(p["shortage_units"])
            loss_val = round(float(p["estimated_stockout_loss_inr"]), 2)
            days_txt = (
                f"~{p['days_until_stockout']:.0f} days"
                if p.get("days_until_stockout") is not None
                else "soon"
            )
            raw_actions.append(
                {
                    "id": f"reorder-{p['stock_code']}",
                    "category": "Reorder",
                    "title": f"Reorder {p['product_name']}",
                    "reason": (
                        f"Predicted 30-day demand ({p['predicted_demand']} units) exceeds current stock "
                        f"({p['current_stock']} units). Reorder {shortage} units to avoid running out in {days_txt}."
                    ),
                    "estimated_value_inr": loss_val,
                    "details": {
                        "stock_code": p["stock_code"],
                        "product_name": p["product_name"],
                        "category": p["category"],
                        "predicted_demand": int(p["predicted_demand"]),
                        "current_stock": int(p["current_stock"]),
                        "shortage_units": shortage,
                        "unit_price_inr": float(p["unit_price_inr"]),
                        "days_until_stockout": p.get("days_until_stockout"),
                        "status": p["status"],
                        "formula": f"{shortage} shortage units × ₹{p['unit_price_inr']:.2f}/unit = ₹{loss_val:,.2f} estimated potential lost revenue",
                        "target_products": [p["stock_code"]],
                        "target_customers": [],
                    },
                }
            )

    # 2. Win-Back actions: high-value At-Risk customers inactive >= 60 days
    if rfm_result.get("available") and rfm_result.get("customers"):
        customers = rfm_result["customers"]
        at_risk = [
            c for c in customers
            if c["segment"] == "At-Risk Customers" and int(c["recency"]) >= WINBACK_MIN_INACTIVE_DAYS
        ]
        if at_risk:
            monetary_values = [float(c["monetary"]) for c in at_risk]
            median_monetary = float(np.median(monetary_values)) if len(monetary_values) >= 4 else 0.0
            high_value_at_risk = [
                c for c in at_risk if float(c["monetary"]) >= median_monetary
            ]
            high_value_at_risk.sort(key=lambda c: float(c["avg_order_value"]), reverse=True)
            for c in high_value_at_risk[:MAX_WINBACK_ACTIONS]:
                aov = round(float(c["avg_order_value"]), 2)
                if not _is_valid_value(aov):
                    continue
                raw_actions.append(
                    {
                        "id": f"winback-{c['customer_id']}",
                        "category": "Win-Back",
                        "title": f"Win Back {c['customer_id']}",
                        "reason": (
                            f"Valuable At-Risk customer inactive for {c['recency']} days with "
                            f"{c['frequency']} past orders and ₹{c['monetary']:,.0f} total spend. "
                            f"A targeted offer can help recover their typical basket."
                        ),
                        "estimated_value_inr": aov,
                        "details": {
                            "customer_id": c["customer_id"],
                            "segment": c["segment"],
                            "recency_days": int(c["recency"]),
                            "frequency": int(c["frequency"]),
                            "historical_monetary_inr": float(c["monetary"]),
                            "avg_order_value_inr": aov,
                            "rfm_score": c["rfm_score"],
                            "formula": f"₹{c['monetary']:,.2f} total spend ÷ {c['frequency']} orders = ₹{aov:,.2f} estimated average order value",
                            "target_products": [],
                            "target_customers": [c["customer_id"]],
                        },
                    }
                )

    # 3. Slow-Moving Offer actions: high-stock, low-velocity products matched by Category buyers
    for p in forecasts:
        if p["status"] == "Slow-Moving" and int(p["current_stock"]) > 0:
            recoverable_val = round(float(p["current_stock"]) * float(p["unit_price_inr"]), 2)
            if not _is_valid_value(recoverable_val):
                continue
            matched_customers = _match_customers_by_category(df, p["category"])
            match_txt = (
                f"Matched with {len(matched_customers)} customers who previously bought from {p['category']}."
                if matched_customers
                else f"No identifiable past {p['category']} buyers found in this dataset; consider an in-store bundle offer."
            )
            raw_actions.append(
                {
                    "id": f"slow-{p['stock_code']}",
                    "category": "Slow-Moving Offer",
                    "title": f"Promote {p['product_name']}",
                    "reason": (
                        f"High stock ({p['current_stock']} units) relative to predicted 30-day demand "
                        f"({p['predicted_demand']} units). {match_txt}"
                    ),
                    "estimated_value_inr": recoverable_val,
                    "details": {
                        "stock_code": p["stock_code"],
                        "product_name": p["product_name"],
                        "category": p["category"],
                        "current_stock": int(p["current_stock"]),
                        "predicted_demand": int(p["predicted_demand"]),
                        "unit_price_inr": float(p["unit_price_inr"]),
                        "days_until_stockout": p.get("days_until_stockout"),
                        "matched_customer_ids": matched_customers,
                        "matched_customer_count": len(matched_customers),
                        "formula": f"{p['current_stock']} stock units × ₹{p['unit_price_inr']:.2f}/unit = ₹{recoverable_val:,.2f} recoverable stock value",
                        "target_products": [p["stock_code"]],
                        "target_customers": matched_customers,
                    },
                }
            )

    # Sort descending by estimated_value_inr and assign unified ranks
    raw_actions.sort(key=lambda a: float(a["estimated_value_inr"]), reverse=True)
    ranked_actions: List[Dict[str, Any]] = []
    for idx, act in enumerate(raw_actions, start=1):
        ranked_actions.append(
            {
                "id": act["id"],
                "rank": idx,
                "category": act["category"],
                "title": act["title"],
                "reason": act["reason"],
                "estimated_value_inr": round(float(act["estimated_value_inr"]), 2),
                "details": act["details"],
            }
        )

    counts = {cat: 0 for cat in ACTION_CATEGORIES}
    for act in ranked_actions:
        counts[act["category"]] = counts.get(act["category"], 0) + 1

    total_opportunity = round(sum(float(a["estimated_value_inr"]) for a in ranked_actions), 2)

    return {
        "actions": ranked_actions,
        "total_actions": len(ranked_actions),
        "total_opportunity_inr": total_opportunity,
        "counts_by_category": counts,
    }
