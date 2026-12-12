"""Daily admin report snapshots, using the Belagavi local calendar day."""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from db import connect, init_db, parse_ts, utcnow

IST = ZoneInfo("Asia/Kolkata")


def _utc_bounds(report_date: date) -> tuple[str, str]:
    local_start = datetime.combine(report_date, time.min, tzinfo=IST)
    local_end = local_start + timedelta(days=1)
    return (
        local_start.astimezone(timezone.utc).isoformat(),
        local_end.astimezone(timezone.utc).isoformat(),
    )


def generate_daily_report(report_date: date | None = None) -> dict:
    init_db()
    if report_date is None:
        report_date = datetime.now(IST).date() - timedelta(days=1)
    start_utc, end_utc = _utc_bounds(report_date)
    generated_at = utcnow().isoformat()

    with connect() as c:
        counts = {
            "new_accounts": c.execute(
                "SELECT COUNT(*) FROM orgs WHERE julianday(created_at) >= julianday(?) "
                "AND julianday(created_at) < julianday(?)", (start_utc, end_utc)
            ).fetchone()[0],
            "new_listings": c.execute(
                "SELECT COUNT(*) FROM listings WHERE julianday(created_at) >= julianday(?) "
                "AND julianday(created_at) < julianday(?)", (start_utc, end_utc)
            ).fetchone()[0],
            "reservations": c.execute(
                "SELECT COUNT(*) FROM claims WHERE julianday(created_at) >= julianday(?) "
                "AND julianday(created_at) < julianday(?)", (start_utc, end_utc)
            ).fetchone()[0],
            "picked_up": c.execute(
                "SELECT COUNT(*) FROM claims WHERE julianday(picked_up_at) >= julianday(?) "
                "AND julianday(picked_up_at) < julianday(?)", (start_utc, end_utc)
            ).fetchone()[0],
            "cancelled": c.execute(
                "SELECT COUNT(*) FROM claims WHERE julianday(cancelled_at) >= julianday(?) "
                "AND julianday(cancelled_at) < julianday(?)", (start_utc, end_utc)
            ).fetchone()[0],
        }
        report = {
            "report_date": report_date.isoformat(),
            "generated_at": generated_at,
            **counts,
        }
        c.execute(
            "INSERT INTO daily_reports "
            "(report_date, generated_at, new_accounts, new_listings, reservations, picked_up, cancelled) "
            "VALUES (?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(report_date) DO UPDATE SET "
            "generated_at=excluded.generated_at, new_accounts=excluded.new_accounts, "
            "new_listings=excluded.new_listings, reservations=excluded.reservations, "
            "picked_up=excluded.picked_up, cancelled=excluded.cancelled",
            (report["report_date"], report["generated_at"], report["new_accounts"],
             report["new_listings"], report["reservations"], report["picked_up"],
             report["cancelled"]),
        )
    return report


def daily_report_data(report_date: date) -> dict:
    """Return a daily snapshot and its completed-pickup details from persisted records."""
    report = generate_daily_report(report_date)
    start_utc, end_utc = _utc_bounds(report_date)
    with connect() as c:
        quantities = c.execute(
            "SELECT l.unit, SUM(c.quantity) AS quantity FROM claims c "
            "JOIN listings l ON l.id=c.listing_id WHERE c.status='COMPLETED' "
            "AND julianday(c.completed_at)>=julianday(?) "
            "AND julianday(c.completed_at)<julianday(?) GROUP BY l.unit ORDER BY l.unit",
            (start_utc, end_utc),
        ).fetchall()
        pickups = c.execute(
            "SELECT l.title AS food, l.unit, c.quantity, donor.name AS donor, "
            "receiver.name AS receiver, c.completed_at FROM claims c "
            "JOIN listings l ON l.id=c.listing_id "
            "JOIN orgs donor ON donor.id=l.org_id "
            "JOIN orgs receiver ON receiver.id=c.org_id "
            "WHERE c.status='COMPLETED' AND julianday(c.completed_at)>=julianday(?) "
            "AND julianday(c.completed_at)<julianday(?) ORDER BY c.completed_at, c.id",
            (start_utc, end_utc),
        ).fetchall()
    return {
        "summary": report,
        "rescued_quantity_by_unit": [
            {"unit": row["unit"], "quantity": float(row["quantity"])} for row in quantities
        ],
        "completed_pickups": [dict(row) for row in pickups],
    }


def ensure_previous_day_report() -> None:
    report_date = datetime.now(IST).date() - timedelta(days=1)
    with connect() as c:
        exists = c.execute(
            "SELECT 1 FROM daily_reports WHERE report_date=?", (report_date.isoformat(),)
        ).fetchone()
    if not exists:
        generate_daily_report(report_date)


def _period_range(period: str, through: date) -> tuple[date, date, list[str]]:
    if period == "daily":
        end = through + timedelta(days=1)
        start = end - timedelta(days=30)
        keys = [(start + timedelta(days=offset)).isoformat() for offset in range(30)]
    elif period == "weekly":
        end = through - timedelta(days=through.weekday()) + timedelta(days=7)
        start = end - timedelta(weeks=12)
        keys = [(start + timedelta(weeks=offset)).isoformat() for offset in range(12)]
    elif period == "monthly":
        end = date(through.year + (through.month == 12), through.month % 12 + 1, 1)
        start = date(end.year - 1, end.month, 1)
        months = []
        cursor = start
        while cursor < end:
            months.append(cursor.strftime("%Y-%m"))
            cursor = date(cursor.year + (cursor.month == 12), cursor.month % 12 + 1, 1)
        keys = months
    elif period == "yearly":
        start = date(through.year - 4, 1, 1)
        end = date(through.year + 1, 1, 1)
        keys = [str(year) for year in range(start.year, end.year)]
    else:
        raise ValueError("period must be daily, weekly, monthly or yearly")
    return start, end, keys


def _bucket_key(timestamp: str, period: str) -> str:
    local_date = parse_ts(timestamp).astimezone(IST).date()
    if period == "daily":
        return local_date.isoformat()
    if period == "weekly":
        return (local_date - timedelta(days=local_date.weekday())).isoformat()
    if period == "monthly":
        return local_date.strftime("%Y-%m")
    return str(local_date.year)


def generate_analytics(period: str, through: date | None = None) -> dict:
    if period not in {"daily", "weekly", "monthly", "yearly"}:
        raise ValueError("period must be daily, weekly, monthly or yearly")
    init_db()
    today = datetime.now(IST).date()
    through = through or today
    if through > today:
        raise ValueError("through date cannot be in the future")
    start, end, keys = _period_range(period, through)
    start_utc = datetime.combine(start, time.min, tzinfo=IST).astimezone(timezone.utc).isoformat()
    end_utc = datetime.combine(end, time.min, tzinfo=IST).astimezone(timezone.utc).isoformat()
    buckets = {
        key: {
            "period": key,
            "new_donors": 0,
            "new_ngos": 0,
            "new_listings": 0,
            "completed_reservations": 0,
            "quantity_rescued_by_unit": {},
        }
        for key in keys
    }

    with connect() as c:
        donor_count, ngo_count = c.execute(
            "SELECT SUM(CASE WHEN kind IN ('MARKET_VENDOR','WEDDING_VENUE','RESTAURANT') THEN 1 ELSE 0 END), "
            "SUM(CASE WHEN kind='NGO' THEN 1 ELSE 0 END) FROM orgs"
        ).fetchone()
        total_listings = c.execute("SELECT COUNT(*) FROM listings").fetchone()[0]
        completed_reservations = c.execute(
            "SELECT COUNT(*) FROM claims WHERE status='COMPLETED'"
        ).fetchone()[0]
        all_rescued = c.execute(
            "SELECT l.unit, SUM(c.quantity) AS quantity FROM claims c "
            "JOIN listings l ON l.id=c.listing_id WHERE c.status='COMPLETED' "
            "GROUP BY l.unit ORDER BY l.unit"
        ).fetchall()
        accounts = c.execute(
            "SELECT kind, created_at FROM orgs WHERE julianday(created_at)>=julianday(?) "
            "AND julianday(created_at)<julianday(?)", (start_utc, end_utc)
        ).fetchall()
        listing_events = c.execute(
            "SELECT created_at FROM listings WHERE julianday(created_at)>=julianday(?) "
            "AND julianday(created_at)<julianday(?)", (start_utc, end_utc)
        ).fetchall()
        completed_events = c.execute(
            "SELECT c.completed_at, c.quantity, l.item_key, l.unit FROM claims c "
            "JOIN listings l ON l.id=c.listing_id WHERE c.status='COMPLETED' "
            "AND c.completed_at IS NOT NULL AND julianday(c.completed_at)>=julianday(?) "
            "AND julianday(c.completed_at)<julianday(?)", (start_utc, end_utc)
        ).fetchall()

    for row in accounts:
        key = _bucket_key(row["created_at"], period)
        if key in buckets:
            field = "new_donors" if row["kind"] in {"MARKET_VENDOR", "WEDDING_VENUE", "RESTAURANT"} else "new_ngos"
            if row["kind"] != "INDIVIDUAL":
                buckets[key][field] += 1
    for row in listing_events:
        key = _bucket_key(row["created_at"], period)
        if key in buckets:
            buckets[key]["new_listings"] += 1

    distribution = {}
    for row in completed_events:
        key = _bucket_key(row["completed_at"], period)
        if key not in buckets:
            continue
        quantity = float(row["quantity"])
        bucket = buckets[key]
        bucket["completed_reservations"] += 1
        bucket_units = bucket["quantity_rescued_by_unit"]
        bucket_units[row["unit"]] = bucket_units.get(row["unit"], 0) + quantity
        food_key = (row["item_key"], row["unit"])
        food = distribution.setdefault(food_key, {"item_key": row["item_key"], "unit": row["unit"],
                                                   "completed_reservations": 0, "quantity_rescued": 0})
        food["completed_reservations"] += 1
        food["quantity_rescued"] += quantity

    return {
        "period": period,
        "timezone": "Asia/Kolkata",
        "range_start": start.isoformat(),
        "range_end_exclusive": end.isoformat(),
        "summary": {
            "total_donors": int(donor_count or 0),
            "total_ngos": int(ngo_count or 0),
            "total_listings": total_listings,
            "completed_reservations": completed_reservations,
            "quantity_rescued_by_unit": [
                {"unit": row["unit"], "quantity": float(row["quantity"])} for row in all_rescued
            ],
        },
        "buckets": [
            {
                **bucket,
                "quantity_rescued_by_unit": [
                    {"unit": unit, "quantity": float(quantity)}
                    for unit, quantity in sorted(bucket["quantity_rescued_by_unit"].items())
                ],
            }
            for bucket in buckets.values()
        ],
        "food_distribution": sorted(
            distribution.values(), key=lambda row: (row["item_key"], row["unit"])
        ),
    }
