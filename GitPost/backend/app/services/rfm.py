"""Customer RFM scoring and optional K-Means segmentation service."""

from __future__ import annotations

import math
from typing import Any, Dict, List

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

SEGMENT_ORDER = ["VIP Customers", "Regular Customers", "At-Risk Customers"]
UNAVAILABLE_NO_CUSTOMER_ID = (
    "Customer segmentation is unavailable because this dataset does not contain "
    "CustomerID information. Sales and product analytics are still available."
)


def _safe_quantile_score(series: pd.Series, ascending: bool = True) -> pd.Series:
    """Assign 1-5 quantile scores safely even when values contain ties or few unique items."""
    n = len(series)
    if n == 0:
        return pd.Series(dtype=int)
    if series.nunique(dropna=True) <= 1:
        return pd.Series(3, index=series.index, dtype=int)

    # Use rank(method='first') so duplicate bin edges never crash pd.qcut
    ranked = series.rank(method="first", ascending=True)
    n_bins = min(5, n)
    try:
        bins = pd.qcut(ranked, q=n_bins, labels=False)
    except ValueError:
        return pd.Series(3, index=series.index, dtype=int)

    # Scale into 1..5 range even when fewer than 5 customers exist
    if n_bins < 5:
        scaled = np.rint(1.0 + (bins.to_numpy(dtype=float) / max(1, n_bins - 1)) * 4.0).astype(int)
        scores = pd.Series(scaled, index=series.index, dtype=int)
    else:
        scores = (bins.astype(int) + 1)

    if not ascending:
        scores = 6 - scores
    return scores.clip(1, 5).astype(int)


def _assign_rule_segment(row: pd.Series) -> str:
    r_score = int(row["r_score"])
    f_score = int(row["f_score"])
    m_score = int(row["m_score"])
    recency = int(row["recency"])

    if r_score >= 4 and (f_score + m_score) >= 7:
        return "VIP Customers"
    if r_score <= 2 or recency >= 60:
        return "At-Risk Customers"
    return "Regular Customers"


def _apply_kmeans_segments(rfm_df: pd.DataFrame) -> tuple[pd.Series, bool, str | None]:
    """Run K-Means (k=3) on scaled RFM metrics and map clusters to required segment labels."""
    features = rfm_df[["recency", "frequency", "monetary"]].to_numpy(dtype=float)
    unique_rows = np.unique(features, axis=0)
    if len(rfm_df) < 3 or len(unique_rows) < 3:
        return (
            rfm_df.apply(_assign_rule_segment, axis=1),
            False,
            "K-Means requires at least 3 distinct customers; showing Quantile RFM segments instead.",
        )

    scaler = StandardScaler()
    scaled = scaler.fit_transform(features)
    km = KMeans(n_clusters=3, random_state=42, n_init=10)
    labels = km.fit_predict(scaled)

    # Rank clusters by composite health: high frequency + monetary, low recency
    cluster_scores: Dict[int, float] = {}
    for cid in range(3):
        mask = labels == cid
        if not mask.any():
            cluster_scores[cid] = -1e9
            continue
        mean_r = float(scaled[mask, 0].mean())
        mean_f = float(scaled[mask, 1].mean())
        mean_m = float(scaled[mask, 2].mean())
        cluster_scores[cid] = mean_f + mean_m - mean_r

    ordered_clusters = sorted(cluster_scores.keys(), key=lambda c: cluster_scores[c], reverse=True)
    label_map = {
        ordered_clusters[0]: "VIP Customers",
        ordered_clusters[1]: "Regular Customers",
        ordered_clusters[2]: "At-Risk Customers",
    }
    mapped = pd.Series([label_map[int(lbl)] for lbl in labels], index=rfm_df.index)
    return mapped, True, None


def _empty_segment_summary() -> List[Dict[str, Any]]:
    return [{"segment": seg, "count": 0, "percentage": 0.0} for seg in SEGMENT_ORDER]


def compute_rfm(
    df: pd.DataFrame,
    use_kmeans: bool = False,
    has_customer_id_column: bool = True,
) -> Dict[str, Any]:
    """Compute customer RFM metrics, 1-5 scores, and VIP/Regular/At-Risk segments."""
    if df.empty:
        return {
            "available": False,
            "unavailable_reason": UNAVAILABLE_NO_CUSTOMER_ID if not has_customer_id_column else "No valid customer transactions available for RFM analysis.",
            "use_kmeans_requested": bool(use_kmeans),
            "kmeans_applied": False,
            "clustering_note": None,
            "reference_date": None,
            "total_customers": 0,
            "missing_customer_ids_excluded": 0,
            "segment_summary": _empty_segment_summary(),
            "scatter_points": [],
            "customers": [],
        }

    if "rfm_eligible" in df.columns:
        eligible_mask = df["rfm_eligible"].astype(bool) & df["CustomerID"].notna()
    else:
        eligible_mask = df["CustomerID"].notna()

    missing_excluded = int((~eligible_mask).sum())
    eligible_df = df.loc[eligible_mask].copy()

    if eligible_df.empty or not has_customer_id_column:
        return {
            "available": False,
            "unavailable_reason": UNAVAILABLE_NO_CUSTOMER_ID,
            "use_kmeans_requested": bool(use_kmeans),
            "kmeans_applied": False,
            "clustering_note": None,
            "reference_date": None,
            "total_customers": 0,
            "missing_customer_ids_excluded": missing_excluded,
            "segment_summary": _empty_segment_summary(),
            "scatter_points": [],
            "customers": [],
        }

    eligible_df["InvoiceDate"] = pd.to_datetime(eligible_df["InvoiceDate"])
    ref_date = eligible_df["InvoiceDate"].max().normalize() + pd.Timedelta(days=1)

    rfm = (
        eligible_df.groupby("CustomerID", as_index=False)
        .agg(
            last_purchase=("InvoiceDate", "max"),
            frequency=("InvoiceNo", "nunique"),
            monetary=("LineTotal", "sum"),
        )
        .rename(columns={"CustomerID": "customer_id"})
    )

    rfm["recency"] = (ref_date - rfm["last_purchase"].dt.normalize()).dt.days.clip(lower=0).astype(int)
    rfm["frequency"] = rfm["frequency"].astype(int).clip(lower=1)
    rfm["monetary"] = rfm["monetary"].astype(float).round(2)
    rfm["avg_order_value"] = (rfm["monetary"] / rfm["frequency"]).round(2)

    # Reverse recency scoring: fewer days since last purchase -> higher score (5)
    rfm["r_score"] = _safe_quantile_score(rfm["recency"], ascending=False)
    rfm["f_score"] = _safe_quantile_score(rfm["frequency"], ascending=True)
    rfm["m_score"] = _safe_quantile_score(rfm["monetary"], ascending=True)
    rfm["rfm_score"] = (
        rfm["r_score"].astype(str) + rfm["f_score"].astype(str) + rfm["m_score"].astype(str)
    )

    kmeans_applied = False
    clustering_note: str | None = None
    if use_kmeans:
        rfm["segment"], kmeans_applied, clustering_note = _apply_kmeans_segments(rfm)
    else:
        rfm["segment"] = rfm.apply(_assign_rule_segment, axis=1)

    total_customers = int(len(rfm))
    counts = rfm["segment"].value_counts().to_dict()
    segment_summary = [
        {
            "segment": seg,
            "count": int(counts.get(seg, 0)),
            "percentage": round((int(counts.get(seg, 0)) / total_customers) * 100.0, 1)
            if total_customers > 0
            else 0.0,
        }
        for seg in SEGMENT_ORDER
    ]

    rfm = rfm.sort_values(by=["monetary", "frequency"], ascending=[False, False]).reset_index(drop=True)

    customers: List[Dict[str, Any]] = []
    scatter_points: List[Dict[str, Any]] = []
    for row in rfm.itertuples(index=False):
        mon = float(row.monetary) if math.isfinite(float(row.monetary)) else 0.0
        aov = float(row.avg_order_value) if math.isfinite(float(row.avg_order_value)) else 0.0
        customers.append(
            {
                "customer_id": str(row.customer_id),
                "recency": int(row.recency),
                "frequency": int(row.frequency),
                "monetary": round(mon, 2),
                "r_score": int(row.r_score),
                "f_score": int(row.f_score),
                "m_score": int(row.m_score),
                "rfm_score": str(row.rfm_score),
                "segment": str(row.segment),
                "avg_order_value": round(aov, 2),
            }
        )
        scatter_points.append(
            {
                "customer_id": str(row.customer_id),
                "recency": int(row.recency),
                "frequency": int(row.frequency),
                "monetary": round(mon, 2),
                "segment": str(row.segment),
            }
        )

    return {
        "available": True,
        "unavailable_reason": None,
        "use_kmeans_requested": bool(use_kmeans),
        "kmeans_applied": kmeans_applied,
        "clustering_note": clustering_note,
        "reference_date": ref_date.date().isoformat(),
        "total_customers": total_customers,
        "missing_customer_ids_excluded": missing_excluded,
        "segment_summary": segment_summary,
        "scatter_points": scatter_points,
        "customers": customers,
    }
