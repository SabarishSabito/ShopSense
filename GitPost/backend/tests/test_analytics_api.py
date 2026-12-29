"""Automated tests for forecasting, RFM, unified actions, schemas, and analytics API routes."""

from __future__ import annotations

import io
import math

import pandas as pd
from fastapi.testclient import TestClient

from app.main import app
from app.services.forecasting import LIMITED_HISTORY_WARNING, generate_product_forecasts
from app.services.rfm import SEGMENT_ORDER, compute_rfm

VALID_STATUSES = {"Critical", "Watch", "Healthy", "Slow-Moving"}
VALID_ACTION_CATEGORIES = {"Reorder", "Win-Back", "Slow-Moving Offer"}


def _admin_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"username": "Admin", "password": "Password"})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['token']}"}


def _assert_no_nan_or_inf(obj):
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float found: {obj}"
    elif isinstance(obj, dict):
        for v in obj.values():
            _assert_no_nan_or_inf(v)
    elif isinstance(obj, list):
        for item in obj:
            _assert_no_nan_or_inf(item)


def test_dashboard_endpoint_monthly_and_weekly_and_daily():
    with TestClient(app) as client:
        headers = _admin_headers(client)
        for gran in ("monthly", "weekly", "daily"):
            resp = client.get(f"/api/dashboard?range=6m&granularity={gran}", headers=headers)
            assert resp.status_code == 200
            data = resp.json()
            _assert_no_nan_or_inf(data)
            assert data["range"] == "6m"
            assert data["granularity"] == gran
            assert data["kpis"]["total_revenue_inr"]["value"] > 0
            assert data["kpis"]["total_orders"]["value"] > 0
            assert data["kpis"]["active_customers"]["value"] > 0
            assert "delta_pct" in data["kpis"]["total_revenue_inr"]
            assert len(data["sales_trend"]) > 0
            assert 2 <= len(data["key_insights"]) <= 3
            assert len(data["forecast_bars"]) <= 6
            assert {s["segment"] for s in data["rfm_summary"]} == set(SEGMENT_ORDER)
            assert len(data["recommended_actions"]) <= 3
            assert len(data["quick_summary"]) == 3
            assert data["is_demo"] is True
            assert "cleaning_summary" in data

        # Invalid query parameter
        assert client.get("/api/dashboard?range=99y", headers=headers).status_code == 400
        assert client.get("/api/dashboard?granularity=hourly", headers=headers).status_code == 400


def test_forecast_endpoints():
    with TestClient(app) as client:
        headers = _admin_headers(client)
        resp = client.get("/api/forecast", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        _assert_no_nan_or_inf(data)
        assert data["total_products"] > 0
        for p in data["products"]:
            assert p["status"] in VALID_STATUSES
            assert p["current_stock"] >= 0
            assert p["predicted_demand"] >= 0
            assert p["shortage_units"] >= 0
            assert p["estimated_stockout_loss_inr"] >= 0

        code = data["products"][0]["stock_code"]
        detail_resp = client.get(f"/api/forecast/{code}", headers=headers)
        assert detail_resp.status_code == 200
        detail = detail_resp.json()
        _assert_no_nan_or_inf(detail)
        assert detail["product"]["stock_code"] == code
        assert len(detail["historical_series"]) > 0
        assert len(detail["forecast_series"]) > 0
        assert all(pt["is_forecast"] is True for pt in detail["forecast_series"])

        # Unknown stock code
        assert client.get("/api/forecast/DOES-NOT-EXIST-999", headers=headers).status_code == 404


def test_rfm_endpoint_quantile_and_kmeans():
    with TestClient(app) as client:
        headers = _admin_headers(client)
        resp = client.get("/api/rfm?use_kmeans=false", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        _assert_no_nan_or_inf(data)
        assert data["available"] is True
        assert data["kmeans_applied"] is False
        assert data["total_customers"] > 0
        assert {s["segment"] for s in data["segment_summary"]} == set(SEGMENT_ORDER)
        assert len(data["customers"]) == data["total_customers"]
        assert len(data["scatter_points"]) == data["total_customers"]
        for c in data["customers"]:
            assert 1 <= c["r_score"] <= 5
            assert 1 <= c["f_score"] <= 5
            assert 1 <= c["m_score"] <= 5
            assert c["segment"] in SEGMENT_ORDER
            assert c["customer_id"] not in ("", "None", "nan")

        km_resp = client.get("/api/rfm?use_kmeans=true", headers=headers)
        assert km_resp.status_code == 200
        km_data = km_resp.json()
        _assert_no_nan_or_inf(km_data)
        assert km_data["available"] is True
        assert km_data["kmeans_applied"] is True
        assert {s["segment"] for s in km_data["segment_summary"]} == set(SEGMENT_ORDER)


def test_actions_endpoint_unified_sorted_descending():
    with TestClient(app) as client:
        headers = _admin_headers(client)
        resp = client.get("/api/actions?category=all", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        _assert_no_nan_or_inf(data)
        actions = data["actions"]
        assert len(actions) > 0

        present_cats = {a["category"] for a in actions}
        assert present_cats == VALID_ACTION_CATEGORIES

        values = [a["estimated_value_inr"] for a in actions]
        assert values == sorted(values, reverse=True)
        for idx, act in enumerate(actions, start=1):
            for field in ("id", "rank", "category", "title", "reason", "estimated_value_inr", "details"):
                assert field in act
            assert act["rank"] == idx
            assert act["estimated_value_inr"] > 0

        assert math.isclose(data["total_opportunity_inr"], sum(values), rel_tol=1e-4, abs_tol=0.05)

        dash = client.get("/api/dashboard?range=6m&granularity=monthly", headers=headers).json()
        assert [a["id"] for a in dash["recommended_actions"]] == [a["id"] for a in actions[:3]]

        for cat in VALID_ACTION_CATEGORIES:
            f_resp = client.get("/api/actions", params={"category": cat}, headers=headers)
            assert f_resp.status_code == 200
            f_data = f_resp.json()
            assert all(a["category"] == cat for a in f_data["actions"])
            assert f_data["total_opportunity_inr"] == data["total_opportunity_inr"]

        assert client.get("/api/actions?category=InvalidCat", headers=headers).status_code == 400


def test_report_download_endpoint():
    with TestClient(app) as client:
        headers = _admin_headers(client)
        resp = client.get("/api/report/download", headers=headers)
        assert resp.status_code == 200
        assert "text/html" in resp.headers.get("content-type", "")
        assert "attachment" in resp.headers.get("content-disposition", "")
        body = resp.text
        assert "ShopSense" in body
        assert "Current KPIs" in body
        assert "Stockout Warnings" in body
        assert "Top Recommended Actions" in body
        assert "₹" in body


def test_edge_cases_small_csv_and_missing_customer_id_and_missing_stock():
    rows = []
    for i in range(10):
        rows.append(
            {
                "InvoiceNo": f"S-{i+1}",
                "StockCode": "SKU-A" if i % 2 == 0 else "SKU-B",
                "ProductName": "Item A" if i % 2 == 0 else "Item B",
                "Category": "Snacks",
                "Quantity": 3,
                "InvoiceDate": f"2026-10-0{i+1}" if i < 9 else "2026-10-10",
                "UnitPrice": 50.0,
            }
        )
    buf = io.StringIO()
    pd.DataFrame(rows).to_csv(buf, index=False)

    with TestClient(app) as client:
        headers = _admin_headers(client)
        up = client.post(
            "/api/dataset/upload",
            files={"file": ("tiny.csv", buf.getvalue().encode("utf-8"), "text/csv")},
            headers=headers,
        )
        assert up.status_code == 200
        up_data = up.json()
        assert up_data["is_stock_simulated"] is True
        assert up_data["cleaning_summary"]["is_limited_history"] is True

        dash = client.get("/api/dashboard?range=6m&granularity=monthly", headers=headers).json()
        _assert_no_nan_or_inf(dash)
        assert dash["is_limited_history"] is True
        assert dash["limited_history_warning"] == LIMITED_HISTORY_WARNING
        assert dash["rfm_available"] is False
        assert dash["is_stock_simulated"] is True

        fc = client.get("/api/forecast", headers=headers).json()
        _assert_no_nan_or_inf(fc)
        assert fc["is_limited_history"] is True
        assert all(p["model_used"] == "simple_average" for p in fc["products"])

        rfm = client.get("/api/rfm?use_kmeans=true", headers=headers).json()
        _assert_no_nan_or_inf(rfm)
        assert rfm["available"] is False
        assert rfm["kmeans_applied"] is False
        assert rfm["customers"] == []

        acts = client.get("/api/actions?category=all", headers=headers).json()
        _assert_no_nan_or_inf(acts)
        assert acts["rfm_available"] is False

        client.post("/api/dataset/reset-demo", headers=headers)


def test_rfm_duplicate_quantiles_and_small_kmeans():
    df = pd.DataFrame(
        [
            {
                "InvoiceNo": "I1",
                "StockCode": "P1",
                "ProductName": "Rice",
                "Category": "Grains",
                "Quantity": 2,
                "InvoiceDate": pd.Timestamp("2026-10-01"),
                "UnitPrice": 100.0,
                "LineTotal": 200.0,
                "CustomerID": "C1",
                "rfm_eligible": True,
                "CurrentStock": 10,
            },
            {
                "InvoiceNo": "I2",
                "StockCode": "P1",
                "ProductName": "Rice",
                "Category": "Grains",
                "Quantity": 2,
                "InvoiceDate": pd.Timestamp("2026-10-01"),
                "UnitPrice": 100.0,
                "LineTotal": 200.0,
                "CustomerID": "C2",
                "rfm_eligible": True,
                "CurrentStock": 10,
            },
        ]
    )
    res = compute_rfm(df, use_kmeans=True, has_customer_id_column=True)
    assert res["available"] is True
    assert res["kmeans_applied"] is False
    assert res["clustering_note"] is not None
    assert len(res["customers"]) == 2
    for c in res["customers"]:
        assert 1 <= c["r_score"] <= 5
        assert 1 <= c["f_score"] <= 5
        assert 1 <= c["m_score"] <= 5

    fc = generate_product_forecasts(df, is_limited_history=False)
    assert len(fc) == 1
    assert fc[0]["model_used"] == "weighted_moving_average"
