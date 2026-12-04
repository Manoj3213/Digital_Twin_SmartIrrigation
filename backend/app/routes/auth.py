"""Farmer mobile number + OTP authentication endpoints (SQLite-backed)."""
from __future__ import annotations

import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from flask import Blueprint, jsonify, request

from app.services.sqlite_service import DB_PATH

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _ensure_auth_tables() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(DB_PATH)) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS farmers (
                mobile TEXT PRIMARY KEY,
                name TEXT,
                created_at TEXT NOT NULL,
                last_login_at TEXT
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS otp_codes (
                mobile TEXT PRIMARY KEY,
                otp_code TEXT NOT NULL,
                expires_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS farmer_sessions (
                token TEXT PRIMARY KEY,
                mobile TEXT NOT NULL,
                name TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


_ensure_auth_tables()


def _normalize_mobile(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        return "+91" + digits
    if 10 <= len(digits) <= 15:
        return "+" + digits
    return ""


@auth_bp.post("/request-otp")
def request_otp():
    body = request.get_json(silent=True) or {}
    mobile = _normalize_mobile(str(body.get("mobile", "")))
    name = str(body.get("name", "")).strip() or "Farmer"
    if not mobile:
        return jsonify({"error": "Enter a valid 10 to 15 digit mobile number."}), 400

    otp = f"{secrets.randbelow(900000) + 100000}"
    expires = (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
    now = datetime.now(timezone.utc).isoformat()

    with sqlite3.connect(str(DB_PATH)) as conn:
        conn.execute(
            "INSERT OR IGNORE INTO farmers (mobile, name, created_at) VALUES (?, ?, ?)",
            (mobile, name, now),
        )
        conn.execute(
            "UPDATE farmers SET name = ? WHERE mobile = ?",
            (name, mobile),
        )
        conn.execute(
            "INSERT OR REPLACE INTO otp_codes (mobile, otp_code, expires_at) VALUES (?, ?, ?)",
            (mobile, otp, expires),
        )
        conn.commit()

    # Optional SMS gateway hook via env; in local prototype mode, return demo_otp clearly labelled
    sms_sent = bool(os.getenv("TWILIO_ACCOUNT_SID"))
    resp = {
        "status": "otp_sent",
        "mobile": mobile,
        "expires_in_seconds": 300,
        "sms_gateway_configured": sms_sent,
        "message": "OTP generated. Enter the 6-digit code to sign in.",
    }
    if not sms_sent:
        resp["demo_otp"] = otp
        resp["message"] = "Local demo mode (no SMS gateway configured): use the demo OTP shown below."
    return jsonify(resp)


@auth_bp.post("/verify-otp")
def verify_otp():
    body = request.get_json(silent=True) or {}
    mobile = _normalize_mobile(str(body.get("mobile", "")))
    otp = str(body.get("otp", "")).strip()
    if not mobile or not otp:
        return jsonify({"error": "Mobile number and 6-digit OTP are required."}), 400

    with sqlite3.connect(str(DB_PATH)) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute("SELECT otp_code, expires_at FROM otp_codes WHERE mobile = ?", (mobile,)).fetchone()
        if not row:
            return jsonify({"error": "No active OTP found for this mobile number. Request a new OTP."}), 400
        if row["otp_code"] != otp:
            return jsonify({"error": "Incorrect OTP code. Please check and try again."}), 401
        if datetime.fromisoformat(row["expires_at"]) < datetime.now(timezone.utc):
            return jsonify({"error": "OTP expired. Please request a new OTP."}), 401

        farmer = conn.execute("SELECT mobile, name FROM farmers WHERE mobile = ?", (mobile,)).fetchone()
        token = secrets.token_urlsafe(24)
        now = datetime.now(timezone.utc).isoformat()
        conn.execute("UPDATE farmers SET last_login_at = ? WHERE mobile = ?", (now, mobile))
        conn.execute("DELETE FROM otp_codes WHERE mobile = ?", (mobile,))
        conn.execute(
            "INSERT INTO farmer_sessions (token, mobile, name, created_at) VALUES (?, ?, ?, ?)",
            (token, mobile, farmer["name"] if farmer else "Farmer", now),
        )
        conn.commit()

    return jsonify({
        "status": "authenticated",
        "token": token,
        "farmer": {"mobile": mobile, "name": farmer["name"] if farmer else "Farmer"},
    })


@auth_bp.get("/session")
def check_session():
    token = request.headers.get("Authorization", "").replace("Bearer ", "").strip()
    if not token:
        return jsonify({"authenticated": False, "farmer": None})
    with sqlite3.connect(str(DB_PATH)) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute("SELECT mobile, name FROM farmer_sessions WHERE token = ?", (token,)).fetchone()
        if not row:
            return jsonify({"authenticated": False, "farmer": None})
        return jsonify({"authenticated": True, "farmer": {"mobile": row["mobile"], "name": row["name"]}})
