"""Authentication router with default Admin, up to 7 temporary accounts, and per-user DB init."""

from __future__ import annotations

import os
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from app.auth_db import (
    MAX_TEMP_USERS,
    authenticate_user,
    count_temp_users,
    create_access_token,
    create_user,
    decode_access_token,
    delete_temp_user,
    get_user_by_username,
    list_all_users,
)
from app.services.data_loader import DEFAULT_GBP_TO_INR, clean_sales_data
from app.services.demo_data import DEMO_CSV_PATH, generate_demo_sales
from app.store import drop_user_state, has_user_state, set_active_dataset

import pandas as pd

router = APIRouter(prefix="/api/auth", tags=["auth"])


class GoogleVerifyRequest(BaseModel):
    credential: Optional[str] = None
    email: Optional[str] = None
    name: Optional[str] = None


class SignupRequest(BaseModel):
    google_email: Optional[str] = None
    google_name: Optional[str] = None
    username: str = Field(..., min_length=3, max_length=40)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


def ensure_user_workspace(username: str) -> None:
    """Initialize a user's isolated SQLite database and memory state with demo data if empty."""
    if has_user_state(username):
        return
    if DEMO_CSV_PATH.exists():
        raw_df = pd.read_csv(DEMO_CSV_PATH)
    else:
        raw_df = generate_demo_sales(DEMO_CSV_PATH)
    cleaned_df, summary = clean_sales_data(raw_df, currency="INR", gbp_to_inr=DEFAULT_GBP_TO_INR)
    set_active_dataset(
        df=cleaned_df,
        cleaning_summary=summary,
        is_demo=True,
        filename="demo_sales.csv",
        username=username,
    )


def get_current_user(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    """FastAPI dependency validating Bearer token and returning the authenticated user profile."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required. Please log in.")
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid or expired session token. Please log in again.")
    user = get_user_by_username(str(payload["sub"]))
    if user is None:
        raise HTTPException(status_code=401, detail="Account no longer exists. Please log in again.")
    ensure_user_workspace(user["username"])
    return user


@router.post("/google-verify")
def google_verify(body: GoogleVerifyRequest) -> Dict[str, Any]:
    """Verify a Google ID token when GOOGLE_CLIENT_ID is configured, or use local demo link."""
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    if client_id and body.credential:
        # Optional live Google verification path if google-auth is installed and configured
        try:
            from google.auth.transport import requests as google_requests  # type: ignore
            from google.oauth2 import id_token  # type: ignore

            info = id_token.verify_oauth2_token(
                body.credential, google_requests.Request(), client_id
            )
            return {
                "verified": True,
                "mode": "google_oauth",
                "email": info.get("email"),
                "name": info.get("name") or info.get("email", "").split("@")[0],
            }
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Google token verification failed: {exc}") from exc

    # Local Demo Google Account Link fallback (no cloud setup required)
    email = (body.email or "demo.owner@gmail.com").strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid Google email address.")
    name = (body.name or email.split("@")[0].replace(".", " ").title()).strip()
    return {
        "verified": True,
        "mode": "demo_google_link",
        "email": email,
        "name": name,
        "note": "Demo Google Account Link (local mode — no GOOGLE_CLIENT_ID configured).",
    }


@router.post("/signup")
def signup(body: SignupRequest) -> Dict[str, Any]:
    """Create a temporary user account (up to 7 total) with its own isolated database & memory."""
    try:
        user = create_user(
            username=body.username,
            password=body.password,
            google_email=body.google_email,
            google_name=body.google_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ensure_user_workspace(user["username"])
    token = create_access_token(user["username"], user["id"])
    temp_used = count_temp_users()
    return {
        "status": "ok",
        "token": token,
        "user": user,
        "temp_users_count": temp_used,
        "temp_users_limit": MAX_TEMP_USERS,
    }


@router.post("/login")
def login(body: LoginRequest) -> Dict[str, Any]:
    """Authenticate a user and activate their isolated database and memory store."""
    user = authenticate_user(body.username, body.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    ensure_user_workspace(user["username"])
    token = create_access_token(user["username"], user["id"])
    temp_used = count_temp_users()
    return {
        "status": "ok",
        "token": token,
        "user": user,
        "temp_users_count": temp_used,
        "temp_users_limit": MAX_TEMP_USERS,
    }


@router.get("/me")
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Return the currently authenticated user profile and slot usage."""
    return {
        "status": "ok",
        "user": current_user,
        "temp_users_count": count_temp_users(),
        "temp_users_limit": MAX_TEMP_USERS,
    }


@router.get("/accounts")
def get_accounts(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """List all registered accounts (default Admin + temporary accounts) and slot quota."""
    return {
        "status": "ok",
        "current_user": current_user["username"],
        "accounts": list_all_users(),
        "temp_users_count": count_temp_users(),
        "temp_users_limit": MAX_TEMP_USERS,
    }


@router.delete("/accounts/{username}")
def remove_temp_account(
    username: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Delete a temporary account and its isolated DB/memory. Never deletes default Admin."""
    try:
        removed = delete_temp_user(username)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    drop_user_state(removed["username"])
    return {
        "status": "ok",
        "deleted": removed["username"],
        "temp_users_count": count_temp_users(),
        "temp_users_limit": MAX_TEMP_USERS,
    }
