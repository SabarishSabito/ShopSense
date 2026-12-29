"""Per-user isolated in-memory store and dedicated SQLite database persistence."""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

import pandas as pd

from app.auth_db import get_user_db_path


@dataclass
class DatasetState:
    df: pd.DataFrame = field(default_factory=pd.DataFrame)
    is_demo: bool = True
    is_stock_simulated: bool = False
    cleaning_summary: Dict[str, Any] = field(default_factory=dict)
    filename: str = "demo_sales.csv"
    loaded_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    owner: str = "Admin"
    db_path: str = ""

    def metadata(self) -> Dict[str, Any]:
        return {
            "is_demo": self.is_demo,
            "is_stock_simulated": self.is_stock_simulated,
            "filename": self.filename,
            "loaded_at": self.loaded_at,
            "owner": self.owner,
            "db_name": Path(self.db_path).name if self.db_path else "",
            "cleaning_summary": self.cleaning_summary,
        }


# Separate in-memory dictionary keyed by lowercase username so every login has isolated RAM state
_USER_STATES: Dict[str, DatasetState] = {}


def _user_key(username: str) -> str:
    return username.strip().lower()


def _persist_to_user_db(username: str, state: DatasetState) -> None:
    """Persist a user's cleaned dataset and metadata to their own dedicated SQLite database."""
    db_path = get_user_db_path(username)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(db_path)) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS dataset_meta (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                is_demo INTEGER NOT NULL,
                is_stock_simulated INTEGER NOT NULL,
                filename TEXT NOT NULL,
                loaded_at TEXT NOT NULL,
                cleaning_summary_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            INSERT INTO dataset_meta (id, is_demo, is_stock_simulated, filename, loaded_at, cleaning_summary_json)
            VALUES (1, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                is_demo = excluded.is_demo,
                is_stock_simulated = excluded.is_stock_simulated,
                filename = excluded.filename,
                loaded_at = excluded.loaded_at,
                cleaning_summary_json = excluded.cleaning_summary_json
            """,
            (
                1 if state.is_demo else 0,
                1 if state.is_stock_simulated else 0,
                state.filename,
                state.loaded_at,
                json.dumps(state.cleaning_summary),
            ),
        )
        # Save cleaned sales rows isolated inside this user's own SQLite DB
        df_to_save = state.df.copy()
        if "InvoiceDate" in df_to_save.columns:
            df_to_save["InvoiceDate"] = pd.to_datetime(df_to_save["InvoiceDate"]).dt.strftime("%Y-%m-%d %H:%M:%S")
        df_to_save.to_sql("sales_data", conn, if_exists="replace", index=False)
        conn.commit()


def _load_from_user_db(username: str) -> Optional[DatasetState]:
    """Load a user's persisted dataset from their dedicated SQLite database if present."""
    db_path = get_user_db_path(username)
    if not db_path.exists():
        return None
    try:
        with sqlite3.connect(str(db_path)) as conn:
            conn.row_factory = sqlite3.Row
            meta = conn.execute("SELECT * FROM dataset_meta WHERE id = 1").fetchone()
            if meta is None:
                return None
            df = pd.read_sql_query("SELECT * FROM sales_data", conn)
            if "InvoiceDate" in df.columns:
                df["InvoiceDate"] = pd.to_datetime(df["InvoiceDate"])
            if "rfm_eligible" in df.columns:
                df["rfm_eligible"] = df["rfm_eligible"].astype(bool)
            return DatasetState(
                df=df,
                is_demo=bool(meta["is_demo"]),
                is_stock_simulated=bool(meta["is_stock_simulated"]),
                cleaning_summary=json.loads(meta["cleaning_summary_json"]),
                filename=str(meta["filename"]),
                loaded_at=str(meta["loaded_at"]),
                owner=username,
                db_path=str(db_path),
            )
    except Exception:
        return None


def set_active_dataset(
    df: pd.DataFrame,
    cleaning_summary: Dict[str, Any],
    is_demo: bool,
    filename: str,
    username: str = "Admin",
) -> DatasetState:
    """Replace a specific user's active in-memory dataset and persist it to their own SQLite DB."""
    db_path = get_user_db_path(username)
    state = DatasetState(
        df=df.copy(),
        is_demo=is_demo,
        is_stock_simulated=bool(cleaning_summary.get("is_stock_simulated", False)),
        cleaning_summary=dict(cleaning_summary),
        filename=filename,
        loaded_at=datetime.now(timezone.utc).isoformat(),
        owner=username,
        db_path=str(db_path),
    )
    _USER_STATES[_user_key(username)] = state
    _persist_to_user_db(username, state)
    return state


def get_active_dataset(username: str = "Admin") -> DatasetState:
    """Return a specific user's isolated active dataset (loading from their DB if not yet in RAM)."""
    key = _user_key(username)
    state = _USER_STATES.get(key)
    if state is not None:
        return state
    loaded = _load_from_user_db(username)
    if loaded is not None:
        _USER_STATES[key] = loaded
        return loaded
    raise RuntimeError(f"No active dataset loaded for user '{username}'.")


def drop_user_state(username: str) -> None:
    """Remove a deleted temporary user's in-memory dataset state."""
    _USER_STATES.pop(_user_key(username), None)


def has_user_state(username: str) -> bool:
    """Return True if the user already has a dataset loaded in memory or on disk."""
    key = _user_key(username)
    if key in _USER_STATES:
        return True
    return get_user_db_path(username).exists()
