"""SQLite authentication store, scrypt password hashing, and HMAC session tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
AUTH_DB_PATH = DATA_DIR / "shopsense.db"
USERS_DB_DIR = DATA_DIR / "users"

DEFAULT_ADMIN_USERNAME = "Admin"
DEFAULT_ADMIN_PASSWORD = "Password"
MAX_TEMP_USERS = 7

# Stable secret derived from env or persisted local key so tokens survive reloads
_SECRET_FILE = DATA_DIR / ".session_secret"
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30  # 30 days (stays signed in until explicit logout)


def _get_token_secret() -> bytes:
    env_secret = os.getenv("SHOPSENSE_SECRET_KEY")
    if env_secret:
        return env_secret.encode("utf-8")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if _SECRET_FILE.exists():
        return _SECRET_FILE.read_bytes()
    secret = secrets.token_bytes(32)
    _SECRET_FILE.write_bytes(secret)
    return secret


def _sanitize_username_for_file(username: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", username.strip().lower())
    return cleaned or "user"


def get_user_db_path(username: str) -> Path:
    """Return the dedicated SQLite database path for a given user."""
    USERS_DB_DIR.mkdir(parents=True, exist_ok=True)
    return USERS_DB_DIR / f"{_sanitize_username_for_file(username)}.db"


def hash_password(password: str) -> str:
    """Hash a password using hashlib.scrypt with a random per-user 16-byte salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt${base64.b64encode(salt).decode('ascii')}${base64.b64encode(derived).decode('ascii')}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored scrypt hash in constant time."""
    try:
        scheme, salt_b64, hash_b64 = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(hash_b64.encode("ascii"))
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(username: str, user_id: int) -> str:
    """Create a compact HMAC-SHA256 signed session token."""
    payload = {
        "sub": username,
        "uid": user_id,
        "iat": int(time.time()),
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).rstrip(b"=").decode("ascii")
    sig = hmac.new(_get_token_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).rstrip(b"=").decode("ascii")
    return f"{payload_b64}.{sig_b64}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Validate and decode an HMAC-SHA256 signed token. Returns None if invalid/expired."""
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        payload_b64, sig_b64 = parts
        expected_sig = hmac.new(_get_token_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).rstrip(b"=").decode("ascii")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padding = "=" * ((4 - len(payload_b64) % 4) % 4)
        payload = json.loads(base64.urlsafe_b64decode((payload_b64 + padding).encode("ascii")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def _connect() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(AUTH_DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_auth_db() -> None:
    """Create the users table and ensure the permanent default Admin account exists."""
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                google_email TEXT UNIQUE,
                google_name TEXT,
                is_default_admin INTEGER NOT NULL DEFAULT 0,
                db_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username ON users (username)")
        row = conn.execute(
            "SELECT id FROM users WHERE username = ? COLLATE NOCASE",
            (DEFAULT_ADMIN_USERNAME,),
        ).fetchone()
        if row is None:
            admin_db = get_user_db_path(DEFAULT_ADMIN_USERNAME)
            conn.execute(
                """
                INSERT INTO users (username, password_hash, google_email, google_name, is_default_admin, db_name, created_at)
                VALUES (?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    DEFAULT_ADMIN_USERNAME,
                    hash_password(DEFAULT_ADMIN_PASSWORD),
                    None,
                    "Default Administrator",
                    admin_db.name,
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
        conn.commit()


def _row_to_public_user(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": int(row["id"]),
        "username": str(row["username"]),
        "google_email": row["google_email"],
        "google_name": row["google_name"],
        "is_default_admin": bool(row["is_default_admin"]),
        "db_name": str(row["db_name"]),
        "created_at": str(row["created_at"]),
    }


def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? COLLATE NOCASE",
            (username.strip(),),
        ).fetchone()
        return _row_to_public_user(row) if row else None


def authenticate_user(username: str, password: str) -> Optional[Dict[str, Any]]:
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? COLLATE NOCASE",
            (username.strip(),),
        ).fetchone()
        if row is None:
            return None
        if not verify_password(password, str(row["password_hash"])):
            return None
        return _row_to_public_user(row)


def count_temp_users() -> int:
    with _connect() as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM users WHERE is_default_admin = 0").fetchone()
        return int(row["cnt"]) if row else 0


def list_all_users() -> List[Dict[str, Any]]:
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM users ORDER BY is_default_admin DESC, id ASC").fetchall()
        return [_row_to_public_user(r) for r in rows]


def create_user(
    username: str,
    password: str,
    google_email: Optional[str] = None,
    google_name: Optional[str] = None,
) -> Dict[str, Any]:
    uname = username.strip()
    if len(uname) < 3:
        raise ValueError("Username must be at least 3 characters long.")
    if not re.match(r"^[a-zA-Z0-9_.-]+$", uname):
        raise ValueError("Username can only contain letters, numbers, dots, underscores, or hyphens.")
    if len(password) < 6:
        raise ValueError("Password must be at least 6 characters long.")
    if uname.lower() == DEFAULT_ADMIN_USERNAME.lower():
        raise ValueError("The username 'Admin' is reserved for the default account.")

    if count_temp_users() >= MAX_TEMP_USERS:
        raise ValueError(
            f"Maximum limit of {MAX_TEMP_USERS} temporary login credentials reached. "
            "Delete a temporary account before adding a new one."
        )

    db_path = get_user_db_path(uname)
    email_norm = google_email.strip().lower() if google_email and google_email.strip() else None
    with _connect() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE username = ? COLLATE NOCASE",
            (uname,),
        ).fetchone()
        if existing is not None:
            raise ValueError(f"Username '{uname}' is already registered.")
        if email_norm:
            existing_email = conn.execute(
                "SELECT id FROM users WHERE lower(google_email) = ?",
                (email_norm,),
            ).fetchone()
            if existing_email is not None:
                raise ValueError(f"Google account '{email_norm}' is already linked to another user.")

        cur = conn.execute(
            """
            INSERT INTO users (username, password_hash, google_email, google_name, is_default_admin, db_name, created_at)
            VALUES (?, ?, ?, ?, 0, ?, ?)
            """,
            (
                uname,
                hash_password(password),
                email_norm,
                (google_name or "").strip() or None,
                db_path.name,
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()
        user_id = int(cur.lastrowid)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _row_to_public_user(row)


def delete_temp_user(username: str) -> Dict[str, Any]:
    """Delete a temporary (non-Admin) user. Never allows deleting the default Admin account."""
    uname = username.strip()
    if uname.lower() == DEFAULT_ADMIN_USERNAME.lower():
        raise PermissionError("The default 'Admin' account cannot be deleted.")

    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? COLLATE NOCASE",
            (uname,),
        ).fetchone()
        if row is None:
            raise LookupError(f"User '{uname}' not found.")
        if bool(row["is_default_admin"]):
            raise PermissionError("The default 'Admin' account cannot be deleted.")
        public_user = _row_to_public_user(row)
        conn.execute("DELETE FROM users WHERE id = ?", (int(row["id"]),))
        conn.commit()

    # Clean up the user's dedicated SQLite database file if it exists
    db_file = USERS_DB_DIR / public_user["db_name"]
    if db_file.exists():
        try:
            db_file.unlink()
        except OSError:
            pass
    return public_user
