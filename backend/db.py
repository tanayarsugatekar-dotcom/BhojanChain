import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path


def db_path() -> str:
    return os.environ.get("BHOJAN_DB", str(Path(__file__).parent / "bhojanchain.db"))


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def parse_ts(s: str) -> datetime:
    d = datetime.fromisoformat(s)
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


SCHEMA = """
CREATE TABLE IF NOT EXISTS orgs (
    id         TEXT PRIMARY KEY,
    token      TEXT NOT NULL,
    name       TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('MARKET_VENDOR','WEDDING_VENUE','RESTAURANT','NGO','INDIVIDUAL')),
    phone      TEXT NOT NULL,
    address    TEXT NOT NULL DEFAULT '',
    lat        REAL NOT NULL,
    lng        REAL NOT NULL,
    created_at TEXT NOT NULL,
    pw_hash    TEXT NOT NULL DEFAULT '',
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1)),
    area_name  TEXT NOT NULL DEFAULT '',
    pincode    TEXT NOT NULL DEFAULT '',
    phone_key  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS listings (
    id                   TEXT PRIMARY KEY,
    org_id               TEXT NOT NULL REFERENCES orgs(id),
    item_key             TEXT NOT NULL,
    title                TEXT NOT NULL,
    description          TEXT NOT NULL DEFAULT '',
    quantity             REAL NOT NULL CHECK (quantity > 0),
    quantity_left        REAL NOT NULL CHECK (quantity_left >= 0),
    unit                 TEXT NOT NULL,
    price_per_unit       REAL NOT NULL DEFAULT 0 CHECK (price_per_unit >= 0),
    market_price_per_unit REAL,
    is_veg               INTEGER NOT NULL DEFAULT 1,
    storage              TEXT NOT NULL CHECK (storage IN ('ROOM','COLD')),
    prepared_at          TEXT NOT NULL,
    expires_at           TEXT NOT NULL,
    address              TEXT NOT NULL DEFAULT '',
    lat                  REAL NOT NULL,
    lng                  REAL NOT NULL,
    status               TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','CLOSED')),
    created_at           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listings_active ON listings(status, expires_at);

CREATE TABLE IF NOT EXISTS claims (
    id          TEXT PRIMARY KEY,
    listing_id  TEXT NOT NULL REFERENCES listings(id),
    org_id      TEXT NOT NULL REFERENCES orgs(id),
    quantity    REAL NOT NULL CHECK (quantity > 0),
    total_price REAL NOT NULL DEFAULT 0,
    code        TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED','CONFIRMED','PICKED_UP','COMPLETED','CANCELLED')),
    created_at  TEXT NOT NULL,
    picked_up_at TEXT,
    cancelled_at TEXT,
    completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_claims_listing ON claims(listing_id);
CREATE INDEX IF NOT EXISTS idx_claims_org ON claims(org_id);

CREATE TABLE IF NOT EXISTS food_images (
    id         TEXT PRIMARY KEY,
    org_id     TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    listing_id TEXT UNIQUE REFERENCES listings(id) ON DELETE CASCADE,
    storage_name TEXT NOT NULL UNIQUE,
    mime_type  TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
    size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_food_images_pending ON food_images(org_id, listing_id);

CREATE TABLE IF NOT EXISTS listing_safety (
    listing_id TEXT PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
    packaging_intact INTEGER NOT NULL DEFAULT 0 CHECK (packaging_intact IN (0,1)),
    clean_handling INTEGER NOT NULL DEFAULT 0 CHECK (clean_handling IN (0,1)),
    no_visible_spoilage INTEGER NOT NULL DEFAULT 0 CHECK (no_visible_spoilage IN (0,1)),
    temperature_c REAL
);

CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY,
    claim_id TEXT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    reviewer_org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    target_org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    food_condition INTEGER CHECK (food_condition BETWEEN 1 AND 5),
    listing_accuracy INTEGER CHECK (listing_accuracy BETWEEN 1 AND 5),
    coordination INTEGER NOT NULL CHECK (coordination BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE (claim_id, reviewer_org_id)
);
CREATE INDEX IF NOT EXISTS idx_ratings_target ON ratings(target_org_id);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    listing_id TEXT REFERENCES listings(id) ON DELETE CASCADE,
    claim_id TEXT REFERENCES claims(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notifications_org ON notifications(org_id, created_at);

CREATE TABLE IF NOT EXISTS user_reports (
    id TEXT PRIMARY KEY,
    reporter_org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    listing_id TEXT REFERENCES listings(id) ON DELETE CASCADE,
    rating_id TEXT REFERENCES ratings(id) ON DELETE CASCADE,
    reason TEXT NOT NULL CHECK (reason IN ('SAFETY_CONCERN','INACCURATE','ABUSIVE','OTHER')),
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','REVIEWED')),
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    CHECK ((listing_id IS NOT NULL AND rating_id IS NULL) OR (listing_id IS NULL AND rating_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_user_reports_status ON user_reports(status, created_at);

CREATE TABLE IF NOT EXISTS daily_reports (
    report_date   TEXT PRIMARY KEY,
    generated_at  TEXT NOT NULL,
    new_accounts  INTEGER NOT NULL,
    new_listings  INTEGER NOT NULL,
    reservations  INTEGER NOT NULL,
    picked_up     INTEGER NOT NULL,
    cancelled     INTEGER NOT NULL
);

"""


@contextmanager
def connect():
    conn = sqlite3.connect(db_path(), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def phone_key(phone: str) -> str:
    """Last 10 digits, so '+91 98200-11223' and '09820011223' are the same account."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    return digits[-10:]


def init_db() -> None:
    with connect() as c:
        c.executescript(SCHEMA)
        c.execute("BEGIN IMMEDIATE")
        c.execute("DROP TABLE IF EXISTS otp_requests")
        cols = {r["name"] for r in c.execute("PRAGMA table_info(orgs)")}
        if "pw_hash" not in cols:  # database created by an older version
            c.execute("ALTER TABLE orgs ADD COLUMN pw_hash TEXT NOT NULL DEFAULT ''")
        if "must_change_password" not in cols:
            c.execute("ALTER TABLE orgs ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0")
        if "area_name" not in cols:
            c.execute("ALTER TABLE orgs ADD COLUMN area_name TEXT NOT NULL DEFAULT ''")
        if "pincode" not in cols:
            c.execute("ALTER TABLE orgs ADD COLUMN pincode TEXT NOT NULL DEFAULT ''")
        if "phone_key" not in cols:
            c.execute("ALTER TABLE orgs ADD COLUMN phone_key TEXT NOT NULL DEFAULT ''")
            for r in c.execute("SELECT id, phone FROM orgs").fetchall():
                c.execute("UPDATE orgs SET phone_key=? WHERE id=?", (phone_key(r["phone"]), r["id"]))
        c.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_orgs_phone ON orgs(phone_key) WHERE phone_key != ''")
        claim_cols = {r["name"] for r in c.execute("PRAGMA table_info(claims)")}
        if "picked_up_at" not in claim_cols:
            c.execute("ALTER TABLE claims ADD COLUMN picked_up_at TEXT")
        if "cancelled_at" not in claim_cols:
            c.execute("ALTER TABLE claims ADD COLUMN cancelled_at TEXT")
        if "completed_at" not in claim_cols:
            c.execute("ALTER TABLE claims ADD COLUMN completed_at TEXT")
        claim_schema = c.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='claims'"
        ).fetchone()
        if claim_schema and "'CONFIRMED'" not in claim_schema["sql"]:
            c.execute("""CREATE TABLE claims_new (
                id TEXT PRIMARY KEY,
                listing_id TEXT NOT NULL REFERENCES listings(id),
                org_id TEXT NOT NULL REFERENCES orgs(id),
                quantity REAL NOT NULL CHECK (quantity > 0),
                total_price REAL NOT NULL DEFAULT 0,
                code TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'RESERVED'
                    CHECK (status IN ('RESERVED','CONFIRMED','PICKED_UP','COMPLETED','CANCELLED')),
                created_at TEXT NOT NULL,
                picked_up_at TEXT,
                cancelled_at TEXT,
                completed_at TEXT
            )""")
            c.execute("""INSERT INTO claims_new
                (id, listing_id, org_id, quantity, total_price, code, status, created_at,
                 picked_up_at, cancelled_at, completed_at)
                SELECT id, listing_id, org_id, quantity, total_price, code, status, created_at,
                       picked_up_at, cancelled_at, completed_at
                FROM claims""")
            c.execute("DROP TABLE claims")
            c.execute("ALTER TABLE claims_new RENAME TO claims")
            c.execute("CREATE INDEX idx_claims_listing ON claims(listing_id)")
            c.execute("CREATE INDEX idx_claims_org ON claims(org_id)")
