"""FastAPI application entry point for ShopSense."""

from __future__ import annotations

import io
import json
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

import pandas as pd
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.auth_db import DEFAULT_ADMIN_USERNAME, init_auth_db
from app.routers import analytics, auth
from app.routers.auth import get_current_user
from app.services.data_loader import DEFAULT_GBP_TO_INR, clean_sales_data
from app.services.demo_data import DEMO_CSV_PATH, generate_demo_sales
from app.store import get_active_dataset, set_active_dataset


def _load_demo_into_store(username: str = DEFAULT_ADMIN_USERNAME, regenerate: bool = True) -> Dict[str, Any]:
    """Generate (or read) demo_sales.csv, clean it, and store it in the given user's isolated DB & memory."""
    if regenerate or not DEMO_CSV_PATH.exists():
        raw_df = generate_demo_sales(DEMO_CSV_PATH)
    else:
        raw_df = pd.read_csv(DEMO_CSV_PATH)
    cleaned_df, summary = clean_sales_data(raw_df, currency="INR", gbp_to_inr=DEFAULT_GBP_TO_INR)
    state = set_active_dataset(
        df=cleaned_df,
        cleaning_summary=summary,
        is_demo=True,
        filename="demo_sales.csv",
        username=username,
    )
    return state.metadata()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize auth SQLite DB (default Admin/Password) and Admin's isolated demo dataset on startup."""
    init_auth_db()
    _load_demo_into_store(username=DEFAULT_ADMIN_USERNAME, regenerate=not DEMO_CSV_PATH.exists())
    yield


app = FastAPI(
    title="ShopSense API",
    description="Smart retail analytics, forecasting, RFM segmentation, and action recommendations API.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(analytics.router)


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    """Public health check endpoint confirming backend readiness."""
    try:
        state = get_active_dataset(DEFAULT_ADMIN_USERNAME)
        dataset_ready = not state.df.empty
        row_count = int(len(state.df))
        is_demo = state.is_demo
    except RuntimeError:
        dataset_ready = False
        row_count = 0
        is_demo = False
    return {
        "status": "ok",
        "service": "ShopSense API",
        "dataset_ready": dataset_ready,
        "rows_active": row_count,
        "is_demo": is_demo,
    }


@app.get("/api/dataset/status")
def dataset_status(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Return metadata for the authenticated user's isolated active dataset."""
    try:
        state = get_active_dataset(current_user["username"])
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {
        "status": "ok",
        **state.metadata(),
    }


@app.post("/api/dataset/reset-demo")
def reset_demo_dataset(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Regenerate the ~5,000-row Indian retail demo dataset inside ONLY this user's isolated DB & memory."""
    try:
        meta = _load_demo_into_store(username=current_user["username"], regenerate=True)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate demo dataset: {exc}") from exc
    return {
        "status": "ok",
        "message": f"Demo dataset regenerated for '{current_user['username']}'.",
        **meta,
    }


@app.post("/api/dataset/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    column_map: Optional[str] = Form(default=None),
    currency: str = Form(default="INR"),
    gbp_to_inr: float = Form(default=DEFAULT_GBP_TO_INR),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Upload a CSV sales file into ONLY the authenticated user's isolated DB & memory."""
    filename = file.filename or "uploaded.csv"
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files (.csv) are supported.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="The uploaded CSV file is empty.")

    try:
        try:
            text_content = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            text_content = raw_bytes.decode("latin-1")
        raw_df = pd.read_csv(io.StringIO(text_content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV file: {exc}") from exc

    if raw_df.empty and len(raw_df.columns) == 0:
        raise HTTPException(status_code=400, detail="The uploaded CSV file has no headers or rows.")

    parsed_map: Optional[Dict[str, str]] = None
    if column_map and column_map.strip():
        try:
            parsed = json.loads(column_map)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in column_map: {exc}") from exc
        if not isinstance(parsed, dict):
            raise HTTPException(status_code=400, detail="column_map must be a JSON object.")
        parsed_map = parsed

    try:
        cleaned_df, summary = clean_sales_data(
            raw_df,
            currency=currency,
            gbp_to_inr=gbp_to_inr,
            column_map=parsed_map,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to clean uploaded dataset: {exc}") from exc

    state = set_active_dataset(
        df=cleaned_df,
        cleaning_summary=summary,
        is_demo=False,
        filename=filename,
        username=current_user["username"],
    )

    return {
        "status": "ok",
        "message": f"Uploaded and cleaned '{filename}' into your isolated workspace.",
        "columns": list(cleaned_df.columns),
        **state.metadata(),
    }
