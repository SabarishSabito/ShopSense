"""Demo sales dataset generator for ShopSense (Indian retail/grocery store)."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

DEMO_CSV_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "demo_sales.csv"

REQUIRED_COLUMNS = [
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

# (StockCode, ProductName, Category, UnitPriceINR, BaseDemandWeight, CurrentStock, QtyRange)
PRODUCT_CATALOG: List[Tuple[str, str, str, float, float, int, Tuple[int, int]]] = [
    # High-demand items (several intentionally low stock to trigger Critical/Watch Reorder alerts)
    ("RIC-001", "Basmati Rice 5kg", "Grains & Rice", 540.0, 2.8, 18, (1, 4)),
    ("OIL-001", "Sunflower Cooking Oil 1L", "Cooking Oil", 165.0, 3.1, 22, (1, 5)),
    ("TEA-001", "Assam Gold Tea 500g", "Beverages", 285.0, 2.4, 16, (1, 3)),
    ("DAL-001", "Toor Dal 1kg", "Pulses & Dal", 168.0, 2.6, 26, (1, 4)),
    ("CLD-001", "Cola Cold Drink 750ml", "Cold Drinks", 45.0, 3.0, 48, (2, 8)),
    ("BSC-001", "Parle Glucose Biscuits 250g", "Biscuits", 30.0, 3.2, 62, (2, 10)),
    ("SNK-001", "Masala Potato Chips 90g", "Snacks", 35.0, 2.7, 54, (2, 8)),
    ("SOP-001", "Herbal Bath Soap 125g", "Personal Care", 48.0, 2.3, 40, (2, 6)),
    ("ATA-001", "Whole Wheat Atta 5kg", "Grains & Rice", 245.0, 2.2, 24, (1, 3)),
    ("MIL-001", "UHT Toned Milk 1L", "Dairy", 72.0, 2.5, 34, (1, 5)),
    # Healthy-stock everyday items
    ("BSC-002", "Cream Sandwich Biscuits 150g", "Biscuits", 40.0, 1.5, 110, (1, 5)),
    ("SNK-002", "Roasted Salted Peanuts 200g", "Snacks", 68.0, 1.4, 95, (1, 4)),
    ("CLD-002", "Mango Fruit Drink 600ml", "Cold Drinks", 42.0, 1.6, 120, (1, 6)),
    ("DAL-002", "Moong Dal Yellow 1kg", "Pulses & Dal", 142.0, 1.3, 88, (1, 3)),
    ("OIL-002", "Mustard Oil 1L", "Cooking Oil", 190.0, 1.3, 76, (1, 3)),
    ("TEA-002", "Green Tea Bags 25pc", "Beverages", 175.0, 1.1, 70, (1, 3)),
    ("SUG-001", "Refined Sugar 1kg", "Staples", 52.0, 1.7, 130, (1, 5)),
    ("SLT-001", "Iodized Crystal Salt 1kg", "Staples", 28.0, 1.6, 145, (1, 5)),
    ("SOP-002", "Dishwash Bar 250g", "Household", 32.0, 1.4, 118, (2, 5)),
    ("DET-001", "Detergent Powder 1kg", "Household", 138.0, 1.2, 92, (1, 3)),
    ("COF-001", "Instant Coffee 100g", "Beverages", 295.0, 1.0, 68, (1, 2)),
    ("GHE-001", "Desi Cow Ghee 500ml", "Dairy", 345.0, 1.1, 46, (1, 2)),
    ("RIC-002", "Sona Masoori Rice 5kg", "Grains & Rice", 390.0, 1.2, 82, (1, 3)),
    ("SPG-001", "Turmeric Powder 200g", "Staples", 64.0, 1.1, 90, (1, 4)),
    # Slow-moving high-stock items (for Slow-Moving Offer actions matched by Category)
    ("SNK-003", "Imported Sea Salt Crackers 200g", "Snacks", 185.0, 0.22, 165, (1, 2)),
    ("TEA-003", "Darjeeling Reserve Leaf Tea 250g", "Beverages", 420.0, 0.18, 95, (1, 1)),
    ("OIL-003", "Extra Virgin Olive Oil 500ml", "Cooking Oil", 650.0, 0.15, 78, (1, 1)),
    ("BSC-003", "Oats & Honey Digestive Tin 400g", "Biscuits", 230.0, 0.20, 120, (1, 2)),
    ("SOP-003", "Aloe Vera Luxury Body Wash 500ml", "Personal Care", 320.0, 0.18, 84, (1, 1)),
    ("CLD-003", "Sparkling Ginger Ale 6x250ml", "Cold Drinks", 260.0, 0.17, 92, (1, 1)),
]


def _build_customer_profiles(rng: np.random.Generator, total_customers: int = 180) -> List[Dict]:
    """Create VIP, Regular, and At-Risk customer profiles spanning 12 months."""
    profiles: List[Dict] = []
    for idx in range(1, total_customers + 1):
        cid = f"CUST-{1000 + idx}"
        if idx <= 32:
            # VIP Customers: frequent, active recently, larger baskets
            tier = "VIP"
            weight = 3.0
            last_day_offset = int(rng.integers(0, 30))
        elif idx <= 118:
            # Regular Customers: moderate frequency, active in last ~75 days
            tier = "Regular"
            weight = 1.4
            last_day_offset = int(rng.integers(10, 80))
        else:
            # At-Risk Customers: inactive for 70-260 days (good for Win-Back recommendations)
            tier = "At-Risk"
            weight = 1.1 if idx <= 145 else 0.7
            last_day_offset = int(rng.integers(70, 260))
        profiles.append(
            {
                "customer_id": cid,
                "tier": tier,
                "weight": weight,
                "last_day_offset": last_day_offset,
            }
        )
    return profiles


def generate_demo_sales(
    output_path: Path | str = DEMO_CSV_PATH,
    target_rows: int = 5000,
    seed: int = 42,
    end_date: date | None = None,
) -> pd.DataFrame:
    """Generate ~5,000 realistic Indian retail billing records across 12 months with ~5% noise.

    Noise injected (~5% total):
      - Missing CustomerID (~2.0%)
      - Duplicate transaction rows (~1.0%)
      - Negative quantity return rows (~1.0%)
      - Zero unit-price rows (~1.0%)
    """
    rng = np.random.default_rng(seed)
    final_day = end_date or date(2026, 12, 20)
    start_day = final_day - timedelta(days=364)

    profiles = _build_customer_profiles(rng, total_customers=180)
    product_weights = np.array([p[4] for p in PRODUCT_CATALOG], dtype=float)
    product_probs = product_weights / product_weights.sum()

    # Reserve ~5% noise slots added on top or converted inside target_rows
    base_clean_target = int(target_rows * 0.96)
    records: List[Dict] = []
    invoice_counter = 10001

    # Mild seasonality (higher during festive Oct-Nov and summer Mar-May for cold drinks)
    month_seasonality = {
        1: 0.95, 2: 0.92, 3: 1.05, 4: 1.08, 5: 1.12, 6: 1.00,
        7: 0.96, 8: 0.98, 9: 1.04, 10: 1.24, 11: 1.22, 12: 1.10,
    }

    profile_weights = np.array([p["weight"] for p in profiles], dtype=float)
    profile_probs = profile_weights / profile_weights.sum()

    # Pre-generate invoice buckets until we reach base_clean_target
    while len(records) < base_clean_target:
        prof = profiles[int(rng.choice(len(profiles), p=profile_probs))]
        max_days_ago = 364
        min_days_ago = prof["last_day_offset"]
        if min_days_ago >= max_days_ago:
            days_ago = max_days_ago
        else:
            # Slightly skew recent dates upward so 6m shows realistic growth
            u = rng.beta(1.0, 1.35)
            days_ago = int(min_days_ago + u * (max_days_ago - min_days_ago))

        inv_date = final_day - timedelta(days=days_ago)
        # Apply mild probabilistic acceptance for month seasonality
        if rng.random() > month_seasonality[inv_date.month] / 1.25:
            continue

        invoice_no = f"INV-{invoice_counter}"
        invoice_counter += 1

        if prof["tier"] == "VIP":
            line_count = int(rng.integers(2, 6))
        elif prof["tier"] == "Regular":
            line_count = int(rng.integers(1, 5))
        else:
            line_count = int(rng.integers(2, 4))

        chosen_indices = rng.choice(
            len(PRODUCT_CATALOG),
            size=min(line_count, len(PRODUCT_CATALOG)),
            replace=False,
            p=product_probs,
        )

        # Pick hour for realistic billing timestamp
        hour = int(rng.integers(9, 22))
        minute = int(rng.integers(0, 60))
        inv_timestamp = f"{inv_date.isoformat()} {hour:02d}:{minute:02d}:00"

        for pidx in chosen_indices:
            stock_code, prod_name, category, base_price, _, stock_qty, (qlo, qhi) = PRODUCT_CATALOG[int(pidx)]
            qty = int(rng.integers(qlo, qhi + 1))
            if prof["tier"] == "VIP":
                qty = int(min(qty + rng.integers(0, 3), 12))
            elif category == "Cold Drinks" and inv_date.month in (4, 5, 6):
                qty += 1

            # Slight price drift (+/- 2%) representing MRP/discount variations
            price_multiplier = float(rng.uniform(0.98, 1.02))
            unit_price = round(base_price * price_multiplier, 2)

            records.append(
                {
                    "InvoiceNo": invoice_no,
                    "StockCode": stock_code,
                    "ProductName": prod_name,
                    "Category": category,
                    "Quantity": qty,
                    "InvoiceDate": inv_timestamp,
                    "UnitPrice": unit_price,
                    "CustomerID": prof["customer_id"],
                    "CurrentStock": stock_qty,
                }
            )
            if len(records) >= base_clean_target:
                break

    df = pd.DataFrame(records, columns=REQUIRED_COLUMNS)
    n_base = len(df)

    # 1. Missing CustomerID (~2.0% of base rows)
    missing_cid_count = max(1, int(round(target_rows * 0.02)))
    missing_idx = rng.choice(n_base, size=missing_cid_count, replace=False)
    df.loc[missing_idx, "CustomerID"] = np.nan

    # 2. Zero UnitPrice (~1.0% of base rows, disjoint from missing_idx)
    remaining_idx = np.setdiff1d(np.arange(n_base), missing_idx)
    zero_price_count = max(1, int(round(target_rows * 0.01)))
    zero_idx = rng.choice(remaining_idx, size=zero_price_count, replace=False)
    df.loc[zero_idx, "UnitPrice"] = 0.0

    # 3. Negative Quantity returns (~1.0% of base rows, disjoint)
    remaining_idx = np.setdiff1d(remaining_idx, zero_idx)
    return_count = max(1, int(round(target_rows * 0.01)))
    ret_idx = rng.choice(remaining_idx, size=return_count, replace=False)
    df.loc[ret_idx, "Quantity"] = -df.loc[ret_idx, "Quantity"].abs()
    df.loc[ret_idx, "InvoiceNo"] = df.loc[ret_idx, "InvoiceNo"].apply(lambda x: f"C-{x}")

    # 4. Duplicate transaction rows (~1.0% of target_rows appended as exact dupes)
    valid_pool = np.setdiff1d(remaining_idx, ret_idx)
    dup_count = max(1, int(target_rows - n_base))
    dup_idx = rng.choice(valid_pool, size=min(dup_count, len(valid_pool)), replace=False)
    dupes = df.iloc[dup_idx].copy()

    df = pd.concat([df, dupes], ignore_index=True)

    # Sort mostly by date to resemble chronological billing logs while keeping exact duplicates intact
    df = df.sort_values(by=["InvoiceDate", "InvoiceNo", "StockCode"], kind="mergesort").reset_index(drop=True)

    out_path = Path(output_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_path, index=False)
    return df


if __name__ == "__main__":
    generated = generate_demo_sales()
    print(f"Generated {len(generated)} rows at {DEMO_CSV_PATH}")
