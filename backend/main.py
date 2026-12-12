"""BhojanChain API (Starlette + SQLite).

Run:  uvicorn main:app --host 0.0.0.0 --port 8000
The web app in ../frontend is served from the same server at http://localhost:8000/
"""
import os
import random
import re
import secrets
import sqlite3
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from pydantic import ValidationError
from starlette.applications import Starlette
from starlette.exceptions import HTTPException
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse, PlainTextResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

import shelf_life as sl
from auth import (
    clear_failures,
    hash_password,
    normalize_indian_phone,
    record_failure,
    too_many_failures,
    verify_password,
)
from db import connect, init_db, parse_ts, phone_key, utcnow
from areas import (
    AREAS,
    DATA as AREA_DATA,
    AddressError,
    AddressVerificationUnavailable,
    BY_NAME,
    resolve_address,
    verify_belagavi_pincode_for_area,
)
from algorithms import merge_sort
from geo import haversine_km
from pdf_reports import render_daily_report_pdf
from reporting import IST, ensure_previous_day_report, generate_analytics
from routing import (
    NoRoadRoute,
    OptimizerUnavailable,
    RouteOptimizationError,
    RoutingUnavailable,
    optimize_order,
    road_distance_matrix,
    road_route,
)
from schemas import (
    AdminLoginRequest,
    DONOR_KINDS,
    ClaimCreate,
    ListingCreate,
    LoginRequest,
    OrgCreate,
    OrgProfileUpdate,
    PasswordChangeRequest,
    RatingCreate,
    ReportCreate,
    RoutePlanRequest,
    validate_password_strength,
)

FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
KINDS = {"MARKET_VENDOR", "WEDDING_VENUE", "RESTAURANT", "NGO", "INDIVIDUAL"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def upload_dir() -> Path:
    return Path(os.environ.get("BHOJAN_UPLOAD_DIR", str(Path(__file__).parent / "uploads"))).resolve()


# ---------------------------------------------------------------- request helpers
async def read_body(request: Request, model):
    try:
        raw = await request.json()
    except Exception:
        raise HTTPException(400, "Request body must be valid JSON")
    try:
        return model.model_validate(raw)
    except ValidationError as e:
        msg = "; ".join(f"{'.'.join(str(p) for p in x['loc'])}: {x['msg']}" for x in e.errors())
        raise HTTPException(422, msg)


def q_float(request: Request, name: str, default=None, lo=None, hi=None, gt=None):
    raw = request.query_params.get(name)
    if raw in (None, ""):
        return default
    try:
        v = float(raw)
    except ValueError:
        raise HTTPException(422, f"{name} must be a number")
    if (lo is not None and v < lo) or (hi is not None and v > hi) or (gt is not None and v <= gt):
        raise HTTPException(422, f"{name} is out of range")
    return v


def q_bool(request: Request, name: str) -> bool:
    return request.query_params.get(name, "").lower() in ("1", "true", "yes", "on")


def q_choice(request: Request, name: str, choices, default=None):
    v = request.query_params.get(name)
    if v in (None, ""):
        return default
    if v not in choices:
        raise HTTPException(422, f"{name} must be one of {sorted(choices)}")
    return v


def token_of(request: Request) -> Optional[str]:
    return request.headers.get("x-org-token")


_ADMIN_TOKENS: dict[str, float] = {}


def admin_token_of(request: Request) -> Optional[str]:
    token = request.headers.get("x-admin-token")
    if token and _ADMIN_TOKENS.get(token, 0) > datetime.now(timezone.utc).timestamp():
        return token
    return None


def require_admin(request: Request):
    if not admin_token_of(request):
        raise HTTPException(401, "Admin login required")


def auth(conn, org_id: str, request: Request, *, allow_password_change: bool = False):
    row = conn.execute("SELECT * FROM orgs WHERE id=?", (org_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Profile not found")
    t = token_of(request)
    if not t or t != row["token"]:
        raise HTTPException(401, "Invalid or missing X-Org-Token")
    if row["must_change_password"] and not allow_password_change:
        raise HTTPException(403, "Change your temporary password before continuing")
    return row


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


# ---------------------------------------------------------------- serializers
def public_org(row, lat=None, lng=None) -> dict:
    area_name = row["area_name"]
    if not area_name:
        area_name = next(
            (BY_NAME.get(part.strip().casefold(), {}).get("name")
             for part in reversed(row["address"].split(","))
             if BY_NAME.get(part.strip().casefold())),
            "",
        )
    pincode = row["pincode"] or (
        re.search(r"\b([1-9]\d{5})$", row["address"].strip()).group(1)
        if re.search(r"\b([1-9]\d{5})$", row["address"].strip()) else ""
    )
    d = {"id": row["id"], "name": row["name"], "kind": row["kind"], "address": row["address"],
         "lat": row["lat"], "lng": row["lng"],
         "area": area_name, "pincode": pincode}
    if "rating_average" in row.keys():
        d["rating_average"] = round(float(row["rating_average"] or 0), 1)
        d["rating_count"] = int(row["rating_count"] or 0)
    if row["kind"] != "INDIVIDUAL":  # never expose private individuals' numbers
        d["phone"] = row["phone"]
    if lat is not None and lng is not None:
        d["distance_km"] = round(haversine_km(lat, lng, row["lat"], row["lng"]), 2)
    return d


LISTING_SELECT = """SELECT l.*, o.name AS donor_name, o.kind AS donor_kind,
                    (SELECT fi.id FROM food_images fi WHERE fi.listing_id=l.id) AS image_id,
                    COALESCE(ls.packaging_intact, 0) AS packaging_intact,
                    COALESCE(ls.clean_handling, 0) AS clean_handling,
                    COALESCE(ls.no_visible_spoilage, 0) AS no_visible_spoilage,
                    ls.temperature_c,
                    (SELECT AVG(r.coordination) FROM ratings r WHERE r.target_org_id=o.id) AS donor_rating,
                    (SELECT AVG(r.food_condition) FROM ratings r WHERE r.target_org_id=o.id) AS food_condition_rating,
                    (SELECT AVG(r.listing_accuracy) FROM ratings r WHERE r.target_org_id=o.id) AS listing_accuracy_rating,
                    (SELECT COUNT(*) FROM ratings r WHERE r.target_org_id=o.id) AS donor_rating_count
                    FROM listings l JOIN orgs o ON o.id = l.org_id
                    LEFT JOIN listing_safety ls ON ls.listing_id=l.id"""


def listing_out(r, lat=None, lng=None) -> dict:
    item = sl.BY_KEY.get(r["item_key"])
    expires, prepared = parse_ts(r["expires_at"]), parse_ts(r["prepared_at"])
    mins = int((expires - utcnow()).total_seconds() // 60)
    total_mins = int((expires - prepared).total_seconds() // 60)
    market, price = r["market_price_per_unit"], r["price_per_unit"]
    discount = round((1 - price / market) * 100) if market and market > 0 and price < market else None
    out = {
        "id": r["id"], "org_id": r["org_id"], "donor_name": r["donor_name"], "donor_kind": r["donor_kind"],
        "item_key": r["item_key"], "item_label": item.label if item else r["item_key"],
        "emoji": item.emoji if item else "🍽️", "group": item.group if item else "RAW",
        "title": r["title"], "description": r["description"], "is_veg": bool(r["is_veg"]),
        "quantity": r["quantity"], "quantity_left": r["quantity_left"], "unit": r["unit"],
        "price_per_unit": price, "market_price_per_unit": market, "is_free": price == 0,
        "discount_pct": discount, "storage": r["storage"],
        "prepared_at": prepared.isoformat(), "expires_at": expires.isoformat(),
        "total_shelf_minutes": total_mins,
        "minutes_left": mins, "freshness": sl.freshness(mins, total_mins),
        "address": r["address"], "lat": r["lat"], "lng": r["lng"], "status": r["status"],
        "image_id": r["image_id"], "created_at": r["created_at"],
        "safety_screening": {
            "status": "CHECKLIST_RECORDED" if (
                r["packaging_intact"] and r["clean_handling"] and r["no_visible_spoilage"]
            ) else "NEEDS_REVIEW",
            "packaging_intact": bool(r["packaging_intact"]),
            "clean_handling": bool(r["clean_handling"]),
            "no_visible_spoilage": bool(r["no_visible_spoilage"]),
            "temperature_c": r["temperature_c"],
        },
        "donor_rating": round(float(r["donor_rating"]), 1) if r["donor_rating"] is not None else None,
        "food_condition_rating": round(float(r["food_condition_rating"]), 1) if r["food_condition_rating"] is not None else None,
        "listing_accuracy_rating": round(float(r["listing_accuracy_rating"]), 1) if r["listing_accuracy_rating"] is not None else None,
        "donor_rating_count": int(r["donor_rating_count"] or 0),
    }
    if lat is not None and lng is not None:
        out["distance_km"] = round(haversine_km(lat, lng, r["lat"], r["lng"]), 2)
    return out


def claim_out(conn, c, viewer_id=None) -> dict:
    l = conn.execute(LISTING_SELECT + " WHERE l.id=?", (c["listing_id"],)).fetchone()
    donor = conn.execute("SELECT phone FROM orgs WHERE id=?", (l["org_id"],)).fetchone()
    rec = conn.execute("SELECT * FROM orgs WHERE id=?", (c["org_id"],)).fetchone()
    item = sl.BY_KEY.get(l["item_key"])
    result = {
        "id": c["id"], "listing_id": c["listing_id"], "title": l["title"],
        "emoji": item.emoji if item else "🍽️", "unit": l["unit"], "quantity": c["quantity"],
        "total_price": c["total_price"], "code": c["code"], "status": c["status"],
        "created_at": c["created_at"], "expires_at": l["expires_at"],
        "minutes_left": int((parse_ts(l["expires_at"]) - utcnow()).total_seconds() // 60),
        "donor_name": l["donor_name"], "donor_phone": donor["phone"], "pickup_address": l["address"],
        "lat": l["lat"], "lng": l["lng"],
        "receiver_name": rec["name"], "receiver_kind": rec["kind"], "receiver_phone": rec["phone"],
        "drop_address": rec["address"], "drop_lat": rec["lat"], "drop_lng": rec["lng"],
        "image_id": l["image_id"],
    }
    if viewer_id:
        result["reviewed_by_me"] = bool(conn.execute(
            "SELECT 1 FROM ratings WHERE claim_id=? AND reviewer_org_id=?",
            (c["id"], viewer_id),
        ).fetchone())
    return result


def create_notification(conn, org_id, kind, title, body, *, listing_id=None, claim_id=None):
    conn.execute(
        "INSERT INTO notifications "
        "(id,org_id,kind,title,body,listing_id,claim_id,created_at) VALUES (?,?,?,?,?,?,?,?)",
        (new_id("ntf"), org_id, kind, title, body, listing_id, claim_id, utcnow().isoformat()),
    )


# ---------------------------------------------------------------- meta
async def health(request: Request):
    return JSONResponse({"status": "ok"})


async def catalog(request: Request):
    return JSONResponse({"items": sl.catalog_json(), "units": ["kg", "litres", "plates", "pieces"],
                         "storage_modes": list(sl.STORAGE_MODES)})


async def areas(request: Request):
    return JSONResponse({"city": AREA_DATA["city"], "also_called": AREA_DATA["also_called"],
                         "note": AREA_DATA["note"], "areas": AREAS})


# ---------------------------------------------------------------- orgs
async def register(request: Request):
    p = await read_body(request, OrgCreate)
    try:
        normalized_phone = normalize_indian_phone(p.phone)
    except ValueError as e:
        raise HTTPException(422, str(e))
    try:
        address, lat, lng = resolve_address(p.area, p.address, p.pincode, p.lat, p.lng, p.kind in DONOR_KINDS)
        if p.pincode:
            await verify_belagavi_pincode_for_area(p.pincode.strip(), p.area)
    except AddressVerificationUnavailable as e:
        raise HTTPException(503, str(e))
    except AddressError as e:
        raise HTTPException(422, str(e))
    oid, token = new_id("org"), uuid.uuid4().hex
    key = phone_key(normalized_phone)
    area_name = BY_NAME[p.area.strip().lower()]["name"]
    with connect() as c:
        if c.execute("SELECT 1 FROM orgs WHERE phone_key=?", (key,)).fetchone():
            raise HTTPException(409, "This phone number already has an account. Log in instead.")
        c.execute("INSERT INTO orgs "
                  "(id,token,name,kind,phone,address,lat,lng,created_at,pw_hash,phone_key,area_name,pincode) "
                  "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (oid, token, p.name.strip(), p.kind, normalized_phone, address,
                   lat, lng, utcnow().isoformat(), hash_password(p.password), key, area_name, p.pincode or ""))
        row = c.execute("SELECT * FROM orgs WHERE id=?", (oid,)).fetchone()
    return JSONResponse({**public_org(row), "phone": row["phone"], "token": token,
                         "can_donate": row["kind"] in DONOR_KINDS}, status_code=201)


async def login(request: Request):
    p = await read_body(request, LoginRequest)
    try:
        normalized_phone = normalize_indian_phone(p.phone)
    except ValueError as e:
        raise HTTPException(422, str(e))
    key = phone_key(normalized_phone)
    if too_many_failures(key):
        raise HTTPException(429, "Too many wrong attempts. Try again in 10 minutes.")
    with connect() as c:
        row = c.execute("SELECT * FROM orgs WHERE phone_key=? AND phone_key != ''", (key,)).fetchone()
    password_ok = bool(row and row["pw_hash"] and verify_password(p.password, row["pw_hash"]))
    if not row or not password_ok:
        record_failure(key)
        raise HTTPException(401, "Phone number or password is wrong")
    clear_failures(key)
    must_change_password = bool(row["must_change_password"])
    if not must_change_password:
        try:
            validate_password_strength(p.password)
        except ValueError:
            must_change_password = True
            with connect() as c:
                c.execute("UPDATE orgs SET must_change_password=1 WHERE id=?", (row["id"],))
    return JSONResponse({**public_org(row), "phone": row["phone"], "token": row["token"],
                         "must_change_password": must_change_password,
                         "can_donate": row["kind"] in DONOR_KINDS})


async def change_password(request: Request):
    org_id = request.path_params["org_id"]
    p = await read_body(request, PasswordChangeRequest)
    with connect() as c:
        org = auth(c, org_id, request, allow_password_change=True)
        if not verify_password(p.current_password, org["pw_hash"]):
            raise HTTPException(400, "Current password is incorrect")
        token = uuid.uuid4().hex
        c.execute("UPDATE orgs SET pw_hash=?, token=?, must_change_password=0 WHERE id=?",
                  (hash_password(p.new_password), token, org_id))
    return JSONResponse({"status": "changed", "token": token})


async def update_profile(request: Request):
    org_id = request.path_params["org_id"]
    p = await read_body(request, OrgProfileUpdate)
    try:
        address, lat, lng = resolve_address(
            p.area, p.address, p.pincode, p.lat, p.lng,
            required_street=False,
        )
        if p.pincode:
            await verify_belagavi_pincode_for_area(p.pincode, p.area)
    except AddressVerificationUnavailable as e:
        raise HTTPException(503, str(e))
    except AddressError as e:
        raise HTTPException(422, str(e))

    area_name = BY_NAME[p.area.strip().lower()]["name"]
    with connect() as c:
        org = auth(c, org_id, request)
        c.execute(
            "UPDATE orgs SET address=?,lat=?,lng=?,area_name=?,pincode=? WHERE id=?",
            (address, lat, lng, area_name, p.pincode or "", org_id),
        )
        c.execute(
            "UPDATE listings SET address=?,lat=?,lng=? WHERE org_id=?",
            (address, lat, lng, org_id),
        )
        updated = c.execute("SELECT * FROM orgs WHERE id=?", (org_id,)).fetchone()
    return JSONResponse({**public_org(updated), "phone": updated["phone"],
                         "token": updated["token"], "can_donate": updated["kind"] in DONOR_KINDS})


def _image_mime_type(content: bytes) -> Optional[str]:
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    return None


def _remove_image_file(storage_name: str):
    directory = upload_dir()
    candidate = (directory / storage_name).resolve()
    if candidate.parent == directory and candidate.is_file():
        candidate.unlink()


async def upload_food_image(request: Request):
    org_id = request.path_params["org_id"]
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_IMAGE_BYTES:
                raise HTTPException(413, "Food images must be 5 MB or smaller.")
        except ValueError as exc:
            raise HTTPException(400, "Invalid Content-Length header.") from exc

    declared_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if declared_type not in {*IMAGE_TYPES, "application/octet-stream"}:
        raise HTTPException(415, "Choose a JPG, PNG or WebP image.")
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_IMAGE_BYTES:
            raise HTTPException(413, "Food images must be 5 MB or smaller.")
        content.extend(chunk)
    detected_type = _image_mime_type(content)
    if not detected_type:
        raise HTTPException(415, "The uploaded file is not a valid JPG, PNG or WebP image.")
    if declared_type in IMAGE_TYPES and declared_type != detected_type:
        raise HTTPException(415, "The file contents do not match the declared image type.")

    image_id = new_id("img")
    storage_name = f"{uuid.uuid4().hex}{IMAGE_TYPES[detected_type]}"
    directory = upload_dir()
    directory.mkdir(parents=True, exist_ok=True)
    stored_path = directory / storage_name
    try:
        with connect() as c:
            auth(c, org_id, request)
            with stored_path.open("xb") as image_file:
                image_file.write(content)
            c.execute(
                "INSERT INTO food_images (id,org_id,storage_name,mime_type,size_bytes,created_at) "
                "VALUES (?,?,?,?,?,?)",
                (image_id, org_id, storage_name, detected_type, len(content), utcnow().isoformat()),
            )
    except Exception:
        stored_path.unlink(missing_ok=True)
        raise
    return JSONResponse({"image_id": image_id, "mime_type": detected_type}, status_code=201)


async def media_file(request: Request):
    image_id = request.path_params["image_id"]
    with connect() as c:
        image = c.execute(
            "SELECT storage_name,mime_type FROM food_images WHERE id=?", (image_id,),
        ).fetchone()
    if not image or Path(image["storage_name"]).name != image["storage_name"]:
        raise HTTPException(404, "Food image not found.")
    image_path = upload_dir() / image["storage_name"]
    if not image_path.is_file():
        raise HTTPException(404, "Food image is no longer available.")
    return FileResponse(
        image_path,
        media_type=image["mime_type"],
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400"},
    )


async def admin_login(request: Request):
    p = await read_body(request, AdminLoginRequest)
    client_ip = request.client.host if request.client else "unknown"
    failure_key = f"admin:{client_ip}:{p.username.casefold()}"
    if too_many_failures(failure_key):
        raise HTTPException(429, "Too many wrong admin attempts. Try again in 10 minutes.")
    username = os.environ.get("BHOJAN_ADMIN_USERNAME", "")
    password = os.environ.get("BHOJAN_ADMIN_PASSWORD", "")
    if not username or not password or p.username != username or p.password != password:
        record_failure(failure_key)
        raise HTTPException(401, "Wrong admin username or password")
    clear_failures(failure_key)
    token = secrets.token_urlsafe(32)
    _ADMIN_TOKENS[token] = datetime.now(timezone.utc).timestamp() + 8 * 3600
    return JSONResponse({"token": token})


async def admin_accounts(request: Request):
    require_admin(request)
    with connect() as c:
        rows = c.execute("SELECT id, name, kind, phone, address, lat, lng, created_at FROM orgs "
                         "ORDER BY created_at DESC").fetchall()
        out = []
        for r in rows:
            listings = c.execute("SELECT COUNT(*) FROM listings WHERE org_id=?", (r["id"],)).fetchone()[0]
            claims = c.execute("SELECT COUNT(*) FROM claims WHERE org_id=?", (r["id"],)).fetchone()[0]
            out.append({**dict(r), "listing_count": listings, "claim_count": claims})
    return JSONResponse(out)


async def admin_daily_reports(request: Request):
    require_admin(request)
    ensure_previous_day_report()
    with connect() as c:
        rows = c.execute(
            "SELECT report_date, generated_at, new_accounts, new_listings, reservations, picked_up, cancelled "
            "FROM daily_reports ORDER BY report_date DESC"
        ).fetchall()
    return JSONResponse([dict(row) for row in rows])


async def admin_daily_report_pdf(request: Request):
    require_admin(request)
    raw_report_date = request.path_params["report_date"]
    try:
        report_date = date.fromisoformat(raw_report_date)
    except ValueError as exc:
        raise HTTPException(422, "Report date must use YYYY-MM-DD format.") from exc
    if report_date.isoformat() != raw_report_date:
        raise HTTPException(422, "Report date must use YYYY-MM-DD format.")
    if report_date > datetime.now(IST).date():
        raise HTTPException(422, "Report date cannot be in the future.")
    content = render_daily_report_pdf(report_date)
    return Response(
        content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="bhojanchain-daily-report-{raw_report_date}.pdf"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


async def admin_flags(request: Request):
    require_admin(request)
    with connect() as c:
        rows = c.execute(
            "SELECT r.id,r.reason,r.details,r.status,r.created_at,r.reviewed_at,"
            "r.listing_id,r.rating_id,o.name AS reporter_name,rt.comment AS rating_comment,"
            "COALESCE(l.title,'Rating review') AS subject_title "
            "FROM user_reports r JOIN orgs o ON o.id=r.reporter_org_id "
            "LEFT JOIN listings l ON l.id=r.listing_id "
            "LEFT JOIN ratings rt ON rt.id=r.rating_id "
            "ORDER BY CASE r.status WHEN 'OPEN' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100"
        ).fetchall()
    return JSONResponse([dict(row) for row in rows])


async def admin_resolve_flag(request: Request):
    require_admin(request)
    report_id = request.path_params["report_id"]
    with connect() as c:
        updated = c.execute(
            "UPDATE user_reports SET status='REVIEWED',reviewed_at=? WHERE id=? AND status='OPEN'",
            (utcnow().isoformat(), report_id),
        )
        if not updated.rowcount and not c.execute(
            "SELECT 1 FROM user_reports WHERE id=?", (report_id,),
        ).fetchone():
            raise HTTPException(404, "Report not found.")
    return JSONResponse({"status": "REVIEWED"})


async def admin_analytics(request: Request):
    require_admin(request)
    period = q_choice(request, "period", {"daily", "weekly", "monthly", "yearly"}, "daily")
    raw_through = request.query_params.get("through")
    try:
        through = date.fromisoformat(raw_through) if raw_through else None
        analytics = generate_analytics(period, through)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return JSONResponse(analytics)


async def admin_delete_account(request: Request):
    require_admin(request)
    org_id = request.path_params["org_id"]
    image_files = []
    with connect() as c:
        row = c.execute("SELECT id, name FROM orgs WHERE id=?", (org_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Account not found")
        image_files = [
            image["storage_name"]
            for image in c.execute("SELECT storage_name FROM food_images WHERE org_id=?", (org_id,)).fetchall()
        ]
        c.execute("DELETE FROM claims WHERE org_id=?", (org_id,))
        c.execute("DELETE FROM claims WHERE listing_id IN (SELECT id FROM listings WHERE org_id=?)", (org_id,))
        c.execute("DELETE FROM listings WHERE org_id=?", (org_id,))
        c.execute("DELETE FROM orgs WHERE id=?", (org_id,))
    for storage_name in image_files:
        _remove_image_file(storage_name)
    return JSONResponse({"status": "deleted", "name": row["name"]})


async def admin_reset_password(request: Request):
    require_admin(request)
    org_id = request.path_params["org_id"]
    temporary_password = secrets.token_urlsafe(18)
    token = uuid.uuid4().hex
    with connect() as c:
        org = c.execute("SELECT id, phone_key FROM orgs WHERE id=?", (org_id,)).fetchone()
        if not org:
            raise HTTPException(404, "Account not found")
        c.execute("UPDATE orgs SET pw_hash=?, token=?, must_change_password=1 WHERE id=?",
                  (hash_password(temporary_password), token, org_id))
    clear_failures(org["phone_key"])
    return JSONResponse({"temporary_password": temporary_password})


async def nearby_orgs(request: Request):
    """Directory of NGOs, markets, wedding venues and restaurants around a point."""
    lat = q_float(request, "lat", lo=-90, hi=90)
    lng = q_float(request, "lng", lo=-180, hi=180)
    if lat is None or lng is None:
        raise HTTPException(422, "lat and lng are required")
    radius = q_float(request, "radius_km", default=10, gt=0, hi=200)
    kind = q_choice(request, "kind", KINDS - {"INDIVIDUAL"})
    with connect() as c:
        rows = c.execute(
            "SELECT o.*,(SELECT AVG(r.coordination) FROM ratings r WHERE r.target_org_id=o.id) "
            "AS rating_average,(SELECT COUNT(*) FROM ratings r WHERE r.target_org_id=o.id) "
            "AS rating_count FROM orgs o WHERE o.kind != 'INDIVIDUAL'"
        ).fetchall()
    out = [public_org(r, lat, lng) for r in rows if not kind or r["kind"] == kind]
    out = merge_sort(
        [o for o in out if o["distance_km"] <= radius],
        key=lambda o: o["distance_km"],
    )
    return JSONResponse(out)


async def org_ratings(request: Request):
    org_id = request.path_params["org_id"]
    with connect() as c:
        org = c.execute("SELECT id,kind FROM orgs WHERE id=?", (org_id,)).fetchone()
        if not org or org["kind"] not in DONOR_KINDS:
            raise HTTPException(404, "Public donor ratings not found.")
        rows = c.execute(
            "SELECT id,food_condition,listing_accuracy,coordination,comment,created_at "
            "FROM ratings WHERE target_org_id=? ORDER BY created_at DESC LIMIT 20",
            (org_id,),
        ).fetchall()
    return JSONResponse([dict(row) for row in rows])


async def recommendations(request: Request):
    org_id = request.path_params["org_id"]
    radius = q_float(request, "radius_km", default=25, gt=0, hi=200)
    lat = q_float(request, "lat", lo=-90, hi=90)
    lng = q_float(request, "lng", lo=-180, hi=180)
    requested_quantity = q_float(request, "quantity", gt=0, hi=100000)
    requested_unit = q_choice(request, "unit", {"kg", "litres", "plates", "pieces"})
    max_load_kg = q_float(request, "max_load_kg", gt=0, hi=500)
    if (lat is None) != (lng is None):
        raise HTTPException(422, "lat and lng must be supplied together.")
    if requested_quantity is not None and requested_unit is None:
        raise HTTPException(422, "unit is required when quantity is supplied.")
    quantity_factors = {"kg": 1, "litres": 1, "plates": 0.4, "pieces": 0.08}
    with connect() as c:
        org = auth(c, org_id, request)
        if org["kind"] not in {"NGO", "INDIVIDUAL"}:
            raise HTTPException(403, "Recommendations are available to food receivers.")
        rows = c.execute(
            LISTING_SELECT
            + " WHERE l.status='ACTIVE' AND l.quantity_left>0 AND l.expires_at>?",
            (utcnow().isoformat(),),
        ).fetchall()
    origin_lat = org["lat"] if lat is None else lat
    origin_lng = org["lng"] if lng is None else lng
    matches = []
    for row in rows:
        listing = listing_out(row, origin_lat, origin_lng)
        distance = listing["distance_km"]
        if listing["minutes_left"] <= 0 or distance > radius:
            continue
        distance_score = max(0, 1 - distance / radius) * 35
        urgency_score = max(0, 1 - listing["minutes_left"] / (12 * 60)) * 25
        free_score = 10 if listing["is_free"] else 0
        quantity_score = 10
        quantity_reason = None
        if requested_quantity is not None:
            if listing["unit"] == requested_unit:
                coverage = min(1, listing["quantity_left"] / requested_quantity)
                quantity_score = coverage * 20
                quantity_reason = (
                    "Enough listed for your requested amount"
                    if coverage == 1 else "Less available than your requested amount"
                )
            else:
                quantity_score = 10
                quantity_reason = "Quantity uses a different unit; compare before reserving"
        load_kg = listing["quantity_left"] * quantity_factors[listing["unit"]]
        load_score = 5
        load_reason = None
        if max_load_kg is not None:
            load_fits = load_kg <= max_load_kg
            load_score = 10 if load_fits else 0
            load_reason = (
                "Estimated load fits your stated capacity"
                if load_fits else "Estimated load exceeds your stated capacity"
            )
        score = distance_score + urgency_score + free_score + quantity_score + load_score
        reasons = []
        if distance <= min(5, radius):
            reasons.append("Nearby pickup")
        if listing["minutes_left"] <= 3 * 60:
            reasons.append("Pickup window closing")
        if listing["is_free"]:
            reasons.append("Free food")
        if quantity_reason:
            reasons.append(quantity_reason)
        if load_reason:
            reasons.append(load_reason)
        if not reasons:
            reasons.append("Available in your area")
        matches.append({
            **listing,
            "match_score": round(score),
            "match_reasons": reasons,
            "estimated_load_kg": round(load_kg, 1),
        })
    matches = merge_sort(matches, key=lambda listing: (-listing["match_score"], listing["minutes_left"]))
    return JSONResponse(matches[:50])


async def public_impact(request: Request):
    with connect() as c:
        active_donors = c.execute(
            "SELECT COUNT(*) FROM orgs WHERE kind IN ('MARKET_VENDOR','WEDDING_VENUE','RESTAURANT')"
        ).fetchone()[0]
        active_receivers = c.execute(
            "SELECT COUNT(*) FROM orgs WHERE kind IN ('NGO','INDIVIDUAL')"
        ).fetchone()[0]
        completed_pickups = c.execute(
            "SELECT COUNT(*) FROM claims WHERE status='COMPLETED'"
        ).fetchone()[0]
        rescued = c.execute(
            "SELECT l.unit, SUM(c.quantity) AS quantity FROM claims c "
            "JOIN listings l ON l.id=c.listing_id WHERE c.status='COMPLETED' "
            "GROUP BY l.unit ORDER BY l.unit"
        ).fetchall()
        plate_servings = c.execute(
            "SELECT COALESCE(SUM(c.quantity),0) FROM claims c "
            "JOIN listings l ON l.id=c.listing_id "
            "WHERE c.status='COMPLETED' AND l.unit='plates'"
        ).fetchone()[0]
    return JSONResponse({
        "completed_pickups": completed_pickups,
        "active_donors": active_donors,
        "active_receivers": active_receivers,
        "rescued_quantity_by_unit": [
            {"unit": row["unit"], "quantity": float(row["quantity"])} for row in rescued
        ],
        "plate_servings": float(plate_servings),
        "plate_servings_note": "Counts completed quantities listed in plates; other units are not converted.",
    })


async def org_notifications(request: Request):
    org_id = request.path_params["org_id"]
    with connect() as c:
        auth(c, org_id, request)
        rows = c.execute(
            "SELECT id,kind,title,body,listing_id,claim_id,created_at,read_at "
            "FROM notifications WHERE org_id=? ORDER BY created_at DESC LIMIT 50",
            (org_id,),
        ).fetchall()
        unread = c.execute(
            "SELECT COUNT(*) FROM notifications WHERE org_id=? AND read_at IS NULL",
            (org_id,),
        ).fetchone()[0]
    return JSONResponse({"items": [dict(row) for row in rows], "unread_count": unread})


async def mark_notification_read(request: Request):
    org_id, notification_id = request.path_params["org_id"], request.path_params["notification_id"]
    with connect() as c:
        auth(c, org_id, request)
        updated = c.execute(
            "UPDATE notifications SET read_at=? WHERE id=? AND org_id=? AND read_at IS NULL",
            (utcnow().isoformat(), notification_id, org_id),
        )
        if not updated.rowcount and not c.execute(
            "SELECT 1 FROM notifications WHERE id=? AND org_id=?",
            (notification_id, org_id),
        ).fetchone():
            raise HTTPException(404, "Notification not found.")
    return JSONResponse({"status": "read"})


async def submit_report(request: Request):
    org_id = request.path_params["org_id"]
    p = await read_body(request, ReportCreate)
    with connect() as c:
        auth(c, org_id, request)
        if p.subject_type == "LISTING":
            listing = c.execute(
                "SELECT id,org_id FROM listings WHERE id=?", (p.subject_id,),
            ).fetchone()
            if not listing:
                raise HTTPException(404, "Listing not found.")
            if listing["org_id"] == org_id:
                raise HTTPException(422, "You cannot report your own listing.")
            listing_id, rating_id = p.subject_id, None
        else:
            rating = c.execute(
                "SELECT id,reviewer_org_id FROM ratings WHERE id=?", (p.subject_id,),
            ).fetchone()
            if not rating:
                raise HTTPException(404, "Rating not found.")
            if rating["reviewer_org_id"] == org_id:
                raise HTTPException(422, "You cannot report your own rating.")
            listing_id, rating_id = None, p.subject_id
        existing = c.execute(
            "SELECT 1 FROM user_reports WHERE reporter_org_id=? "
            "AND ((listing_id IS NOT NULL AND listing_id=?) OR (rating_id IS NOT NULL AND rating_id=?))",
            (org_id, listing_id, rating_id),
        ).fetchone()
        if existing:
            raise HTTPException(409, "You have already reported this item.")
        c.execute(
            "INSERT INTO user_reports "
            "(id,reporter_org_id,listing_id,rating_id,reason,details,created_at) VALUES (?,?,?,?,?,?,?)",
            (new_id("rpt"), org_id, listing_id, rating_id, p.reason,
             p.details.strip(), utcnow().isoformat()),
        )
    return JSONResponse({"status": "received"}, status_code=201)


async def optimize_pickups(request: Request):
    org_id = request.path_params["org_id"]
    p = await read_body(request, RoutePlanRequest)
    with connect() as c:
        org = auth(c, org_id, request)
        if org["kind"] != "NGO":
            raise HTTPException(403, "Only NGO accounts can optimize a multi-pickup route.")
        placeholders = ",".join("?" for _ in p.listing_ids)
        rows = c.execute(
            LISTING_SELECT
            + f" WHERE l.id IN ({placeholders}) AND l.status='ACTIVE' "
              "AND l.quantity_left>0 AND l.expires_at>?",
            (*p.listing_ids, utcnow().isoformat()),
        ).fetchall()
        if len(rows) != len(p.listing_ids):
            raise HTTPException(409, "One or more selected listings are unavailable or expired.")
        by_id = {row["id"]: row for row in rows}
        selected = [by_id[listing_id] for listing_id in p.listing_ids]
        if any(row["org_id"] == org_id for row in selected):
            raise HTTPException(422, "An NGO cannot plan a pickup from its own location.")
        stops = [
            {
                "id": row["id"],
                "title": row["title"],
                "donor_name": row["donor_name"],
                "address": row["address"],
                "lat": row["lat"],
                "lng": row["lng"],
                "image_id": row["image_id"],
            }
            for row in selected
        ]
        destination = {
            "id": org_id,
            "name": org["name"],
            "address": org["address"],
            "lat": org["lat"],
            "lng": org["lng"],
        }

    points = [
        {"lat": destination["lat"], "lng": destination["lng"]},
        *({"lat": stop["lat"], "lng": stop["lng"]} for stop in stops),
    ]
    try:
        matrix = await road_distance_matrix(points)
        full_order, matrix_distance = optimize_order(matrix, 0)
    except RoutingUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except NoRoadRoute as exc:
        raise HTTPException(422, str(exc)) from exc
    except OptimizerUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except RouteOptimizationError as exc:
        raise HTTPException(422, str(exc)) from exc

    ordered_stops = [stops[index - 1] for index in full_order[1:-1]]
    ordered_points = [points[0], *(points[index] for index in full_order[1:-1]), points[0]]
    geometry = None
    duration_seconds = None
    distance_meters = matrix_distance
    geometry_message = None
    try:
        route = await road_route(ordered_points)
        geometry = route["geometry"]
        duration_seconds = route["duration_seconds"]
        distance_meters = route["distance_meters"]
    except (RoutingUnavailable, NoRoadRoute) as exc:
        geometry_message = (
            "Optimized order and road distance are available, but route geometry is unavailable."
        )

    return JSONResponse({
        "stops": [
            {**stop, "order": index + 1}
            for index, stop in enumerate(ordered_stops)
        ],
        "destination": destination,
        "geometry": geometry,
        "geometry_available": geometry is not None,
        "geometry_message": geometry_message,
        "distance_meters": distance_meters,
        "distance_source": "OSRM road network",
        "duration_seconds": duration_seconds,
    })


# ---------------------------------------------------------------- listings
async def create_listing(request: Request):
    org_id = request.path_params["org_id"]
    p = await read_body(request, ListingCreate)
    item = sl.BY_KEY.get(p.item_key)
    if not item:
        raise HTTPException(422, f"Unknown item_key '{p.item_key}'")
    if p.market_price_per_unit is not None and p.market_price_per_unit < p.price_per_unit:
        raise HTTPException(422, "Market price cannot be lower than your price")
    now = utcnow()
    prepared = p.prepared_at or now
    if prepared.tzinfo is None:
        prepared = prepared.replace(tzinfo=now.tzinfo)
    if prepared > now + timedelta(minutes=5):
        raise HTTPException(422, "prepared_at cannot be in the future")
    prepared = min(prepared, now)
    expires = sl.compute_expiry(item, prepared, p.storage, p.safe_hours_override)
    if expires <= now + timedelta(minutes=15):
        raise HTTPException(422, "This food has too little time left in the handling-guidance window to list (under 15 minutes).")

    with connect() as c:
        org = auth(c, org_id, request)
        if org["kind"] not in DONOR_KINDS:
            raise HTTPException(403, "Only markets, wedding venues and restaurants can share surplus food")
        if p.image_id and not c.execute(
            "SELECT 1 FROM food_images WHERE id=? AND org_id=? AND listing_id IS NULL",
            (p.image_id, org_id),
        ).fetchone():
            raise HTTPException(422, "Upload a new food image before attaching it to this listing.")
        lid = new_id("lst")
        c.execute(
            "INSERT INTO listings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (lid, org_id, p.item_key, (p.title or item.label).strip(), p.description.strip(),
             p.quantity, p.quantity, p.unit, p.price_per_unit, p.market_price_per_unit,
             int(item.veg if p.is_veg is None else p.is_veg), p.storage, prepared.isoformat(),
             expires.isoformat(), org["address"], org["lat"], org["lng"],
             "ACTIVE", now.isoformat()))
        if p.image_id:
            attached = c.execute(
                "UPDATE food_images SET listing_id=? WHERE id=? AND org_id=? AND listing_id IS NULL",
                (lid, p.image_id, org_id),
            )
            if not attached.rowcount:
                raise HTTPException(409, "That food image has already been attached to another listing.")
        c.execute(
            "INSERT INTO listing_safety "
            "(listing_id,packaging_intact,clean_handling,no_visible_spoilage,temperature_c) "
            "VALUES (?,?,?,?,?)",
            (lid, int(p.packaging_intact), int(p.clean_handling),
             int(p.no_visible_spoilage), p.temperature_c),
        )
        recipients = c.execute(
            "SELECT id,lat,lng FROM orgs WHERE kind IN ('NGO','INDIVIDUAL')"
        ).fetchall()
        for recipient in recipients:
            if haversine_km(recipient["lat"], recipient["lng"], org["lat"], org["lng"]) <= 25:
                create_notification(
                    c, recipient["id"], "NEW_LISTING", "New surplus food nearby",
                    f"{p.title or item.label} is available from {org['name']}.",
                    listing_id=lid,
                )
        row = c.execute(LISTING_SELECT + " WHERE l.id=?", (lid,)).fetchone()
    return JSONResponse(listing_out(row), status_code=201)


async def my_listings(request: Request):
    org_id = request.path_params["org_id"]
    with connect() as c:
        auth(c, org_id, request)
        rows = c.execute(LISTING_SELECT + " WHERE l.org_id=? ORDER BY l.created_at DESC", (org_id,)).fetchall()
    return JSONResponse([listing_out(r) for r in rows])


async def org_listings(request: Request):
    return await (create_listing(request) if request.method == "POST" else my_listings(request))


async def list_listings(request: Request):
    """Live, unexpired surplus listings. With lat/lng they are filtered to the radius and carry distance_km."""
    lat = q_float(request, "lat", lo=-90, hi=90)
    lng = q_float(request, "lng", lo=-180, hi=180)
    radius = q_float(request, "radius_km", default=10, gt=0, hi=200)
    group = q_choice(request, "group", {"COOKED", "RAW"})
    donor_kind = q_choice(request, "donor_kind", DONOR_KINDS)
    sort = q_choice(request, "sort", {"auto", "nearest", "soonest"}, "auto")
    veg_only, free_only = q_bool(request, "veg_only"), q_bool(request, "free_only")
    have_loc = lat is not None and lng is not None

    with connect() as c:
        rows = c.execute(LISTING_SELECT + " WHERE l.status='ACTIVE' AND l.quantity_left > 0 AND l.expires_at > ?",
                         (utcnow().isoformat(),)).fetchall()
    out = [listing_out(r, lat, lng) if have_loc else listing_out(r) for r in rows]
    out = [o for o in out if o["minutes_left"] > 0
           and (not have_loc or o["distance_km"] <= radius)
           and (not group or o["group"] == group)
           and (not veg_only or o["is_veg"])
           and (not free_only or o["is_free"])
           and (not donor_kind or o["donor_kind"] == donor_kind)]
    if have_loc and sort in ("auto", "nearest"):
        out = merge_sort(out, key=lambda o: (o["distance_km"], o["minutes_left"]))
    else:
        out = merge_sort(out, key=lambda o: o["minutes_left"])
    return JSONResponse(out)


async def get_listing(request: Request):
    with connect() as c:
        row = c.execute(LISTING_SELECT + " WHERE l.id=?", (request.path_params["listing_id"],)).fetchone()
    if not row:
        raise HTTPException(404, "Listing not found")
    return JSONResponse(listing_out(row))


async def close_listing(request: Request):
    org_id, lid = request.path_params["org_id"], request.path_params["listing_id"]
    with connect() as c:
        auth(c, org_id, request)
        cur = c.execute("UPDATE listings SET status='CLOSED' WHERE id=? AND org_id=?", (lid, org_id))
        if cur.rowcount == 0:
            raise HTTPException(404, "Listing not found")
    return JSONResponse({"status": "CLOSED"})


async def update_listing(request: Request):
    org_id, listing_id = request.path_params["org_id"], request.path_params["listing_id"]
    p = await read_body(request, ListingCreate)
    item = sl.BY_KEY.get(p.item_key)
    if not item:
        raise HTTPException(422, f"Unknown item_key '{p.item_key}'")
    if p.market_price_per_unit is not None and p.market_price_per_unit < p.price_per_unit:
        raise HTTPException(422, "Market price cannot be lower than your price")
    now = utcnow()
    prepared = p.prepared_at or now
    if prepared.tzinfo is None:
        prepared = prepared.replace(tzinfo=now.tzinfo)
    if prepared > now + timedelta(minutes=5):
        raise HTTPException(422, "prepared_at cannot be in the future")
    prepared = min(prepared, now)
    expires = sl.compute_expiry(item, prepared, p.storage, p.safe_hours_override)
    if expires <= now + timedelta(minutes=15):
        raise HTTPException(422, "This food has too little time left in the handling-guidance window to keep listed (under 15 minutes).")

    old_image_to_remove = None
    with connect() as c:
        org = auth(c, org_id, request)
        if org["kind"] not in DONOR_KINDS:
            raise HTTPException(403, "Only donors can edit listings")
        listing = c.execute("SELECT * FROM listings WHERE id=? AND org_id=?", (listing_id, org_id)).fetchone()
        if not listing:
            raise HTTPException(404, "Listing not found")
        if listing["status"] != "ACTIVE" or parse_ts(listing["expires_at"]) <= now:
            raise HTTPException(409, "Only active, unexpired listings can be edited")
        committed = listing["quantity"] - listing["quantity_left"]
        if p.quantity < committed:
            raise HTTPException(409, f"Quantity cannot be lower than the {committed:g} already reserved or picked up")
        if committed and (
            p.item_key != listing["item_key"]
            or p.unit != listing["unit"]
            or p.storage != listing["storage"]
            or prepared != parse_ts(listing["prepared_at"])
        ):
            raise HTTPException(409, "Food type, unit, storage and preparation time cannot change after reservations")
        current_image = c.execute(
            "SELECT id,storage_name FROM food_images WHERE listing_id=?", (listing_id,),
        ).fetchone()
        if "image_id" in p.model_fields_set and p.image_id != (current_image["id"] if current_image else None):
            if p.image_id and not c.execute(
                "SELECT 1 FROM food_images WHERE id=? AND org_id=? AND listing_id IS NULL",
                (p.image_id, org_id),
            ).fetchone():
                raise HTTPException(422, "Upload a new food image before attaching it to this listing.")
            if current_image:
                old_image_to_remove = current_image["storage_name"]
                c.execute("DELETE FROM food_images WHERE id=?", (current_image["id"],))
            if p.image_id:
                attached = c.execute(
                    "UPDATE food_images SET listing_id=? WHERE id=? AND org_id=? AND listing_id IS NULL",
                    (listing_id, p.image_id, org_id),
                )
                if not attached.rowcount:
                    raise HTTPException(409, "That food image has already been attached to another listing.")
        c.execute(
            """UPDATE listings SET item_key=?, title=?, description=?, quantity=?, quantity_left=?,
               unit=?, price_per_unit=?, market_price_per_unit=?, is_veg=?, storage=?,
               prepared_at=?, expires_at=?, address=?, lat=?, lng=?
               WHERE id=? AND org_id=?""",
            (p.item_key, (p.title or item.label).strip(), p.description.strip(), p.quantity,
             p.quantity - committed, p.unit, p.price_per_unit, p.market_price_per_unit,
             int(item.veg if p.is_veg is None else p.is_veg), p.storage, prepared.isoformat(),
             expires.isoformat(), org["address"], org["lat"], org["lng"], listing_id, org_id),
        )
        c.execute(
            "INSERT INTO listing_safety "
            "(listing_id,packaging_intact,clean_handling,no_visible_spoilage,temperature_c) "
            "VALUES (?,?,?,?,?) ON CONFLICT(listing_id) DO UPDATE SET "
            "packaging_intact=excluded.packaging_intact, clean_handling=excluded.clean_handling, "
            "no_visible_spoilage=excluded.no_visible_spoilage, temperature_c=excluded.temperature_c",
            (listing_id, int(p.packaging_intact), int(p.clean_handling),
             int(p.no_visible_spoilage), p.temperature_c),
        )
        row = c.execute(LISTING_SELECT + " WHERE l.id=?", (listing_id,)).fetchone()
    if old_image_to_remove:
        _remove_image_file(old_image_to_remove)
    return JSONResponse(listing_out(row))


async def delete_listing(request: Request):
    org_id, listing_id = request.path_params["org_id"], request.path_params["listing_id"]
    image_to_remove = None
    with connect() as c:
        org = auth(c, org_id, request)
        if org["kind"] not in DONOR_KINDS:
            raise HTTPException(403, "Only donors can delete listings")
        image = c.execute(
            "SELECT storage_name FROM food_images WHERE listing_id=?", (listing_id,),
        ).fetchone()
        deleted = c.execute(
            """DELETE FROM listings WHERE id=? AND org_id=?
               AND NOT EXISTS (SELECT 1 FROM claims WHERE listing_id=?)""",
            (listing_id, org_id, listing_id),
        )
        if not deleted.rowcount:
            listing = c.execute("SELECT id FROM listings WHERE id=? AND org_id=?", (listing_id, org_id)).fetchone()
            if not listing:
                raise HTTPException(404, "Listing not found")
            raise HTTPException(409, "This listing has reservation history; take it down instead to preserve records")
        if image:
            image_to_remove = image["storage_name"]
    if image_to_remove:
        _remove_image_file(image_to_remove)
    return JSONResponse({"status": "deleted"})


# ---------------------------------------------------------------- claims (reservations)
async def reserve(request: Request):
    listing_id = request.path_params["listing_id"]
    org_id = request.query_params.get("org_id")
    if not org_id:
        raise HTTPException(422, "org_id is required")
    p = await read_body(request, ClaimCreate)
    with connect() as c:
        me = auth(c, org_id, request)
        l = c.execute("SELECT * FROM listings WHERE id=?", (listing_id,)).fetchone()
        if not l or l["status"] != "ACTIVE":
            raise HTTPException(404, "Listing not available")
        if l["org_id"] == me["id"]:
            raise HTTPException(400, "You cannot reserve your own listing")
        if parse_ts(l["expires_at"]) <= utcnow():
            raise HTTPException(410, "This food is past the handling-guidance window")
        # The stock check and duplicate check share the atomic update.
        reservation_time = utcnow()
        cur = c.execute("UPDATE listings SET quantity_left = quantity_left - ? "
                        "WHERE id=? AND status='ACTIVE' AND expires_at>? AND quantity_left >= ? AND NOT EXISTS "
                        "(SELECT 1 FROM claims WHERE listing_id=? AND org_id=? "
                        "AND status IN ('RESERVED','CONFIRMED'))",
                        (p.quantity, listing_id, reservation_time.isoformat(), p.quantity, listing_id, org_id))
        if cur.rowcount == 0:
            if c.execute(
                "SELECT 1 FROM claims WHERE listing_id=? AND org_id=? "
                "AND status IN ('RESERVED','CONFIRMED')",
                (listing_id, org_id),
            ).fetchone():
                raise HTTPException(409, "You already have an active reservation for this listing")
            current = c.execute(
                "SELECT status, quantity_left, expires_at FROM listings WHERE id=?", (listing_id,),
            ).fetchone()
            if not current or current["status"] != "ACTIVE":
                raise HTTPException(404, "Listing not available")
            if parse_ts(current["expires_at"]) <= utcnow():
                raise HTTPException(410, "This food is past the handling-guidance window")
            raise HTTPException(409, f"Only {current['quantity_left']:g} {l['unit']} left")
        cid = new_id("clm")
        c.execute(
            "INSERT INTO claims (id, listing_id, org_id, quantity, total_price, code, status, created_at) "
            "VALUES (?,?,?,?,?,?,?,?)",
            (cid, listing_id, me["id"], p.quantity, round(p.quantity * l["price_per_unit"], 2),
             f"{random.randint(0, 9999):04d}", "RESERVED", utcnow().isoformat()))
        claim = c.execute("SELECT * FROM claims WHERE id=?", (cid,)).fetchone()
        create_notification(
            c, l["org_id"], "NEW_RESERVATION", "Food reserved",
            f"{me['name']} reserved {p.quantity:g} {l['unit']} of {l['title']}.",
            listing_id=listing_id, claim_id=cid,
        )
        return JSONResponse(claim_out(c, claim, org_id), status_code=201)


async def my_claims(request: Request):
    """Reservations I made (as NGO / individual)."""
    org_id = request.path_params["org_id"]
    with connect() as c:
        auth(c, org_id, request)
        rows = c.execute("SELECT * FROM claims WHERE org_id=? ORDER BY created_at DESC", (org_id,)).fetchall()
        return JSONResponse([claim_out(c, r, org_id) for r in rows])


async def incoming_claims(request: Request):
    """Reservations made on my listings (as donor)."""
    org_id = request.path_params["org_id"]
    with connect() as c:
        auth(c, org_id, request)
        rows = c.execute("""SELECT c.* FROM claims c JOIN listings l ON l.id=c.listing_id
                            WHERE l.org_id=? ORDER BY c.created_at DESC""", (org_id,)).fetchall()
        return JSONResponse([claim_out(c, r, org_id) for r in rows])


def set_claim(request: Request, action: str):
    org_id, claim_id = request.path_params["org_id"], request.path_params["claim_id"]
    with connect() as c:
        auth(c, org_id, request)
        cl = c.execute("SELECT c.*, l.org_id AS donor_id FROM claims c JOIN listings l ON l.id=c.listing_id "
                       "WHERE c.id=?", (claim_id,)).fetchone()
        if not cl:
            raise HTTPException(404, "Reservation not found")
        is_donor, is_receiver = cl["donor_id"] == org_id, cl["org_id"] == org_id
        if action == "confirm":
            if not is_donor:
                raise HTTPException(403, "Only the donor can confirm this reservation")
            if cl["status"] != "RESERVED":
                raise HTTPException(409, f"Reservation is already {cl['status']}")
            c.execute("UPDATE claims SET status='CONFIRMED' WHERE id=?", (claim_id,))
            target_org_id = cl["org_id"]
            notification_title = "Reservation confirmed"
            notification_body = "The donor confirmed your food reservation."
        elif action == "pickup":
            if not is_donor:
                raise HTTPException(403, "Only the donor can confirm pickup")
            if cl["status"] not in {"RESERVED", "CONFIRMED"}:
                raise HTTPException(409, f"Reservation is already {cl['status']}")
            c.execute("UPDATE claims SET status='PICKED_UP', picked_up_at=? WHERE id=?",
                      (utcnow().isoformat(), claim_id))
            target_org_id = cl["org_id"]
            notification_title = "Food marked as picked up"
            notification_body = "The donor marked your reservation as picked up."
        elif action == "complete":
            if not is_receiver:
                raise HTTPException(403, "Only the receiver can mark a reservation completed")
            if cl["status"] != "PICKED_UP":
                raise HTTPException(409, "A reservation must be picked up before it can be completed")
            c.execute("UPDATE claims SET status='COMPLETED', completed_at=? WHERE id=?",
                      (utcnow().isoformat(), claim_id))
            target_org_id = cl["donor_id"]
            notification_title = "Pickup completed"
            notification_body = "The receiver marked this food pickup as completed. You can now leave a rating."
        else:
            if not (is_donor or is_receiver):
                raise HTTPException(403, "Not your reservation")
            if cl["status"] not in {"RESERVED", "CONFIRMED"}:
                raise HTTPException(409, f"Reservation is already {cl['status']}")
            c.execute("UPDATE claims SET status='CANCELLED', cancelled_at=? WHERE id=?",
                      (utcnow().isoformat(), claim_id))
            c.execute("UPDATE listings SET quantity_left = quantity_left + ? WHERE id=?",
                      (cl["quantity"], cl["listing_id"]))
            target_org_id = cl["org_id"] if is_donor else cl["donor_id"]
            notification_title = "Reservation cancelled"
            notification_body = "The other participant cancelled this reservation."
        create_notification(
            c, target_org_id, f"CLAIM_{action.upper()}", notification_title, notification_body,
            listing_id=cl["listing_id"], claim_id=claim_id,
        )
        updated_claim = c.execute("SELECT * FROM claims WHERE id=?", (claim_id,)).fetchone()
        return JSONResponse(claim_out(c, updated_claim, org_id))


async def rate_claim(request: Request):
    org_id, claim_id = request.path_params["org_id"], request.path_params["claim_id"]
    p = await read_body(request, RatingCreate)
    with connect() as c:
        auth(c, org_id, request)
        claim = c.execute(
            "SELECT c.id,c.org_id AS receiver_id,c.status,l.org_id AS donor_id "
            "FROM claims c JOIN listings l ON l.id=c.listing_id WHERE c.id=?",
            (claim_id,),
        ).fetchone()
        if not claim:
            raise HTTPException(404, "Reservation not found.")
        if claim["status"] != "COMPLETED":
            raise HTTPException(409, "Ratings are available after a pickup is completed.")
        if org_id == claim["receiver_id"]:
            target_id = claim["donor_id"]
            if p.food_condition is None or p.listing_accuracy is None:
                raise HTTPException(422, "Receivers must rate food condition and listing accuracy.")
        elif org_id == claim["donor_id"]:
            target_id = claim["receiver_id"]
            if p.food_condition is not None or p.listing_accuracy is not None:
                raise HTTPException(422, "Donors can rate pickup coordination only.")
        else:
            raise HTTPException(403, "Only participants in this completed pickup can leave a rating.")
        if c.execute(
            "SELECT 1 FROM ratings WHERE claim_id=? AND reviewer_org_id=?",
            (claim_id, org_id),
        ).fetchone():
            raise HTTPException(409, "You have already rated this pickup.")
        try:
            c.execute(
                "INSERT INTO ratings "
                "(id,claim_id,reviewer_org_id,target_org_id,food_condition,listing_accuracy,coordination,comment,created_at) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (new_id("rat"), claim_id, org_id, target_id, p.food_condition,
                 p.listing_accuracy, p.coordination, p.comment.strip(), utcnow().isoformat()),
            )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(409, "You have already rated this pickup.") from exc
        summary = c.execute(
            "SELECT AVG(coordination) AS average,COUNT(*) AS count FROM ratings WHERE target_org_id=?",
            (target_id,),
        ).fetchone()
    return JSONResponse({
        "status": "rated",
        "target_rating": round(float(summary["average"]), 1),
        "rating_count": int(summary["count"]),
    }, status_code=201)


async def mark_picked_up(request: Request):
    return set_claim(request, "pickup")


async def confirm_claim(request: Request):
    return set_claim(request, "confirm")


async def complete_claim(request: Request):
    return set_claim(request, "complete")


async def cancel_claim(request: Request):
    return set_claim(request, "cancel")


# ---------------------------------------------------------------- app
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


@asynccontextmanager
async def lifespan(app):
    initialize_app()
    yield


def initialize_app():
    init_db()
    if os.environ.get("BHOJAN_SEED", "1") == "1":
        from seed import seed_if_empty
        seed_if_empty()


routes = [
    Route("/api/health", health),
    Route("/api/catalog", catalog),
    Route("/api/areas", areas),
    Route("/api/impact", public_impact),
    Route("/api/orgs", register, methods=["POST"]),
    Route("/api/login", login, methods=["POST"]),
    Route("/api/orgs/{org_id}/password", change_password, methods=["POST"]),
    Route("/api/orgs/{org_id}/profile", update_profile, methods=["PUT"]),
    Route("/api/orgs/{org_id}/food-images", upload_food_image, methods=["POST"]),
    Route("/api/media/{image_id}", media_file),
    Route("/api/admin/login", admin_login, methods=["POST"]),
    Route("/api/admin/accounts", admin_accounts),
    Route("/api/admin/reports", admin_daily_reports),
    Route("/api/admin/reports/{report_date}/pdf", admin_daily_report_pdf),
    Route("/api/admin/flags", admin_flags),
    Route("/api/admin/flags/{report_id}/resolve", admin_resolve_flag, methods=["POST"]),
    Route("/api/admin/analytics", admin_analytics),
    Route("/api/admin/accounts/{org_id}", admin_delete_account, methods=["DELETE"]),
    Route("/api/admin/accounts/{org_id}/password-reset", admin_reset_password, methods=["POST"]),
    Route("/api/orgs/nearby", nearby_orgs),
    Route("/api/orgs/{org_id}/ratings", org_ratings),
    Route("/api/orgs/{org_id}/recommendations", recommendations),
    Route("/api/orgs/{org_id}/notifications", org_notifications),
    Route("/api/orgs/{org_id}/notifications/{notification_id}/read", mark_notification_read, methods=["PUT"]),
    Route("/api/orgs/{org_id}/reports", submit_report, methods=["POST"]),
    Route("/api/orgs/{org_id}/route-plan", optimize_pickups, methods=["POST"]),
    Route("/api/orgs/{org_id}/listings", org_listings, methods=["GET", "POST"]),
    Route("/api/orgs/{org_id}/listings/{listing_id}", update_listing, methods=["PUT"]),
    Route("/api/orgs/{org_id}/listings/{listing_id}", delete_listing, methods=["DELETE"]),
    Route("/api/orgs/{org_id}/listings/{listing_id}/close", close_listing, methods=["POST"]),
    Route("/api/orgs/{org_id}/claims", my_claims),
    Route("/api/orgs/{org_id}/incoming-claims", incoming_claims),
    Route("/api/orgs/{org_id}/claims/{claim_id}/confirm", confirm_claim, methods=["POST"]),
    Route("/api/orgs/{org_id}/claims/{claim_id}/pickup", mark_picked_up, methods=["POST"]),
    Route("/api/orgs/{org_id}/claims/{claim_id}/complete", complete_claim, methods=["POST"]),
    Route("/api/orgs/{org_id}/claims/{claim_id}/cancel", cancel_claim, methods=["POST"]),
    Route("/api/orgs/{org_id}/claims/{claim_id}/ratings", rate_claim, methods=["POST"]),
    Route("/api/listings", list_listings),
    Route("/api/listings/{listing_id}", get_listing),
    Route("/api/listings/{listing_id}/claims", reserve, methods=["POST"]),
]
if FRONTEND.exists():  # mounted last so /api routes win
    routes.append(Mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend"))

app = Starlette(
    routes=routes,
    lifespan=lifespan,
    exception_handlers={HTTPException: http_error},
    middleware=[Middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])],
)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
