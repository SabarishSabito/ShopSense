"""Automated tests for demo dataset generation, data_loader, and dataset API endpoints."""

from __future__ import annotations

import io
import json

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.data_loader import clean_sales_data
from app.services.demo_data import REQUIRED_COLUMNS, generate_demo_sales


def _base_df() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "InvoiceNo": "INV-1",
                "StockCode": "RIC-001",
                "ProductName": "Basmati Rice 5kg",
                "Category": "Grains & Rice",
                "Quantity": 2,
                "InvoiceDate": "2026-06-10",
                "UnitPrice": 500.0,
                "CustomerID": "CUST-1",
                "CurrentStock": 25,
            },
            {
                "InvoiceNo": "INV-2",
                "StockCode": "OIL-001",
                "ProductName": "Sunflower Oil 1L",
                "Category": "Cooking Oil",
                "Quantity": 3,
                "InvoiceDate": "2026-06-12",
                "UnitPrice": 150.0,
                "CustomerID": "CUST-2",
                "CurrentStock": 40,
            },
        ]
    )


def test_duplicate_removal():
    df = pd.concat([_base_df(), _base_df().iloc[[0]]], ignore_index=True)
    cleaned, summary = clean_sales_data(df)
    assert len(cleaned) == 2
    assert summary["duplicates_removed"] == 1
    assert summary["rows_received"] == 3
    assert summary["rows_remaining"] == 2


def test_negative_returns_filtered():
    df = _base_df()
    ret = pd.DataFrame(
        [
            {
                "InvoiceNo": "C-INV-3",
                "StockCode": "RIC-001",
                "ProductName": "Basmati Rice 5kg",
                "Category": "Grains & Rice",
                "Quantity": -2,
                "InvoiceDate": "2026-06-13",
                "UnitPrice": 500.0,
                "CustomerID": "CUST-1",
                "CurrentStock": 25,
            }
        ]
    )
    cleaned, summary = clean_sales_data(pd.concat([df, ret], ignore_index=True))
    assert len(cleaned) == 2
    assert (cleaned["Quantity"] > 0).all()
    assert summary["returns_filtered"] == 1


def test_missing_customer_id_retained_and_flagged():
    df = _base_df()
    df.loc[1, "CustomerID"] = None
    cleaned, summary = clean_sales_data(df)
    assert len(cleaned) == 2
    assert summary["missing_customer_ids_retained"] == 1
    assert summary["has_customer_id_column"] is True
    assert bool(cleaned.loc[cleaned["InvoiceNo"] == "INV-1", "rfm_eligible"].iloc[0]) is True
    assert bool(cleaned.loc[cleaned["InvoiceNo"] == "INV-2", "rfm_eligible"].iloc[0]) is False


def test_missing_customer_id_column_handled_safely():
    df = _base_df().drop(columns=["CustomerID"])
    cleaned, summary = clean_sales_data(df)
    assert len(cleaned) == 2
    assert summary["has_customer_id_column"] is False
    assert summary["missing_customer_ids_retained"] == 2
    assert not cleaned["rfm_eligible"].any()


def test_gbp_to_inr_conversion_and_no_double_convert():
    df = _base_df()
    df["UnitPrice"] = [10.0, 2.0]
    cleaned_gbp, summary_gbp = clean_sales_data(df, currency="GBP", gbp_to_inr=105.0)
    assert cleaned_gbp["UnitPrice"].tolist() == [1050.0, 210.0]
    assert summary_gbp["currency_converted"] is True
    assert summary_gbp["gbp_to_inr"] == 105.0

    # Custom rate
    cleaned_custom, _ = clean_sales_data(df, currency="GBP", gbp_to_inr=110.0)
    assert cleaned_custom["UnitPrice"].tolist() == [1100.0, 220.0]

    # INR stays untouched
    cleaned_inr, summary_inr = clean_sales_data(df, currency="INR", gbp_to_inr=105.0)
    assert cleaned_inr["UnitPrice"].tolist() == [10.0, 2.0]
    assert summary_inr["currency_converted"] is False


def test_unsupported_currency_rejected():
    with pytest.raises(ValueError, match="Unsupported currency"):
        clean_sales_data(_base_df(), currency="USD")


def test_stock_simulation_when_absent_and_preserved_when_present():
    df_no_stock = _base_df().drop(columns=["CurrentStock"])
    cleaned_sim, summary_sim = clean_sales_data(df_no_stock)
    assert "CurrentStock" in cleaned_sim.columns
    assert (cleaned_sim["CurrentStock"] > 0).all()
    assert summary_sim["is_stock_simulated"] is True

    df_with_stock = _base_df()
    cleaned_real, summary_real = clean_sales_data(df_with_stock)
    assert summary_real["is_stock_simulated"] is False
    assert set(cleaned_real["CurrentStock"].tolist()) == {25, 40}


def test_zero_and_invalid_price_removed():
    df = _base_df()
    bad = pd.DataFrame(
        [
            {
                "InvoiceNo": "INV-Z",
                "StockCode": "TEA-001",
                "ProductName": "Tea 500g",
                "Category": "Beverages",
                "Quantity": 1,
                "InvoiceDate": "2026-06-14",
                "UnitPrice": 0.0,
                "CustomerID": "CUST-3",
                "CurrentStock": 10,
            },
            {
                "InvoiceNo": "INV-B",
                "StockCode": "TEA-001",
                "ProductName": "Tea 500g",
                "Category": "Beverages",
                "Quantity": 1,
                "InvoiceDate": "2026-06-15",
                "UnitPrice": "invalid",
                "CustomerID": "CUST-3",
                "CurrentStock": 10,
            },
        ]
    )
    cleaned, summary = clean_sales_data(pd.concat([df, bad], ignore_index=True))
    assert len(cleaned) == 2
    assert summary["zero_price_removed"] == 1
    assert summary["invalid_price_removed"] == 1


def test_column_mapping_works():
    raw = pd.DataFrame(
        [
            {
                "bill_no": "B-1",
                "item_name": "Basmati Rice",
                "qty": 4,
                "bill_date": "2026-06-01",
                "rate": 120.0,
            }
        ]
    )
    cmap = {
        "bill_no": "InvoiceNo",
        "item_name": "ProductName",
        "qty": "Quantity",
        "bill_date": "InvoiceDate",
        "rate": "UnitPrice",
    }
    cleaned, summary = clean_sales_data(raw, column_map=cmap)
    assert len(cleaned) == 1
    assert summary["is_stock_simulated"] is True
    assert summary["has_customer_id_column"] is False
    assert "StockCode" in cleaned.columns
    assert "Category" in cleaned.columns


def test_small_dataset_flag_boundary():
    rows_19 = pd.concat([_base_df().iloc[[0]]] * 19, ignore_index=True)
    rows_19["InvoiceNo"] = [f"INV-{i}" for i in range(19)]
    _, summary_19 = clean_sales_data(rows_19)
    assert summary_19["is_limited_history"] is True

    rows_20 = pd.concat([_base_df().iloc[[0]]] * 20, ignore_index=True)
    rows_20["InvoiceNo"] = [f"INV-{i}" for i in range(20)]
    _, summary_20 = clean_sales_data(rows_20)
    assert summary_20["is_limited_history"] is False


def test_demo_data_generator(tmp_path):
    csv_path = tmp_path / "demo_sales.csv"
    df = generate_demo_sales(output_path=csv_path, target_rows=5000, seed=42)
    assert csv_path.exists()
    assert list(df.columns) == REQUIRED_COLUMNS
    assert 4800 <= len(df) <= 5200
    assert df["CustomerID"].isna().sum() > 0
    assert (df["Quantity"] < 0).sum() > 0
    assert (df["UnitPrice"] == 0).sum() > 0
    assert df.duplicated().sum() > 0

    cleaned, summary = clean_sales_data(df)
    assert summary["duplicates_removed"] > 0
    assert summary["returns_filtered"] > 0
    assert summary["zero_price_removed"] > 0
    assert summary["missing_customer_ids_retained"] > 0
    assert summary["is_stock_simulated"] is False
    assert len(cleaned) > 4400


def test_health_endpoint():
    with TestClient(app) as client:
        resp = client.get("/api/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["dataset_ready"] is True
        assert data["rows_active"] > 4000


def _admin_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"username": "Admin", "password": "Password"})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['token']}"}


def test_upload_endpoint_and_reset_demo():
    csv_buf = io.StringIO()
    df = pd.DataFrame(
        [
            {
                "InvoiceNo": "UP-1",
                "StockCode": "SKU-1",
                "ProductName": "Test Tea",
                "Category": "Beverages",
                "Quantity": 2,
                "InvoiceDate": "2026-08-01",
                "UnitPrice": 5.0,
                "CustomerID": "C-10",
            },
            {
                "InvoiceNo": "UP-1",
                "StockCode": "SKU-1",
                "ProductName": "Test Tea",
                "Category": "Beverages",
                "Quantity": 2,
                "InvoiceDate": "2026-08-01",
                "UnitPrice": 5.0,
                "CustomerID": "C-10",
            },
            {
                "InvoiceNo": "UP-2",
                "StockCode": "SKU-2",
                "ProductName": "Test Rice",
                "Category": "Grains",
                "Quantity": -1,
                "InvoiceDate": "2026-08-02",
                "UnitPrice": 8.0,
                "CustomerID": "C-11",
            },
        ]
    )
    df.to_csv(csv_buf, index=False)

    with TestClient(app) as client:
        headers = _admin_headers(client)
        resp = client.post(
            "/api/dataset/upload",
            files={"file": ("sample.csv", csv_buf.getvalue().encode("utf-8"), "text/csv")},
            data={"currency": "GBP", "gbp_to_inr": "105.0"},
            headers=headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_demo"] is False
        assert data["is_stock_simulated"] is True
        assert data["cleaning_summary"]["duplicates_removed"] == 1
        assert data["cleaning_summary"]["returns_filtered"] == 1
        assert data["cleaning_summary"]["currency_converted"] is True
        assert data["cleaning_summary"]["rows_remaining"] == 1

        # Restore demo dataset cleanly
        reset_resp = client.post("/api/dataset/reset-demo", headers=headers)
        assert reset_resp.status_code == 200
        reset_data = reset_resp.json()
        assert reset_data["is_demo"] is True
        assert reset_data["cleaning_summary"]["rows_remaining"] > 4000


def test_upload_endpoint_with_column_map_and_invalid_file():
    raw_csv = "bill,item,units,dt,cost\n101,Dal,3,2026-09-01,100\n"
    cmap = json.dumps(
        {
            "bill": "InvoiceNo",
            "item": "ProductName",
            "units": "Quantity",
            "dt": "InvoiceDate",
            "cost": "UnitPrice",
        }
    )
    with TestClient(app) as client:
        headers = _admin_headers(client)
        resp = client.post(
            "/api/dataset/upload",
            files={"file": ("mapped.csv", raw_csv.encode("utf-8"), "text/csv")},
            data={"column_map": cmap, "currency": "INR"},
            headers=headers,
        )
        assert resp.status_code == 200
        assert resp.json()["cleaning_summary"]["rows_remaining"] == 1

        bad_resp = client.post(
            "/api/dataset/upload",
            files={"file": ("notes.txt", b"hello", "text/plain")},
            headers=headers,
        )
        assert bad_resp.status_code == 400
        # Restore demo dataset for downstream tests
        client.post("/api/dataset/reset-demo", headers=headers)
