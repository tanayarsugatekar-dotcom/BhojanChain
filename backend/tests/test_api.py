import os
import sqlite3
import sys
import tempfile
import asyncio
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
_tmp = tempfile.mkdtemp()
os.environ["BHOJAN_DB"] = os.path.join(_tmp, "test.db")
os.environ["BHOJAN_SEED"] = "0"

from starlette.testclient import TestClient  # noqa: E402

import shelf_life as sl  # noqa: E402
from algorithms import merge_sort  # noqa: E402
from db import SCHEMA, connect, init_db, parse_ts, utcnow  # noqa: E402
from main import app  # noqa: E402
import main as main_module  # noqa: E402
from reporting import IST, daily_report_data, generate_analytics, generate_daily_report  # noqa: E402
from routing import NoRoadRoute, optimize_order  # noqa: E402


def test_merge_sort_is_stable_and_does_not_mutate_input():
    items = [("b", 1), ("a", 2), ("b", 3)]

    assert merge_sort([], key=lambda item: item) == []
    assert merge_sort([1], key=lambda item: item) == [1]
    assert merge_sort(items, key=lambda item: item[0]) == [
        ("a", 2), ("b", 1), ("b", 3)
    ]
    assert items == [("b", 1), ("a", 2), ("b", 3)]


MUMBAI = (15.8535, 74.5030)  # Khade Bazaar, Belagavi (name kept from the earlier tests)
PUNE = (15.8090, 74.5010)  # Udyambag, about 5 km away


@pytest.fixture()
def client(tmp_path, monkeypatch):
    os.environ["BHOJAN_DB"] = str(tmp_path / "test.db")  # fresh database per test
    monkeypatch.setenv("BHOJAN_UPLOAD_DIR", str(tmp_path / "uploads"))
    async def verify_test_pin(pincode, area=None):
        if pincode != "590006":
            from areas import AddressError
            raise AddressError("Pincode must be a valid PIN code in Belagavi district.")
    monkeypatch.setattr(main_module, "verify_belagavi_pincode_for_area", verify_test_pin)
    with TestClient(app) as c:
        yield c


AIRPORT = (15.8593, 74.6183)  # Sambra, about 11 km east


def reg(client, name, kind, loc=MUMBAI):
    area = {PUNE: "Udyambag", AIRPORT: "Sambra (Airport Road)"}.get(loc, "Khade Bazaar / Fort")
    r = client.post("/api/orgs", json={"name": name, "kind": kind, "phone": f"+91 98200{abs(hash(name)) % 100000:05d}", "password": "Secret1!", "area": area,
                                       "address": "Shop 5, near market gate", "lat": loc[0], "lng": loc[1]})
    assert r.status_code == 201, r.text
    d = r.json()
    return d["id"], {"X-Org-Token": d["token"]}


def post_listing(client, oid, h, **kw):
    body = {"item_key": "dal_curry", "quantity": 10, "unit": "plates", **kw}
    return client.post(f"/api/orgs/{oid}/listings", json=body, headers=h)


def test_sqlite_data_survives_app_restart(tmp_path, monkeypatch):
    monkeypatch.setenv("BHOJAN_DB", str(tmp_path / "persistent.db"))
    profile = _org(phone="+91 9820011234")

    with TestClient(app) as client:
        created = client.post("/api/orgs", json=profile)
        assert created.status_code == 201

    with TestClient(app) as client:
        logged_in = client.post(
            "/api/login",
            json={"phone": profile["phone"], "password": profile["password"]},
        )

    assert logged_in.status_code == 200
    assert logged_in.json()["id"] == created.json()["id"]


def test_catalog_has_cooked_and_raw(client):
    items = client.get("/api/catalog").json()["items"]
    groups = {i["group"] for i in items}
    assert groups == {"COOKED", "RAW"}
    assert all(i["room_h"] > 0 and i["cold_h"] >= i["room_h"] for i in items)


def test_expiry_from_shelf_life(client):
    oid, h = reg(client, "Hall", "WEDDING_VENUE")
    r = post_listing(client, oid, h)  # dal_curry room = 4h, prepared now
    assert r.status_code == 201
    body = r.json()
    assert 235 <= body["minutes_left"] <= 240
    assert body["freshness"] == "FRESH"
    assert body["is_free"] is True


def test_cold_storage_extends_and_override_only_shortens(client):
    oid, h = reg(client, "Hall", "WEDDING_VENUE")
    cold = post_listing(client, oid, h, storage="COLD").json()
    assert cold["minutes_left"] > 24 * 60
    short = post_listing(client, oid, h, safe_hours_override=1).json()
    assert short["minutes_left"] <= 60
    longer = post_listing(client, oid, h, safe_hours_override=100).json()  # capped to 4h
    assert longer["minutes_left"] <= 240


def test_already_expired_food_rejected(client):
    oid, h = reg(client, "Hall", "WEDDING_VENUE")
    old = (utcnow() - timedelta(hours=10)).isoformat()
    r = post_listing(client, oid, h, prepared_at=old)
    assert r.status_code == 422
    future = (utcnow() + timedelta(hours=2)).isoformat()
    assert post_listing(client, oid, h, prepared_at=future).status_code == 422


def test_only_donors_can_list_and_token_required(client):
    ngo, hn = reg(client, "NGO", "NGO")
    assert post_listing(client, ngo, hn).status_code == 403
    don, hd = reg(client, "Mandi", "MARKET_VENDOR")
    assert post_listing(client, don, {}).status_code == 401
    assert post_listing(client, don, {"X-Org-Token": "wrong"}).status_code == 401


def test_nearby_filter_and_distance_sort(client):
    near, hn = reg(client, "Near", "WEDDING_VENUE", MUMBAI)
    mid, hm = reg(client, "Mid", "RESTAURANT", PUNE)
    far, hf = reg(client, "Far", "MARKET_VENDOR", AIRPORT)
    for o, h in ((near, hn), (mid, hm), (far, hf)):
        post_listing(client, o, h)
    q = lambda r: [x["donor_name"] for x in client.get("/api/listings", params={"lat": MUMBAI[0], "lng": MUMBAI[1], "radius_km": r}).json()]  # noqa: E731
    assert q(3) == ["Near"]
    assert q(8) == ["Near", "Mid"]
    assert q(30) == ["Near", "Mid", "Far"]
    d = client.get("/api/orgs/nearby", params={"lat": MUMBAI[0], "lng": MUMBAI[1], "radius_km": 8}).json()
    assert [o["name"] for o in d] == ["Near", "Mid"]


def test_route_optimizer_returns_complete_low_cost_order():
    matrix = [
        [0, 2, 5, 8],
        [8, 0, 2, 7],
        [5, 2, 0, 1],
        [2, 7, 1, 0],
    ]

    order, distance = optimize_order(matrix, 0)

    assert order == [0, 1, 2, 3, 0]
    assert distance == 7


def test_ngo_route_plan_uses_saved_locations_and_handles_missing_geometry(client, monkeypatch):
    ngo, ngo_headers = reg(client, "Route NGO", "NGO")
    donor_accounts = [
        reg(client, f"Route donor {index}", "RESTAURANT", loc)
        for index, loc in enumerate([PUNE, AIRPORT, MUMBAI])
    ]
    listings = [
        post_listing(client, donor_id, headers, quantity=5).json()
        for donor_id, headers in donor_accounts
    ]
    matrix_points = [
        {"lat": MUMBAI[0], "lng": MUMBAI[1]},
        {"lat": PUNE[0], "lng": PUNE[1]},
        {"lat": AIRPORT[0], "lng": AIRPORT[1]},
        {"lat": MUMBAI[0], "lng": MUMBAI[1]},
    ]

    async def road_matrix(points):
        assert points == matrix_points
        return [
            [0, 2, 5, 8],
            [8, 0, 2, 7],
            [5, 2, 0, 1],
            [2, 7, 1, 0],
        ]

    async def unavailable_geometry(points):
        assert points == [*matrix_points, matrix_points[0]]
        raise NoRoadRoute("Geometry unavailable.")

    monkeypatch.setattr(main_module, "road_distance_matrix", road_matrix)
    monkeypatch.setattr(main_module, "road_route", unavailable_geometry)
    response = client.post(
        f"/api/orgs/{ngo}/route-plan",
        json={"listing_ids": [listing["id"] for listing in listings]},
        headers=ngo_headers,
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert [stop["id"] for stop in body["stops"]] == [
        listings[0]["id"], listings[1]["id"], listings[2]["id"],
    ]
    assert [stop["order"] for stop in body["stops"]] == [1, 2, 3]
    assert body["destination"]["id"] == ngo
    assert body["geometry"] is None
    assert body["geometry_available"] is False
    assert body["distance_meters"] == 7
    assert body["distance_source"] == "OSRM road network"
    assert body["geometry_message"]


def test_route_plan_authorization_selection_validation_and_routing_outage(client, monkeypatch):
    donor, donor_headers = reg(client, "Not an NGO", "RESTAURANT")
    receiver, receiver_headers = reg(client, "Route receiver", "NGO")
    food_donor, food_headers = reg(client, "Food donor", "WEDDING_VENUE")
    listing = post_listing(client, food_donor, food_headers).json()
    endpoint = f"/api/orgs/{receiver}/route-plan"

    assert client.post(endpoint, json={"listing_ids": [listing["id"]]}).status_code == 401
    assert client.post(
        f"/api/orgs/{donor}/route-plan",
        json={"listing_ids": [listing["id"]]},
        headers=donor_headers,
    ).status_code == 403
    assert client.post(
        endpoint, json={"listing_ids": [listing["id"], listing["id"]]},
        headers=receiver_headers,
    ).status_code == 422
    assert client.post(
        endpoint, json={"listing_ids": ["missing-listing"]},
        headers=receiver_headers,
    ).status_code == 409

    async def unavailable_matrix(points):
        raise main_module.RoutingUnavailable("Routing service unavailable.")

    monkeypatch.setattr(main_module, "road_distance_matrix", unavailable_matrix)
    response = client.post(
        endpoint, json={"listing_ids": [listing["id"]]}, headers=receiver_headers,
    )
    assert response.status_code == 503
    assert response.json()["detail"] == "Routing service unavailable."


def test_analytics_period_boundaries_and_real_database_aggregation(client):
    donor, donor_headers = reg(client, "Analytics donor", "WEDDING_VENUE")
    ngo, ngo_headers = reg(client, "Analytics NGO", "NGO")
    individual, _ = reg(client, "Analytics individual", "INDIVIDUAL")
    plates = post_listing(client, donor, donor_headers, quantity=5, unit="plates").json()
    kilograms = post_listing(client, donor, donor_headers, quantity=5, unit="kg").json()
    today = datetime.now(IST).date()
    event_time = datetime.combine(today, time(hour=10), tzinfo=IST).astimezone(timezone.utc).isoformat()

    for listing, quantity in ((plates, 2), (kilograms, 3)):
        reservation = client.post(
            f"/api/listings/{listing['id']}/claims",
            params={"org_id": ngo},
            json={"quantity": quantity},
            headers=ngo_headers,
        ).json()
        assert client.post(
            f"/api/orgs/{donor}/claims/{reservation['id']}/pickup", headers=donor_headers,
        ).status_code == 200
        assert client.post(
            f"/api/orgs/{ngo}/claims/{reservation['id']}/complete", headers=ngo_headers,
        ).status_code == 200
        with connect() as c:
            c.execute("UPDATE claims SET completed_at=? WHERE id=?", (event_time, reservation["id"]))

    with connect() as c:
        c.execute(
            "UPDATE orgs SET created_at=? WHERE id IN (?,?,?)",
            (event_time, donor, ngo, individual),
        )
        c.execute(
            "UPDATE listings SET created_at=? WHERE id IN (?,?)",
            (event_time, plates["id"], kilograms["id"]),
        )

    analytics = generate_analytics("daily", today)
    assert analytics["range_start"] == (today - timedelta(days=29)).isoformat()
    assert analytics["range_end_exclusive"] == (today + timedelta(days=1)).isoformat()
    assert analytics["summary"]["total_donors"] == 1
    assert analytics["summary"]["total_ngos"] == 1
    assert analytics["summary"]["total_listings"] == 2
    assert analytics["summary"]["completed_reservations"] == 2
    assert analytics["summary"]["quantity_rescued_by_unit"] == [
        {"unit": "kg", "quantity": 3.0},
        {"unit": "plates", "quantity": 2.0},
    ]
    today_bucket = next(
        bucket for bucket in analytics["buckets"] if bucket["period"] == today.isoformat()
    )
    assert (today_bucket["new_donors"], today_bucket["new_ngos"]) == (1, 1)
    assert today_bucket["new_listings"] == 2
    assert today_bucket["completed_reservations"] == 2
    assert {row["unit"]: row["quantity_rescued"] for row in analytics["food_distribution"]} == {
        "kg": 3.0, "plates": 2.0,
    }

    expected_bucket_counts = {"daily": 30, "weekly": 12, "monthly": 12, "yearly": 5}
    for period, count in expected_bucket_counts.items():
        assert len(generate_analytics(period, today)["buckets"]) == count
    december_2024 = date(2024, 12, 31)
    year_end_report = generate_analytics("monthly", december_2024)
    assert year_end_report["range_end_exclusive"] == date(2025, 1, 1).isoformat()
    assert year_end_report["range_start"] == date(2024, 1, 1).isoformat()


def test_admin_analytics_requires_admin_and_validates_query(client, monkeypatch):
    monkeypatch.setenv("BHOJAN_ADMIN_USERNAME", "analytics-admin")
    monkeypatch.setenv("BHOJAN_ADMIN_PASSWORD", "admin-secret")
    assert client.get("/api/admin/analytics").status_code == 401

    login = client.post(
        "/api/admin/login",
        json={"username": "analytics-admin", "password": "admin-secret"},
    )
    assert login.status_code == 200
    headers = {"X-Admin-Token": login.json()["token"]}
    assert client.get("/api/admin/analytics?period=yearly", headers=headers).status_code == 200
    assert client.get("/api/admin/analytics?period=fortnight", headers=headers).status_code == 422
    assert client.get("/api/admin/analytics?through=not-a-date", headers=headers).status_code == 422
    assert client.get("/api/admin/analytics?through=2999-01-01", headers=headers).status_code == 422


def test_filters(client):
    oid, h = reg(client, "Mix", "MARKET_VENDOR")
    post_listing(client, oid, h, item_key="leafy_greens", unit="kg")
    post_listing(client, oid, h, item_key="raw_meat_fish", unit="kg", storage="COLD", price_per_unit=50)
    q = lambda **p: client.get("/api/listings", params=p).json()  # noqa: E731
    assert len(q(group="RAW")) == 2 and len(q(group="COOKED")) == 0
    assert len(q(veg_only=True)) == 1
    assert len(q(free_only=True)) == 1


def test_reserve_no_overselling_and_cancel_restores(client):
    don, hd = reg(client, "Hall", "WEDDING_VENUE")
    ngo, hn = reg(client, "NGO", "NGO")
    ngo2, hn2 = reg(client, "NGO2", "NGO")
    lid = post_listing(client, don, hd, quantity=10).json()["id"]

    r = client.post(f"/api/listings/{lid}/claims", params={"org_id": ngo}, json={"quantity": 7}, headers=hn)
    assert r.status_code == 201
    claim = r.json()
    assert len(claim["code"]) == 4 and claim["status"] == "RESERVED"
    assert claim["donor_phone"]
    assert claim["lat"] == pytest.approx(MUMBAI[0])
    assert claim["drop_lat"] == pytest.approx(MUMBAI[0])
    assert claim["drop_lng"] == pytest.approx(MUMBAI[1])
    assert claim["drop_address"] == "Shop 5, near market gate, Khade Bazaar / Fort, Belagavi"

    duplicate = client.post(
        f"/api/listings/{lid}/claims", params={"org_id": ngo},
        json={"quantity": 1}, headers=hn,
    )
    assert duplicate.status_code == 409 and "active reservation" in duplicate.text

    over = client.post(f"/api/listings/{lid}/claims", params={"org_id": ngo2}, json={"quantity": 5}, headers=hn2)
    assert over.status_code == 409
    assert client.get(f"/api/listings/{lid}").json()["quantity_left"] == 3

    # cancelling gives stock back
    c = client.post(f"/api/orgs/{ngo}/claims/{claim['id']}/cancel", headers=hn)
    assert c.json()["status"] == "CANCELLED"
    assert client.get(f"/api/listings/{lid}").json()["quantity_left"] == 10
    # can't cancel twice
    assert client.post(f"/api/orgs/{ngo}/claims/{claim['id']}/cancel", headers=hn).status_code == 409


def test_listing_edit_and_delete(client):
    donor, headers = reg(client, "CRUD donor", "RESTAURANT")
    listing = post_listing(client, donor, headers, quantity=5).json()
    body = {
        "item_key": listing["item_key"],
        "title": "Updated curry",
        "description": "Packed safely",
        "quantity": 8,
        "unit": listing["unit"],
        "price_per_unit": 0,
        "storage": listing["storage"],
        "prepared_at": listing["prepared_at"],
        "is_veg": listing["is_veg"],
    }

    updated = client.put(
        f"/api/orgs/{donor}/listings/{listing['id']}",
        json=body,
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Updated curry"
    assert updated.json()["quantity_left"] == 8
    assert client.delete(
        f"/api/orgs/{donor}/listings/{listing['id']}", headers=headers,
    ).json()["status"] == "deleted"
    assert client.get(f"/api/listings/{listing['id']}").status_code == 404


def test_food_image_upload_validation_serving_and_reservation_display(client):
    donor, donor_headers = reg(client, "Photo donor", "RESTAURANT")
    receiver, receiver_headers = reg(client, "Photo receiver", "NGO")
    image_samples = [
        ("image/jpeg", b"\xff\xd8\xff\xe0jpeg-data"),
        ("image/png", b"\x89PNG\r\n\x1a\npng-data"),
        ("image/webp", b"RIFF\x00\x00\x00\x00WEBPwebp-data"),
    ]
    image_ids = []
    for content_type, content in image_samples:
        uploaded = client.post(
            f"/api/orgs/{donor}/food-images",
            content=content,
            headers={**donor_headers, "Content-Type": content_type},
        )
        assert uploaded.status_code == 201
        image_id = uploaded.json()["image_id"]
        image_ids.append(image_id)
        served = client.get(f"/api/media/{image_id}")
        assert served.status_code == 200 and served.content == content
        assert served.headers["content-type"] == content_type
        assert served.headers["x-content-type-options"] == "nosniff"

    bad_type = client.post(
        f"/api/orgs/{donor}/food-images", content=b"not an image",
        headers={**donor_headers, "Content-Type": "image/png"},
    )
    assert bad_type.status_code == 415
    too_large = client.post(
        f"/api/orgs/{donor}/food-images",
        content=b"\x89PNG\r\n\x1a\n" + b"x" * (5 * 1024 * 1024),
        headers={**donor_headers, "Content-Type": "image/png"},
    )
    assert too_large.status_code == 413
    assert client.get("/api/media/missing-image").status_code == 404

    listing = post_listing(client, donor, donor_headers, image_id=image_ids[-1]).json()
    assert listing["image_id"] == image_ids[-1]
    claim = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 1}, headers=receiver_headers,
    )
    assert claim.status_code == 201 and claim.json()["image_id"] == image_ids[-1]
    assert client.get(f"/api/listings/{listing['id']}").json()["image_id"] == image_ids[-1]


def test_food_image_upload_requires_donor_auth_and_owner_attachment(client):
    donor, donor_headers = reg(client, "Upload donor", "RESTAURANT")
    other, other_headers = reg(client, "Other donor", "RESTAURANT")
    image = b"\xff\xd8\xffjpeg-data"
    assert client.post(
        f"/api/orgs/{donor}/food-images", content=image,
        headers={"Content-Type": "image/jpeg"},
    ).status_code == 401
    uploaded = client.post(
        f"/api/orgs/{donor}/food-images", content=image,
        headers={**donor_headers, "Content-Type": "image/jpeg"},
    ).json()
    assert post_listing(client, other, other_headers, image_id=uploaded["image_id"]).status_code == 422


def test_food_image_replace_remove_and_listing_delete_cleanup(client):
    donor, headers = reg(client, "Image cleanup donor", "WEDDING_VENUE")
    image = b"\xff\xd8\xffjpeg-data"

    def upload():
        response = client.post(
            f"/api/orgs/{donor}/food-images",
            content=image,
            headers={**headers, "Content-Type": "image/jpeg"},
        )
        assert response.status_code == 201
        return response.json()["image_id"]

    first_image = upload()
    listing = post_listing(client, donor, headers, image_id=first_image).json()
    second_image = upload()
    edit_url = f"/api/orgs/{donor}/listings/{listing['id']}"
    edit = {"item_key": "dal_curry", "quantity": 10, "unit": "plates"}

    replaced = client.put(edit_url, json={**edit, "image_id": second_image}, headers=headers)
    assert replaced.status_code == 200 and replaced.json()["image_id"] == second_image
    assert client.get(f"/api/media/{first_image}").status_code == 404
    assert client.get(f"/api/media/{second_image}").status_code == 200

    removed = client.put(edit_url, json={**edit, "image_id": None}, headers=headers)
    assert removed.status_code == 200 and removed.json()["image_id"] is None
    assert client.get(f"/api/media/{second_image}").status_code == 404

    third_image = upload()
    assert client.put(
        edit_url, json={**edit, "image_id": third_image}, headers=headers,
    ).status_code == 200
    deleted = client.delete(edit_url, headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/api/media/{third_image}").status_code == 404


def test_profile_location_update_persists_and_updates_listings_and_reservation_maps(client):
    donor, donor_headers = reg(client, "Profile donor", "RESTAURANT")
    receiver, receiver_headers = reg(client, "Profile receiver", "NGO")
    listing = post_listing(client, donor, donor_headers).json()
    claim = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 1}, headers=receiver_headers,
    ).json()
    body = {
        "area": "Tilakwadi",
        "address": "Updated Main Road",
        "pincode": "590006",
        "lat": 15.839,
        "lng": 74.513,
    }
    updated = client.put(
        f"/api/orgs/{donor}/profile", json=body, headers=donor_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["area"] == "Tilakwadi"
    assert updated.json()["pincode"] == "590006"
    assert updated.json()["address"] == "Updated Main Road, Tilakwadi, Belagavi 590006"
    fresh_listing = client.get(f"/api/listings/{listing['id']}").json()
    assert fresh_listing["lat"] == pytest.approx(15.839)
    assert fresh_listing["lng"] == pytest.approx(74.513)
    updated_claim = client.get(
        f"/api/orgs/{receiver}/claims", headers=receiver_headers,
    ).json()[0]
    assert updated_claim["id"] == claim["id"]
    assert updated_claim["pickup_address"] == updated.json()["address"]
    assert updated_claim["lat"] == pytest.approx(15.839)
    with connect() as c:
        row = c.execute("SELECT area_name,pincode FROM orgs WHERE id=?", (donor,)).fetchone()
    assert tuple(row) == ("Tilakwadi", "590006")


def test_profile_location_update_validates_role_auth_pin_and_coordinates(client):
    donor, donor_headers = reg(client, "Profile checks", "RESTAURANT")
    endpoint = f"/api/orgs/{donor}/profile"
    base = {
        "area": "Tilakwadi", "address": "New Market Road", "pincode": None,
        "lat": 15.839, "lng": 74.513,
    }
    assert client.put(endpoint, json=base).status_code == 401
    assert client.put(endpoint, json={**base, "pincode": "59000"}, headers=donor_headers).status_code == 422
    assert client.put(endpoint, json={**base, "pincode": "590001"}, headers=donor_headers).status_code == 422
    assert client.put(endpoint, json={**base, "lat": 19.07, "lng": 72.87}, headers=donor_headers).status_code == 422


def test_listing_edit_preserves_reserved_quantity_and_history(client):
    donor, donor_headers = reg(client, "Edit donor", "RESTAURANT")
    receiver, receiver_headers = reg(client, "Edit receiver", "NGO")
    listing = post_listing(client, donor, donor_headers, quantity=10).json()
    reservation = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 4}, headers=receiver_headers,
    ).json()
    body = {
        "item_key": listing["item_key"],
        "title": "Edited donation",
        "description": "",
        "quantity": 3,
        "unit": listing["unit"],
        "price_per_unit": 0,
        "storage": listing["storage"],
        "prepared_at": listing["prepared_at"],
    }
    url = f"/api/orgs/{donor}/listings/{listing['id']}"
    assert client.put(url, json=body, headers=donor_headers).status_code == 409
    body["quantity"] = 12
    body["unit"] = "pieces"
    assert client.put(url, json=body, headers=donor_headers).status_code == 409
    body["unit"] = listing["unit"]
    body["storage"] = "COLD" if listing["storage"] == "ROOM" else "ROOM"
    assert client.put(url, json=body, headers=donor_headers).status_code == 409
    body["storage"] = listing["storage"]
    updated = client.put(url, json=body, headers=donor_headers)
    assert updated.status_code == 200 and updated.json()["quantity_left"] == 8
    deleted = client.delete(url, headers=donor_headers)
    assert deleted.status_code == 409
    assert client.get(f"/api/orgs/{receiver}/claims", headers=receiver_headers).json()[0]["id"] == reservation["id"]


def test_reservation_confirmation_pickup_completion_and_cancellation(client):
    donor, donor_headers = reg(client, "Workflow donor", "RESTAURANT")
    receiver, receiver_headers = reg(client, "Workflow receiver", "NGO")
    listing = post_listing(client, donor, donor_headers, quantity=5).json()
    reserved = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 2}, headers=receiver_headers,
    ).json()
    donor_claim_url = f"/api/orgs/{donor}/claims/{reserved['id']}"
    receiver_claim_url = f"/api/orgs/{receiver}/claims/{reserved['id']}"
    assert client.post(f"{donor_claim_url}/confirm", headers=receiver_headers).status_code == 401
    confirmed = client.post(f"{donor_claim_url}/confirm", headers=donor_headers)
    assert confirmed.status_code == 200 and confirmed.json()["status"] == "CONFIRMED"
    duplicate = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 1}, headers=receiver_headers,
    )
    assert duplicate.status_code == 409
    assert client.post(f"{receiver_claim_url}/cancel", headers=receiver_headers).json()["status"] == "CANCELLED"
    assert client.get(f"/api/listings/{listing['id']}").json()["quantity_left"] == 5

    second = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 1}, headers=receiver_headers,
    ).json()
    second_donor_url = f"/api/orgs/{donor}/claims/{second['id']}"
    second_receiver_url = f"/api/orgs/{receiver}/claims/{second['id']}"
    assert client.post(f"{second_donor_url}/confirm", headers=donor_headers).status_code == 200
    assert client.post(f"{second_donor_url}/pickup", headers=donor_headers).json()["status"] == "PICKED_UP"
    assert client.post(f"{second_donor_url}/complete", headers=donor_headers).status_code == 403
    completed = client.post(f"{second_receiver_url}/complete", headers=receiver_headers)
    assert completed.status_code == 200 and completed.json()["status"] == "COMPLETED"
    assert client.post(f"{second_receiver_url}/cancel", headers=receiver_headers).status_code == 409


def test_safety_screening_recommendations_notifications_ratings_and_impact(client, monkeypatch):
    donor, donor_headers = reg(client, "Rescue kitchen", "RESTAURANT")
    receiver, receiver_headers = reg(client, "Community NGO", "NGO")
    listing_response = post_listing(
        client, donor, donor_headers, quantity=5, packaging_intact=True,
        clean_handling=True, no_visible_spoilage=True, temperature_c=28.5,
    )
    assert listing_response.status_code == 201
    listing = listing_response.json()
    assert listing["safety_screening"] == {
        "status": "CHECKLIST_RECORDED",
        "packaging_intact": True,
        "clean_handling": True,
        "no_visible_spoilage": True,
        "temperature_c": 28.5,
    }

    recommendations = client.get(
        f"/api/orgs/{receiver}/recommendations", headers=receiver_headers,
    )
    assert recommendations.status_code == 200
    assert recommendations.json()[0]["id"] == listing["id"]
    assert recommendations.json()[0]["match_reasons"]
    tailored = client.get(
        f"/api/orgs/{receiver}/recommendations",
        params={"quantity": 4, "unit": "plates", "max_load_kg": 3},
        headers=receiver_headers,
    )
    assert tailored.status_code == 200
    assert tailored.json()[0]["estimated_load_kg"] == 2.0
    assert "Enough listed for your requested amount" in tailored.json()[0]["match_reasons"]
    assert "Estimated load fits your stated capacity" in tailored.json()[0]["match_reasons"]
    assert client.get(
        f"/api/orgs/{receiver}/recommendations",
        params={"quantity": 4}, headers=receiver_headers,
    ).status_code == 422
    assert client.get(
        f"/api/orgs/{donor}/recommendations", headers=donor_headers,
    ).status_code == 403

    receiver_notifications = client.get(
        f"/api/orgs/{receiver}/notifications", headers=receiver_headers,
    ).json()
    assert receiver_notifications["unread_count"] == 1
    notification = receiver_notifications["items"][0]
    assert notification["kind"] == "NEW_LISTING"
    assert client.put(
        f"/api/orgs/{receiver}/notifications/{notification['id']}/read",
        headers=receiver_headers,
    ).status_code == 200
    assert client.get(
        f"/api/orgs/{receiver}/notifications", headers=receiver_headers,
    ).json()["unread_count"] == 0
    safety_report = client.post(
        f"/api/orgs/{receiver}/reports", headers=receiver_headers,
        json={"subject_type": "LISTING", "subject_id": listing["id"],
              "reason": "SAFETY_CONCERN", "details": "Please review handling details."},
    )
    assert safety_report.status_code == 201
    assert client.post(
        f"/api/orgs/{receiver}/reports", headers=receiver_headers,
        json={"subject_type": "LISTING", "subject_id": listing["id"],
              "reason": "SAFETY_CONCERN"},
    ).status_code == 409

    claim = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver},
        json={"quantity": 2}, headers=receiver_headers,
    ).json()
    donor_notifications = client.get(
        f"/api/orgs/{donor}/notifications", headers=donor_headers,
    ).json()
    assert donor_notifications["items"][0]["kind"] == "NEW_RESERVATION"
    donor_claim = f"/api/orgs/{donor}/claims/{claim['id']}"
    receiver_claim = f"/api/orgs/{receiver}/claims/{claim['id']}"
    assert client.post(f"{donor_claim}/confirm", headers=donor_headers).status_code == 200
    assert client.post(f"{donor_claim}/pickup", headers=donor_headers).status_code == 200
    assert client.post(f"{receiver_claim}/complete", headers=receiver_headers).status_code == 200

    receiver_rating = client.post(
        f"{receiver_claim}/ratings", headers=receiver_headers,
        json={"food_condition": 5, "listing_accuracy": 4, "coordination": 5, "comment": "Packed well."},
    )
    assert receiver_rating.status_code == 201
    assert receiver_rating.json()["rating_count"] == 1
    assert client.post(
        f"{receiver_claim}/ratings", headers=receiver_headers,
        json={"food_condition": 5, "listing_accuracy": 4, "coordination": 5},
    ).status_code == 409
    donor_rating = client.post(
        f"{donor_claim}/ratings", headers=donor_headers,
        json={"coordination": 4},
    )
    assert donor_rating.status_code == 201
    assert client.get(f"/api/orgs/{receiver}/claims", headers=receiver_headers).json()[0]["reviewed_by_me"]
    public_ratings = client.get(f"/api/orgs/{donor}/ratings")
    assert public_ratings.status_code == 200 and len(public_ratings.json()) == 1
    assert public_ratings.json()[0]["food_condition"] == 5
    assert "reviewer_org_id" not in public_ratings.json()[0]

    with connect() as conn:
        rating_id = conn.execute(
            "SELECT id FROM ratings WHERE reviewer_org_id=?", (receiver,),
        ).fetchone()["id"]
    assert client.post(
        f"/api/orgs/{donor}/reports", headers=donor_headers,
        json={"subject_type": "RATING", "subject_id": rating_id, "reason": "ABUSIVE"},
    ).status_code == 201
    monkeypatch.setenv("BHOJAN_ADMIN_USERNAME", "admin")
    monkeypatch.setenv("BHOJAN_ADMIN_PASSWORD", "StrongAdmin1!")
    admin = client.post(
        "/api/admin/login", json={"username": "admin", "password": "StrongAdmin1!"},
    ).json()["token"]
    flags = client.get("/api/admin/flags", headers={"X-Admin-Token": admin})
    assert flags.status_code == 200 and len(flags.json()) == 2
    report_id = flags.json()[0]["id"]
    assert client.post(
        f"/api/admin/flags/{report_id}/resolve", headers={"X-Admin-Token": admin},
    ).json()["status"] == "REVIEWED"

    impact = client.get("/api/impact").json()
    assert impact["completed_pickups"] == 1
    assert impact["plate_servings"] == 2
    assert impact["rescued_quantity_by_unit"] == [{"unit": "plates", "quantity": 2.0}]


def test_pickup_permissions_and_sold_out_hides_listing(client):
    don, hd = reg(client, "Hall", "WEDDING_VENUE")
    ngo, hn = reg(client, "NGO", "NGO")
    lid = post_listing(client, don, hd, quantity=4).json()["id"]
    claim = client.post(f"/api/listings/{lid}/claims", params={"org_id": ngo}, json={"quantity": 4}, headers=hn).json()
    assert client.get("/api/listings").json() == []  # fully reserved -> not shown
    assert client.post(f"/api/orgs/{ngo}/claims/{claim['id']}/pickup", headers=hn).status_code == 403
    ok = client.post(f"/api/orgs/{don}/claims/{claim['id']}/pickup", headers=hd)
    assert ok.json()["status"] == "PICKED_UP"
    inc = client.get(f"/api/orgs/{don}/incoming-claims", headers=hd).json()
    assert inc[0]["receiver_name"] == "NGO"
    mine = client.get(f"/api/orgs/{ngo}/claims", headers=hn).json()
    assert mine[0]["code"] == claim["code"]


def test_paid_total_and_discount(client):
    don, hd = reg(client, "Hall", "RESTAURANT")
    ngo, hn = reg(client, "Person", "INDIVIDUAL")
    lst = post_listing(client, don, hd, price_per_unit=10, market_price_per_unit=40).json()
    assert lst["discount_pct"] == 75 and lst["is_free"] is False
    claim = client.post(f"/api/listings/{lst['id']}/claims", params={"org_id": ngo}, json={"quantity": 3}, headers=hn).json()
    assert claim["total_price"] == 30
    assert post_listing(client, don, hd, price_per_unit=50, market_price_per_unit=40).status_code == 422


def test_cannot_reserve_own_listing_and_individual_phone_hidden(client):
    don, hd = reg(client, "Hall", "RESTAURANT")
    lid = post_listing(client, don, hd).json()["id"]
    assert client.post(f"/api/listings/{lid}/claims", params={"org_id": don}, json={"quantity": 1}, headers=hd).status_code == 400
    reg(client, "Private Person", "INDIVIDUAL")
    d = client.get("/api/orgs/nearby", params={"lat": MUMBAI[0], "lng": MUMBAI[1], "radius_km": 50}).json()
    assert all(o["name"] != "Private Person" for o in d)


def test_freshness_levels():
    assert sl.freshness(0) == "EXPIRED"
    assert sl.freshness(60) == "URGENT"
    assert sl.freshness(180) == "USE_SOON"
    assert sl.freshness(900) == "FRESH"
    # a 4h-life dish is FRESH when new, USE_SOON once under half its life remains
    assert sl.freshness(235, 240) == "FRESH"
    assert sl.freshness(110, 240) == "USE_SOON"
    # long-life produce with 5h left of a 2-week window is still USE_SOON
    assert sl.freshness(300, 20160) == "USE_SOON"


def _org(**kw):
    return {"name": "Test Hall", "kind": "WEDDING_VENUE", "phone": "+91 9820011223", "password": "Secret1!", "area": "Tilakwadi",
            "address": "Main Road, near station", **kw}


def test_areas_listed(client):
    d = client.get("/api/areas").json()
    names = {a["name"] for a in d["areas"]}
    assert d["city"] == "Belagavi" and {"Tilakwadi", "Camp", "Shahapur"} <= names


def test_address_is_composed_and_geocoded_from_area(client):
    r = client.post("/api/orgs", json=_org(pincode="590006"))
    assert r.status_code == 201
    d = r.json()
    assert d["address"] == "Main Road, near station, Tilakwadi, Belagavi 590006"
    assert abs(d["lat"] - 15.8390) < 1e-6


def test_phone_normalization_rejects_malformed_input():
    from auth import normalize_indian_phone

    assert normalize_indian_phone("+91 98200-11223") == "9820011223"
    assert normalize_indian_phone("09820011223") == "9820011223"
    for phone in ("abc9820011223", "98200112234", "+91-abc9820011223", "5123456789"):
        with pytest.raises(ValueError):
            normalize_indian_phone(phone)


def test_malformed_phone_is_rejected_by_signup_and_login(client):
    assert client.post("/api/orgs", json=_org(phone="x9820011223")).status_code == 422
    assert client.post("/api/login", json={"phone": "9820011223abc", "password": "Secret1!"}).status_code == 422


def test_pincode_lookup_outage_fails_clearly(client, monkeypatch):
    from areas import AddressVerificationUnavailable

    async def unavailable(pincode, area=None):
        raise AddressVerificationUnavailable("PIN verification is temporarily unavailable.")

    monkeypatch.setattr(main_module, "verify_belagavi_pincode_for_area", unavailable)
    response = client.post("/api/orgs", json=_org(pincode="590006"))
    assert response.status_code == 503
    assert "temporarily unavailable" in response.text


def test_pincode_must_be_verified_in_belagavi(monkeypatch):
    import areas

    def response_for(pin):
        return [{
            "Status": "Success",
            "PostOffice": [{
                "Pincode": pin,
                "District": "Belgaum" if pin == "590006" else "Dharwad",
                "State": "Karnataka",
                "Name": "Tilakwadi" if pin == "590006" else "Wrong Area",
            }],
        }]

    monkeypatch.setattr(areas, "_lookup_pincode", response_for)
    asyncio.run(areas.verify_belagavi_pincode("590006"))
    with pytest.raises(areas.AddressError, match="Belagavi district"):
        asyncio.run(areas.verify_belagavi_pincode("591999"))


def test_pincode_must_match_selected_area(monkeypatch):
    import areas

    def response_for(pin):
        return [{
            "Status": "Success",
            "PostOffice": [{
                "Pincode": pin,
                "District": "Belgaum",
                "State": "Karnataka",
                "Name": "Tilakwadi" if pin == "590006" else "Belgaum Camp",
            }],
        }]

    monkeypatch.setattr(areas, "_lookup_pincode", response_for)
    asyncio.run(areas.verify_belagavi_pincode_for_area("590006", "Tilakwadi"))
    with pytest.raises(areas.AddressError, match="does not match"):
        asyncio.run(areas.verify_belagavi_pincode_for_area("590001", "Tilakwadi"))


@pytest.mark.parametrize("patch,msg", [
    ({"area": "Mumbai"}, "area"),
    ({"area": "Tilakwadi", "address": "x"}, "street"),
    ({"pincode": "400001"}, "Pincode"),
    ({"pincode": "59000"}, "Pincode"),
    ({"lat": 19.07, "lng": 72.87}, "outside Belagavi"),
    ({"lat": 15.9, "lng": 74.6}, "km from Tilakwadi"),
])
def test_bad_addresses_rejected(client, patch, msg):
    r = client.post("/api/orgs", json=_org(**patch))
    assert r.status_code == 422, r.text
    assert msg.lower() in r.text.lower()


def test_receiver_may_skip_street(client):
    r = client.post("/api/orgs", json=_org(kind="NGO", address=""))
    assert r.status_code == 201 and r.json()["address"] == "Tilakwadi, Belagavi"


def test_khasbag_and_spelling_alias(client):
    names = {a["name"] for a in client.get("/api/areas").json()["areas"]}
    assert {"Khasbag", "Shahapur"} <= names
    r = client.post("/api/orgs", json=_org(area="Shahpur"))
    assert r.status_code == 201 and "Shahapur" in r.json()["address"]


def test_login_roundtrip_and_duplicate_phone(client):
    r = client.post("/api/orgs", json=_org())
    assert r.status_code == 201
    first = r.json()
    # same number written differently is the same account
    dup = client.post("/api/orgs", json=_org(phone="09820011223"))
    assert dup.status_code == 409 and "Log in" in dup.text
    ok = client.post("/api/login", json={"phone": "98200 11223", "password": "Secret1!"})
    assert ok.status_code == 200
    assert ok.json()["id"] == first["id"] and ok.json()["token"] == first["token"]
    # the token from login really works
    assert client.get(f"/api/orgs/{first['id']}/claims", headers={"X-Org-Token": ok.json()["token"]}).status_code == 200


def test_wrong_password_and_throttle(client):
    client.post("/api/orgs", json=_org())
    bad = {"phone": "+91 9820011223", "password": "nope"}
    for _ in range(8):
        assert client.post("/api/login", json=bad).status_code == 401
    assert client.post("/api/login", json=bad).status_code == 429
    # even the right password is refused while throttled
    assert client.post("/api/login", json={**bad, "password": "Secret1!"}).status_code == 429
    from auth import clear_failures
    clear_failures("9820011223")


def test_unknown_phone_and_short_password(client):
    assert client.post("/api/login", json={"phone": "+91 9000012345", "password": "x"}).status_code == 401
    assert client.post("/api/orgs", json=_org(password="123")).status_code == 422
    assert client.post("/api/orgs", json=_org(phone="12345678")).status_code == 422


@pytest.mark.parametrize("password", ["lowercase1!", "UPPERCASE1!", "NoDigits!!", "NoSymbol1"])
def test_signup_rejects_password_missing_complexity_requirement(client, password):
    response = client.post("/api/orgs", json=_org(password=password))
    assert response.status_code == 422
    assert "Password must include" in response.text


def test_password_only_signup_and_login(client):
    registered = client.post("/api/orgs", json=_org())
    assert registered.status_code == 201
    logged_in = client.post("/api/login", json={"phone": "9820011223", "password": "Secret1!"})
    assert logged_in.status_code == 200
    assert logged_in.json()["id"] == registered.json()["id"]
    assert client.post("/api/login", json={"phone": "9820011223", "password": "wrong-pass"}).status_code == 401


def test_password_change_rejects_weak_password(client):
    account = client.post("/api/orgs", json=_org()).json()
    response = client.post(
        f"/api/orgs/{account['id']}/password",
        json={"current_password": "Secret1!", "new_password": "NoSymbol1"},
        headers={"X-Org-Token": account["token"]},
    )
    assert response.status_code == 422
    assert "Password must include a symbol." in response.text


def test_legacy_weak_password_requires_change_after_login(client):
    account = client.post("/api/orgs", json=_org()).json()
    from auth import hash_password

    with connect() as c:
        c.execute(
            "UPDATE orgs SET pw_hash=?, must_change_password=0 WHERE id=?",
            (hash_password("legacy1"), account["id"]),
        )

    login = client.post(
        "/api/login",
        json={"phone": account["phone"], "password": "legacy1"},
    )
    assert login.status_code == 200
    assert login.json()["must_change_password"] is True
    assert client.get(
        f"/api/orgs/{account['id']}/claims",
        headers={"X-Org-Token": login.json()["token"]},
    ).status_code == 403


def test_admin_password_reset_and_user_password_change(client, monkeypatch):
    account = client.post("/api/orgs", json=_org()).json()
    monkeypatch.setenv("BHOJAN_ADMIN_USERNAME", "admin")
    monkeypatch.setenv("BHOJAN_ADMIN_PASSWORD", "admin-secret")
    admin = client.post("/api/admin/login", json={"username": "admin", "password": "admin-secret"}).json()
    admin_headers = {"X-Admin-Token": admin["token"]}

    reset = client.post(f"/api/admin/accounts/{account['id']}/password-reset", headers=admin_headers)
    assert reset.status_code == 200
    temporary_password = reset.json()["temporary_password"]
    assert len(temporary_password) >= 20
    assert client.post("/api/login", json={"phone": account["phone"], "password": "Secret1!"}).status_code == 401
    assert client.get(
        f"/api/orgs/{account['id']}/claims", headers={"X-Org-Token": account["token"]},
    ).status_code == 401

    signed_in = client.post(
        "/api/login", json={"phone": account["phone"], "password": temporary_password},
    )
    assert signed_in.status_code == 200 and signed_in.json()["must_change_password"] is True
    token = signed_in.json()["token"]
    assert client.get(
        f"/api/orgs/{account['id']}/claims", headers={"X-Org-Token": token},
    ).status_code == 403
    changed = client.post(
        f"/api/orgs/{account['id']}/password",
        json={"current_password": temporary_password, "new_password": "Updated-password-123!"},
        headers={"X-Org-Token": token},
    )
    assert changed.status_code == 200
    assert client.get(
        f"/api/orgs/{account['id']}/claims", headers={"X-Org-Token": token},
    ).status_code == 401
    assert client.get(
        f"/api/orgs/{account['id']}/claims",
        headers={"X-Org-Token": changed.json()["token"]},
    ).status_code == 200
    assert client.post(
        "/api/login", json={"phone": account["phone"], "password": "Updated-password-123!"},
    ).json()["must_change_password"] is False


def test_admin_daily_reports_include_pickup_and_cancel_events(client, monkeypatch):
    donor_id, donor_headers = reg(client, "Report donor", "WEDDING_VENUE")
    receiver_id, receiver_headers = reg(client, "Report receiver", "NGO")
    listing = post_listing(client, donor_id, donor_headers, quantity=10).json()
    report_date = datetime.now(IST).date()

    first = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver_id},
        json={"quantity": 1}, headers=receiver_headers,
    ).json()
    picked_up = client.post(
        f"/api/orgs/{donor_id}/claims/{first['id']}/pickup", headers=donor_headers,
    )
    assert picked_up.status_code == 200
    completed = client.post(
        f"/api/orgs/{receiver_id}/claims/{first['id']}/complete", headers=receiver_headers,
    )
    assert completed.status_code == 200

    second = client.post(
        f"/api/listings/{listing['id']}/claims", params={"org_id": receiver_id},
        json={"quantity": 1}, headers=receiver_headers,
    ).json()
    cancelled = client.post(
        f"/api/orgs/{receiver_id}/claims/{second['id']}/cancel", headers=receiver_headers,
    )
    assert cancelled.status_code == 200

    report = generate_daily_report(report_date)
    assert report["new_accounts"] == 2
    assert report["new_listings"] == 1
    assert report["reservations"] == 2
    assert report["picked_up"] == 1
    assert report["cancelled"] == 1
    regenerated = generate_daily_report(report_date)
    assert {**regenerated, "generated_at": report["generated_at"]} == report

    monkeypatch.setenv("BHOJAN_ADMIN_USERNAME", "admin")
    monkeypatch.setenv("BHOJAN_ADMIN_PASSWORD", "admin-secret")
    assert client.get("/api/admin/reports").status_code == 401
    assert client.get(f"/api/admin/reports/{report_date.isoformat()}/pdf").status_code == 401
    login = client.post("/api/admin/login", json={"username": "admin", "password": "admin-secret"})
    headers = {"X-Admin-Token": login.json()["token"]}
    reports = client.get("/api/admin/reports", headers=headers).json()
    by_date = {item["report_date"]: item for item in reports}
    assert by_date[report_date.isoformat()]["picked_up"] == 1
    assert by_date[report_date.isoformat()]["cancelled"] == 1
    pdf_response = client.get(
        f"/api/admin/reports/{report_date.isoformat()}/pdf", headers=headers,
    )
    assert pdf_response.status_code == 200
    assert pdf_response.headers["content-type"] == "application/pdf"
    assert pdf_response.content.startswith(b"%PDF-")
    details = daily_report_data(report_date)
    assert len(details["completed_pickups"]) == 1
    pickup_detail = details["completed_pickups"][0]
    assert (pickup_detail["food"], pickup_detail["unit"], pickup_detail["quantity"],
            pickup_detail["donor"], pickup_detail["receiver"]) == (
        "Dal / curry / sabzi", "plates", 1.0, "Report donor", "Report receiver",
    )
    assert details["rescued_quantity_by_unit"] == [{"unit": "plates", "quantity": 1.0}]
    assert client.get(
        "/api/admin/reports/not-a-date/pdf", headers=headers,
    ).status_code == 422
    future_date = (report_date + timedelta(days=1)).isoformat()
    assert client.get(
        f"/api/admin/reports/{future_date}/pdf", headers=headers,
    ).status_code == 422


def test_init_db_migrates_existing_database_for_reports_and_removes_otp_table(tmp_path, monkeypatch):
    database = tmp_path / "legacy.db"
    monkeypatch.setenv("BHOJAN_DB", str(database))
    legacy_schema = SCHEMA.replace(
        "    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0,1)),\n",
        "",
    ).replace(
        "    area_name  TEXT NOT NULL DEFAULT '',\n",
        "",
    ).replace(
        "    pincode    TEXT NOT NULL DEFAULT '',\n",
        "",
    ).replace(
        "CHECK (status IN ('RESERVED','CONFIRMED','PICKED_UP','COMPLETED','CANCELLED'))",
        "CHECK (status IN ('RESERVED','PICKED_UP','CANCELLED'))",
    ).replace(
        "    created_at  TEXT NOT NULL,\n    picked_up_at TEXT,\n    cancelled_at TEXT,\n    completed_at TEXT\n",
        "    created_at  TEXT NOT NULL\n",
    )
    assert "picked_up_at TEXT" not in legacy_schema
    with sqlite3.connect(database) as c:
        c.executescript(legacy_schema)
        c.execute(
            "INSERT INTO orgs (id,token,name,kind,phone,address,lat,lng,created_at,pw_hash,phone_key) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            ("legacy-org", "legacy-token", "Legacy", "WEDDING_VENUE", "9820011223",
             "Legacy address", 15.839, 74.513, utcnow().isoformat(), "legacy-hash", "9820011223"),
        )
        c.execute(
            "INSERT INTO listings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            ("legacy-listing", "legacy-org", "dal_curry", "Dal", "", 4, 3, "plates", 0, None,
             1, "ROOM", utcnow().isoformat(), (utcnow() + timedelta(hours=4)).isoformat(),
             "Legacy address", 15.839, 74.513, "ACTIVE", utcnow().isoformat()),
        )
        c.execute(
            "INSERT INTO claims (id,listing_id,org_id,quantity,total_price,code,status,created_at) "
            "VALUES (?,?,?,?,?,?,?,?)",
            ("legacy-claim", "legacy-listing", "legacy-org", 1, 0, "1234", "RESERVED", utcnow().isoformat()),
        )
        c.execute("CREATE TABLE otp_requests (phone_key TEXT PRIMARY KEY, code_hash TEXT NOT NULL)")
        c.execute("DROP TABLE food_images")

    init_db()

    with connect() as c:
        claim_columns = {row["name"] for row in c.execute("PRAGMA table_info(claims)")}
        claim_schema = c.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='claims'"
        ).fetchone()["sql"]
        legacy_claim = c.execute("SELECT id, status FROM claims WHERE id='legacy-claim'").fetchone()
        report_columns = {row["name"] for row in c.execute("PRAGMA table_info(daily_reports)")}
        org_columns = {row["name"] for row in c.execute("PRAGMA table_info(orgs)")}
        old_otp_table = c.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='otp_requests'"
        ).fetchone()
        food_image_table = c.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='food_images'"
        ).fetchone()
    assert {"picked_up_at", "cancelled_at", "completed_at"} <= claim_columns
    assert "'CONFIRMED'" in claim_schema and "'COMPLETED'" in claim_schema
    assert tuple(legacy_claim) == ("legacy-claim", "RESERVED")
    assert "must_change_password" in org_columns
    assert {"area_name", "pincode"} <= org_columns
    assert food_image_table
    assert {"report_date", "picked_up", "cancelled"} <= report_columns
    assert old_otp_table is None


def test_admin_can_list_and_delete_account(client, monkeypatch):
    monkeypatch.setenv("BHOJAN_ADMIN_USERNAME", "admin")
    monkeypatch.setenv("BHOJAN_ADMIN_PASSWORD", "admin-secret")
    account = client.post("/api/orgs", json=_org(name="Delete Me")).json()

    denied = client.get("/api/admin/accounts")
    assert denied.status_code == 401
    login = client.post("/api/admin/login", json={"username": "admin", "password": "admin-secret"})
    assert login.status_code == 200
    headers = {"X-Admin-Token": login.json()["token"]}

    accounts = client.get("/api/admin/accounts", headers=headers).json()
    assert any(a["id"] == account["id"] for a in accounts)
    deleted = client.delete(f"/api/admin/accounts/{account['id']}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "deleted"
    assert client.get("/api/admin/accounts", headers=headers).json() == []


def test_admin_login_is_rate_limited(client, monkeypatch):
    from auth import clear_failures

    monkeypatch.setenv("BHOJAN_ADMIN_USERNAME", "throttle-admin")
    monkeypatch.setenv("BHOJAN_ADMIN_PASSWORD", "admin-secret")
    bad = {"username": "throttle-admin", "password": "wrong"}
    for _ in range(8):
        assert client.post("/api/admin/login", json=bad).status_code == 401
    assert client.post("/api/admin/login", json=bad).status_code == 429
    clear_failures("admin:testclient:throttle-admin")


def test_passwords_are_not_stored_plain(client):
    client.post("/api/orgs", json=_org())
    from db import connect
    with connect() as c:
        h = c.execute("SELECT pw_hash FROM orgs").fetchone()[0]
    assert h.startswith("scrypt$") and "secret1" not in h
