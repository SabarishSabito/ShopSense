"""Automated tests for ShopSense authentication, Admin protection, 7-user cap, and per-user DB isolation."""

from __future__ import annotations

import io

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import auth_db
from app.main import app


@pytest.fixture()
def isolated_auth(tmp_path, monkeypatch):
    """Redirect auth DB and per-user DB folder into a temp directory per test."""
    test_auth_db = tmp_path / "shopsense.db"
    test_users_dir = tmp_path / "users"
    monkeypatch.setattr(auth_db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(auth_db, "AUTH_DB_PATH", test_auth_db)
    monkeypatch.setattr(auth_db, "USERS_DB_DIR", test_users_dir)
    monkeypatch.setattr(auth_db, "_SECRET_FILE", tmp_path / ".session_secret")
    # Also redirect get_user_db_path imported in store.py via module attribute
    from app import store as store_mod
    monkeypatch.setattr(store_mod, "_USER_STATES", {})
    auth_db.init_auth_db()
    yield tmp_path


def test_default_admin_login_and_cannot_be_deleted(isolated_auth):
    with TestClient(app) as client:
        # Wrong password rejected
        bad = client.post("/api/auth/login", json={"username": "Admin", "password": "WrongPassword"})
        assert bad.status_code == 401

        # Correct hardcoded default credentials work
        ok = client.post("/api/auth/login", json={"username": "Admin", "password": "Password"})
        assert ok.status_code == 200
        token = ok.json()["token"]
        user = ok.json()["user"]
        assert user["username"] == "Admin"
        assert user["is_default_admin"] is True

        headers = {"Authorization": f"Bearer {token}"}

        # /api/auth/me works with valid token and fails with invalid/missing token
        assert client.get("/api/auth/me", headers=headers).status_code == 200
        assert client.get("/api/auth/me").status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": "Bearer bad.token.here"}).status_code == 401

        # Attempting to delete Admin must be forbidden (403)
        del_resp = client.delete("/api/auth/accounts/Admin", headers=headers)
        assert del_resp.status_code == 403
        # Admin still logs in cleanly
        assert client.post("/api/auth/login", json={"username": "Admin", "password": "Password"}).status_code == 200


def test_signup_duplicate_rejection_and_max_7_temp_users(isolated_auth):
    with TestClient(app) as client:
        # Google demo link fallback
        gv = client.post("/api/auth/google-verify", json={"email": "shop1@gmail.com", "name": "Shop One"})
        assert gv.status_code == 200
        assert gv.json()["verified"] is True

        # Create 7 temporary accounts successfully
        tokens = []
        for i in range(1, 8):
            resp = client.post(
                "/api/auth/signup",
                json={
                    "google_email": f"shop{i}@gmail.com",
                    "google_name": f"Shop {i}",
                    "username": f"user{i}",
                    "password": f"pass{i}123",
                },
            )
            assert resp.status_code == 200, f"Failed creating user{i}: {resp.text}"
            assert resp.json()["temp_users_count"] == i
            assert resp.json()["temp_users_limit"] == 7
            tokens.append(resp.json()["token"])

        # Duplicate username rejected
        dup = client.post(
            "/api/auth/signup",
            json={
                "google_email": "another@gmail.com",
                "username": "user1",
                "password": "password123",
            },
        )
        assert dup.status_code == 400

        # 8th temporary user MUST be rejected
        eighth = client.post(
            "/api/auth/signup",
            json={
                "google_email": "shop8@gmail.com",
                "username": "user8",
                "password": "password123",
            },
        )
        assert eighth.status_code == 400
        assert "7" in eighth.json()["detail"]

        # Deleting one temporary user frees up a slot
        admin_token = client.post("/api/auth/login", json={"username": "Admin", "password": "Password"}).json()["token"]
        del_resp = client.delete(
            "/api/auth/accounts/user7",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert del_resp.status_code == 200
        assert del_resp.json()["temp_users_count"] == 6

        # Now user8 can sign up
        retry = client.post(
            "/api/auth/signup",
            json={
                "google_email": "shop8@gmail.com",
                "username": "user8",
                "password": "password123",
            },
        )
        assert retry.status_code == 200


def test_per_user_database_and_memory_isolation(isolated_auth):
    with TestClient(app) as client:
        admin_login = client.post("/api/auth/login", json={"username": "Admin", "password": "Password"})
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['token']}"}

        alice_signup = client.post(
            "/api/auth/signup",
            json={
                "google_email": "alice@gmail.com",
                "google_name": "Alice",
                "username": "alice",
                "password": "alicepassword",
            },
        )
        alice_headers = {"Authorization": f"Bearer {alice_signup.json()['token']}"}

        # Verify separate SQLite DB files exist
        admin_db_name = admin_login.json()["user"]["db_name"]
        alice_db_name = alice_signup.json()["user"]["db_name"]
        assert admin_db_name != alice_db_name
        assert (isolated_auth / "users" / admin_db_name).exists()
        assert (isolated_auth / "users" / alice_db_name).exists()

        # Upload a tiny custom CSV ONLY into Alice's workspace
        buf = io.StringIO()
        pd.DataFrame(
            [
                {
                    "InvoiceNo": "AL-1",
                    "StockCode": "A1",
                    "ProductName": "Alice Only Spice",
                    "Category": "Spices",
                    "Quantity": 10,
                    "InvoiceDate": "2026-10-01",
                    "UnitPrice": 250.0,
                }
            ]
        ).to_csv(buf, index=False)

        up = client.post(
            "/api/dataset/upload",
            files={"file": ("alice.csv", buf.getvalue().encode("utf-8"), "text/csv")},
            headers=alice_headers,
        )
        assert up.status_code == 200

        # Alice sees her custom 1-row dataset; Admin STILL sees the full demo dataset
        alice_status = client.get("/api/dataset/status", headers=alice_headers).json()
        admin_status = client.get("/api/dataset/status", headers=admin_headers).json()

        assert alice_status["filename"] == "alice.csv"
        assert alice_status["cleaning_summary"]["rows_remaining"] == 1
        assert alice_status["is_demo"] is False

        assert admin_status["is_demo"] is True
        assert admin_status["cleaning_summary"]["rows_remaining"] > 4000
