"""CSV parsing, cleaning, currency conversion, and stock simulation for ShopSense."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

CANONICAL_COLUMNS = [
    "InvoiceNo",
    "StockCode",
    "ProductName",
    "Category",
    "Quantity",
    "InvoiceDate",
    "UnitPrice",
    "CustomerID",
    "CurrentStock",
]

CORE_REQUIRED_COLUMNS = ["InvoiceNo", "Quantity", "InvoiceDate", "UnitPrice"]
SUPPORTED_CURRENCIES = {"INR", "GBP"}
DEFAULT_GBP_TO_INR = 105.0
LIMITED_HISTORY_ROW_THRESHOLD = 20


def _normalize_header(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(name).strip().lower())


def _slug_stock_code(product_name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "-", str(product_name).strip().upper()).strip("-")
    if not cleaned:
        return "ITEM-UNK"
    return cleaned[:16]


def _apply_column_map(
    df: pd.DataFrame,
    column_map: Optional[Dict[str, str]],
) -> Tuple[pd.DataFrame, Dict[str, str]]:
    """Rename columns using column_map ({source_col: canonical_col})."""
    work = df.copy()
    work.columns = [str(c).strip() for c in work.columns]
    applied_map: Dict[str, str] = {}

    if not column_map:
        return work, applied_map

    if not isinstance(column_map, dict):
        raise ValueError("column_map must be a JSON object mapping source column names to canonical column names.")

    rename_dict: Dict[str, str] = {}
    canonical_lookup = {_normalize_header(c): c for c in CANONICAL_COLUMNS}

    for src, target in column_map.items():
        if src is None or target is None:
            continue
        src_str = str(src).strip()
        target_str = str(target).strip()
        if not src_str or not target_str:
            continue
        # Resolve target to exact canonical spelling if matched case-insensitively
        norm_target = _normalize_header(target_str)
        canonical_target = canonical_lookup.get(norm_target, target_str)
        # Check aliases commonly used in UI labels
        if norm_target == "date":
            canonical_target = "InvoiceDate"
        elif norm_target == "product":
            canonical_target = "ProductName"
        elif norm_target in ("price", "rate", "unitprice"):
            canonical_target = "UnitPrice"
        elif norm_target in ("invoice", "invoiceno", "billno", "orderid"):
            canonical_target = "InvoiceNo"
        elif norm_target in ("qty", "quantity"):
            canonical_target = "Quantity"
        elif norm_target in ("customer", "customerid"):
            canonical_target = "CustomerID"
        elif norm_target in ("stock", "currentstock", "inventory"):
            canonical_target = "CurrentStock"
        elif norm_target in ("stockcode", "sku", "productid", "itemcode"):
            canonical_target = "StockCode"
        elif norm_target in ("category", "dept", "department"):
            canonical_target = "Category"

        if src_str not in work.columns:
            # Skip unmapped missing columns only if target already exists; otherwise raise clearly
            if canonical_target not in work.columns:
                raise ValueError(f"Column mapping references missing source column: '{src_str}'.")
            continue

        if canonical_target not in CANONICAL_COLUMNS:
            raise ValueError(f"Unsupported canonical target column: '{target_str}'.")

        rename_dict[src_str] = canonical_target
        applied_map[src_str] = canonical_target

    if rename_dict:
        # Check for duplicate targets
        targets = list(rename_dict.values())
        duplicates = sorted({t for t in targets if targets.count(t) > 1})
        if duplicates:
            raise ValueError(
                f"Multiple source columns mapped to the same target column(s): {', '.join(duplicates)}."
            )
        work = work.rename(columns=rename_dict)

    return work, applied_map


def _simulate_stock(df: pd.DataFrame, seed: int = 42) -> pd.Series:
    """Deterministically simulate CurrentStock per product from observed sales velocity."""
    if df.empty:
        return pd.Series(dtype=int)

    rng = np.random.default_rng(seed)
    date_span_days = max(
        1.0,
        float((df["InvoiceDate"].max() - df["InvoiceDate"].min()).days) + 1.0,
    )
    monthly_factor = 30.0 / date_span_days

    totals = df.groupby("StockCode")["Quantity"].sum().to_dict()
    stock_by_code: Dict[str, int] = {}

    for code in sorted(totals.keys()):
        est_monthly = max(1.0, float(totals[code]) * monthly_factor)
        # Create realistic mix: some low-stock, mostly healthy, a few overstocked
        bucket = rng.random()
        if bucket < 0.25:
            multiplier = float(rng.uniform(0.35, 0.78))
        elif bucket < 0.80:
            multiplier = float(rng.uniform(1.15, 2.40))
        else:
            multiplier = float(rng.uniform(3.20, 5.00))
        stock_by_code[code] = max(1, int(round(est_monthly * multiplier)))

    return df["StockCode"].map(stock_by_code).astype(int)


def clean_sales_data(
    df: pd.DataFrame,
    currency: str = "INR",
    gbp_to_inr: float = DEFAULT_GBP_TO_INR,
    column_map: Optional[Dict[str, str]] = None,
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """Clean uploaded retail sales DataFrame and return (cleaned_df, cleaning_summary).

    Parameters
    ----------
    df : pd.DataFrame
        Raw sales dataset.
    currency : str, default "INR"
        Currency of UnitPrice values in the input dataset ("INR" or "GBP").
    gbp_to_inr : float, default 105.0
        Conversion factor applied when currency == "GBP".
    column_map : dict | None, default None
        Optional mapping from source column names to canonical column names.
    """
    if not isinstance(df, pd.DataFrame):
        raise ValueError("Input data must be a pandas DataFrame.")

    currency_norm = str(currency or "INR").strip().upper()
    if currency_norm not in SUPPORTED_CURRENCIES:
        raise ValueError(
            f"Unsupported currency '{currency}'. Supported values: {', '.join(sorted(SUPPORTED_CURRENCIES))}."
        )

    try:
        fx_rate = float(gbp_to_inr)
    except (TypeError, ValueError) as exc:
        raise ValueError("gbp_to_inr must be a valid positive number.") from exc

    if not np.isfinite(fx_rate) or fx_rate <= 0:
        raise ValueError("gbp_to_inr must be greater than zero.")

    rows_received = int(len(df))
    work, applied_map = _apply_column_map(df, column_map)

    # Collapse any duplicate column names created by mapping onto an existing non-dropped column
    if work.columns.duplicated().any():
        work = work.loc[:, ~work.columns.duplicated(keep="last")].copy()

    # Validate core required columns
    missing_core = [c for c in CORE_REQUIRED_COLUMNS if c not in work.columns]
    has_product_name = "ProductName" in work.columns
    has_stock_code = "StockCode" in work.columns

    if not has_product_name and not has_stock_code:
        missing_core.append("ProductName (or StockCode)")

    if missing_core:
        raise ValueError(
            f"Missing required column(s): {', '.join(missing_core)}. "
            "Use column_map to match your CSV headers to the required fields."
        )

    derived_columns: List[str] = []
    if not has_stock_code and has_product_name:
        work["StockCode"] = work["ProductName"].fillna("Unknown Item").astype(str).map(_slug_stock_code)
        derived_columns.append("StockCode")
    if not has_product_name and has_stock_code:
        work["ProductName"] = work["StockCode"].fillna("Unknown Item").astype(str)
        derived_columns.append("ProductName")
    if "Category" not in work.columns:
        work["Category"] = "General"
        derived_columns.append("Category")

    # Standardize string columns lightly before deduplication
    for col in ("InvoiceNo", "StockCode", "ProductName", "Category"):
        work[col] = work[col].astype(str).str.strip()
    work["Category"] = work["Category"].replace({"": "General", "nan": "General", "None": "General"})
    work["ProductName"] = work["ProductName"].replace({"": "Unknown Item", "nan": "Unknown Item", "None": "Unknown Item"})

    # 1. Duplicate removal
    before_dedup = len(work)
    work = work.drop_duplicates().copy()
    duplicates_removed = int(before_dedup - len(work))

    # 2. Invalid and zero-price removal
    numeric_price = pd.to_numeric(work["UnitPrice"], errors="coerce")
    invalid_price_mask = numeric_price.isna() | ~np.isfinite(numeric_price) | (numeric_price < 0)
    zero_price_mask = ~invalid_price_mask & (numeric_price == 0)

    invalid_price_removed = int(invalid_price_mask.sum())
    zero_price_removed = int(zero_price_mask.sum())

    work["UnitPrice"] = numeric_price
    work = work.loc[~(invalid_price_mask | zero_price_mask)].copy()

    # 3. Return filtering (negative quantities and non-numeric/zero quantities)
    numeric_qty = pd.to_numeric(work["Quantity"], errors="coerce")
    return_mask = numeric_qty.notna() & (numeric_qty < 0)
    invalid_qty_mask = numeric_qty.isna() | ~np.isfinite(numeric_qty) | (numeric_qty == 0)

    returns_filtered = int(return_mask.sum())
    invalid_qty_removed = int(invalid_qty_mask.sum())

    work["Quantity"] = numeric_qty
    work = work.loc[~(return_mask | invalid_qty_mask)].copy()

    # 4. Date parsing
    parsed_dates = pd.to_datetime(work["InvoiceDate"], errors="coerce")
    invalid_date_mask = parsed_dates.isna()
    invalid_dates_removed = int(invalid_date_mask.sum())

    work["InvoiceDate"] = parsed_dates
    work = work.loc[~invalid_date_mask].copy()

    # 5. Missing CustomerID handling — RETAIN sales rows, flag RFM eligibility
    has_customer_id_column = "CustomerID" in work.columns
    if has_customer_id_column:
        cid_series = work["CustomerID"].where(work["CustomerID"].notna(), np.nan)
        cid_str = cid_series.astype(str).str.strip()
        missing_cid_mask = cid_series.isna() | cid_str.isin(["", "nan", "NaN", "None", "null", "NULL"])
        work["CustomerID"] = cid_str.where(~missing_cid_mask, None)
        # Clean trailing ".0" if pandas parsed numeric IDs as floats
        work["CustomerID"] = work["CustomerID"].apply(
            lambda v: v[:-2] if isinstance(v, str) and v.endswith(".0") and v[:-2].isdigit() else v
        )
    else:
        work["CustomerID"] = None
        missing_cid_mask = pd.Series(True, index=work.index)

    work["rfm_eligible"] = work["CustomerID"].notna()
    missing_customer_ids_retained = int((~work["rfm_eligible"]).sum())

    # 6. Currency conversion (GBP -> INR once; never double-convert INR)
    currency_converted = False
    if currency_norm == "GBP":
        work["UnitPrice"] = (work["UnitPrice"] * fx_rate).round(2)
        currency_converted = True
    else:
        work["UnitPrice"] = work["UnitPrice"].round(2)

    # 7. CurrentStock simulation when absent or completely empty
    has_genuine_stock = False
    if "CurrentStock" in work.columns:
        numeric_stock = pd.to_numeric(work["CurrentStock"], errors="coerce")
        if numeric_stock.notna().any():
            has_genuine_stock = True
            # Preserve genuine stock values; clamp negative stock entries to 0 and fill isolated NaNs
            cleaned_stock = numeric_stock.clip(lower=0)
            if cleaned_stock.isna().any():
                product_medians = cleaned_stock.groupby(work["StockCode"]).transform("median")
                cleaned_stock = cleaned_stock.fillna(product_medians).fillna(0)
            work["CurrentStock"] = cleaned_stock.round().astype(int)

    if not has_genuine_stock:
        work["CurrentStock"] = _simulate_stock(work)
        is_stock_simulated = True
    else:
        is_stock_simulated = False

    work["Quantity"] = work["Quantity"].round().astype(int)
    work["LineTotal"] = (work["Quantity"] * work["UnitPrice"]).round(2)
    work = work.sort_values(by="InvoiceDate").reset_index(drop=True)

    rows_remaining = int(len(work))
    date_min = work["InvoiceDate"].min().date().isoformat() if rows_remaining > 0 else None
    date_max = work["InvoiceDate"].max().date().isoformat() if rows_remaining > 0 else None
    unique_products = int(work["StockCode"].nunique()) if rows_remaining > 0 else 0
    unique_customers = int(work.loc[work["rfm_eligible"], "CustomerID"].nunique()) if rows_remaining > 0 else 0

    cleaning_summary: Dict[str, Any] = {
        "rows_received": rows_received,
        "rows_remaining": rows_remaining,
        "duplicates_removed": duplicates_removed,
        "zero_price_removed": zero_price_removed,
        "invalid_price_removed": invalid_price_removed,
        "invalid_qty_removed": invalid_qty_removed,
        "returns_filtered": returns_filtered,
        "invalid_dates_removed": invalid_dates_removed,
        "missing_customer_ids_retained": missing_customer_ids_retained,
        "has_customer_id_column": has_customer_id_column,
        "rfm_eligible_rows": int(work["rfm_eligible"].sum()) if rows_remaining > 0 else 0,
        "unique_customers": unique_customers,
        "unique_products": unique_products,
        "date_range_start": date_min,
        "date_range_end": date_max,
        "currency_input": currency_norm,
        "currency_output": "INR",
        "gbp_to_inr": fx_rate,
        "currency_converted": currency_converted,
        "is_stock_simulated": is_stock_simulated,
        "is_limited_history": rows_received < LIMITED_HISTORY_ROW_THRESHOLD,
        "derived_columns": derived_columns,
        "applied_column_map": applied_map,
    }

    return work, cleaning_summary
