"""Belagavi (Belgaum) areas and address checking. Data lives in belagavi_areas.json (shared with the web app)."""
import asyncio
import json
import re
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

from geo import haversine_km

DATA = json.loads((Path(__file__).parent / "belagavi_areas.json").read_text(encoding="utf-8"))
AREAS = DATA["areas"]
BY_NAME = {n.lower(): a for a in AREAS for n in [a["name"], *a.get("aliases", [])]}
PIN_RE = re.compile(r"[1-9]\d{5}")


class AddressError(ValueError):
    pass


class AddressVerificationUnavailable(AddressError):
    pass


def _lookup_pincode(pincode):
    request = Request(
        f"https://api.postalpincode.in/pincode/{pincode}",
        headers={"Accept": "application/json", "User-Agent": "BhojanChain/1.0"},
    )
    with urlopen(request, timeout=4) as response:
        return json.loads(response.read(65536))


async def verify_belagavi_pincode(pincode):
    """Check a supplied PIN using the public PIN lookup service.

    Kept for callers that need district-only verification. Registration and
    profile updates should prefer verify_belagavi_pincode_for_area().
    """
    await verify_belagavi_pincode_for_area(pincode, None)


def _office_text_matches_area(office, area_name):
    a = BY_NAME.get((area_name or "").strip().lower())
    if not a:
        return False

    names = [a["name"], *a.get("aliases", [])]
    office_name = str(office.get("Name", ""))
    office_description = str(office.get("Description", "") or "")
    haystack = " ".join((office_name, office_description)).casefold()

    def normalized(value):
        return re.sub(r"[^a-z0-9]+", "", value.casefold())

    for name in names:
        needle = normalized(name)
        office_normalized = normalized(haystack)
        if needle and len(needle) >= 4 and needle in office_normalized:
            return True

    # Common area names do not always appear in office names. These aliases
    # cover the compact names returned by India Post for central Belagavi.
    area_aliases = {
        "khade bazaar / fort": ("belgaum", "camp", "khade", "fort"),
        "camp": ("camp", "belgaum"),
        "kapileshwar road": ("kapileshwar", "belgaum"),
        "belagavi": ("belgaum",),
    }
    aliases = area_aliases.get(a["name"].casefold(), ())
    return any(alias in haystack for alias in aliases)


async def verify_belagavi_pincode_for_area(pincode, area_name):
    try:
        result = await asyncio.to_thread(_lookup_pincode, pincode)
    except (OSError, URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise AddressVerificationUnavailable(
            "We could not verify this PIN code right now. Try again or leave it blank."
        ) from exc
    if not isinstance(result, list) or not result or not isinstance(result[0], dict):
        raise AddressVerificationUnavailable("The PIN code verification service returned an invalid response.")
    offices = result[0].get("PostOffice") if result[0].get("Status") == "Success" else None
    if not isinstance(offices, list):
        offices = []
    belongs_to_belagavi = any(
        isinstance(office, dict)
        and str(office.get("State", "")).casefold() == "karnataka"
        and str(office.get("District", "")).casefold() in {"belgaum", "belagavi"}
        and str(office.get("Pincode", "")) == pincode
        for office in (offices or [])
    )
    if not belongs_to_belagavi:
        raise AddressError("Pincode must be a valid PIN code in Belagavi district.")
    if area_name:
        belongs_to_area = any(
            isinstance(office, dict)
            and _office_text_matches_area(office, area_name)
            for office in offices
        )
        if not belongs_to_area:
            raise AddressError(
                f"Pincode {pincode} does not match the selected area '{BY_NAME[(area_name or '').strip().lower()]['name']}'. "
                "Choose the area that belongs to this PIN code."
            )


def resolve_address(area, street, pincode, lat, lng, required_street):
    """Return (full_address, lat, lng) or raise AddressError with a message the user can act on."""
    a = BY_NAME.get((area or "").strip().lower())
    if not a:
        raise AddressError("Choose your area of Belagavi from the list")
    street = " ".join((street or "").split())
    if required_street and (len(street) < 5 or not re.search(r"[A-Za-zಀ-೿]", street)):
        raise AddressError("Enter a street, shop or landmark (at least 5 characters), e.g. 'Shop 14, near Kapileshwar Temple'")
    pincode = (pincode or "").strip()
    if pincode and not PIN_RE.fullmatch(pincode):
        raise AddressError("Pincode must be a valid 6-digit Indian PIN code.")
    if lat is None or lng is None:
        lat, lng = a["lat"], a["lng"]
    b = DATA["bbox"]
    if not (b["lat"][0] <= lat <= b["lat"][1] and b["lng"][0] <= lng <= b["lng"][1]):
        raise AddressError("That location is outside Belagavi")
    d = haversine_km(lat, lng, a["lat"], a["lng"])
    if d > DATA["max_pin_distance_km"]:
        raise AddressError(f"The saved location is {d:.1f} km from {a['name']}. Pick the area it belongs to.")
    parts = [street, a["name"], f"Belagavi {pincode}".strip()]
    return ", ".join(p for p in parts if p), lat, lng
