# BhojanChain Belagavi 🍲
Market vendors, wedding venues and restaurants list leftover **cooked and raw food**, free or at a low price.
NGOs and people in need find it **near them**, reserve it, and see **how long it stays safe to eat**.

## Run
    pip install -r requirements.txt
    cd backend && python -m uvicorn main:app --host 0.0.0.0 --port 8000
Open http://localhost:8000 (the web app is served by the same server; no build step).
Invented demo organizations and listings load on first run for local demos. Set `BHOJAN_SEED=0` before the first run on a real deployment to keep demo data out of production. Tests: `cd backend && python -m pytest`.

## How it works
- **Sign up** as market vendor / wedding venue / restaurant (donor) or NGO / person in need (receiver).
- **Share food**: pick the food type, quantity, price (0 = free), when it was cooked/bought, and room or cold storage.
- **Food images**: donors can attach JPG, PNG or WebP photos (up to 5 MB) to listings; images are validated and stored separately from SQLite.
- **Shelf life**: `backend/shelf_life.py` holds conservative safe-hours per food (rice 4h room / 24h cold, leafy greens 12h / 72h, milk 2h / 2 days ...).
  Safe-until = prepared time + limit. Donors may shorten the limit, never extend it. Reserving is blocked once it expires.
- **Nearby**: listings and organisations are sorted by distance from your location (GPS or city preset), with a radius filter.
- **Reserve**: atomic stock decrement, duplicate active-reservation prevention, a 4-digit pickup code, and Reserved → Confirmed → Picked Up → Completed or Cancelled workflow; donors see incoming reservations.
- **Profile locations**: donors and NGOs can update their address, verified Belagavi PIN and map coordinates. Donor listing pickup points are updated with the profile.
- **Maps and routes**: listing and reservation maps use saved pickup/drop coordinates. NGOs can select up to eight available listings and plan an OR-Tools visiting order using OSRM road distances, returning to the NGO location. OSRM route geometry is drawn when available; the app does not invent distances or route lines.
- **Admin analytics**: real database totals, daily/weekly/monthly/yearly trends, unit-aware rescued quantities, food distribution charts and CSV export.

## Algorithms used
- **Binary search** finds an exact area name in the sorted frontend index, and an exact name or alias in the standalone browser demo (`O(log n)` per lookup after sorting).
- **Merge sort** orders nearby organisations and food listings by distance/expiry in the backend and browser demo. It is stable and runs in `O(n log n)`.
- **OR-Tools route optimization** chooses an NGO pickup order from an OSRM road-distance matrix for up to eight selected listings. Public routing availability is required; if the distance service fails, planning reports an error, and if only route geometry fails, the actual matrix distance is shown without a drawn line.
- **Greedy selection** picks the lowest-estimated-fare ride that can carry the requested load in the frontend. Ride prices remain estimates, not live fare quotes.

Shelf-life values are guidance only. Always check smell, look and texture before eating.

## Belagavi (Belgaum) setup
- `backend/belagavi_areas.json` lists 24 Belagavi areas (Camp, Tilakwadi, Shahapur, Udyambag, Khade Bazaar, Mahantesh Nagar ...).
  **The coordinates are approximate area centres (about 1 km), not surveyed points.** Fix or add areas in that file; the server and the web app both read it.
- **Address checks** (`backend/areas.py`): area must be one of the list; donors must give a street/shop/landmark (5+ characters);
  supplied PIN codes must pass six-digit format checks and are verified through a public lookup service against India Post district/state records for Belagavi; an optional exact map pin must be inside Belagavi and within 6 km of the chosen area.
  The saved address is built as `street, area, Belagavi pincode`.
- **Ride cost** (`RIDE` table at the top of `frontend/app.js`): Rapido Bike, Rapido Auto, Uber Auto, Uber Go.
  fare = base (covers first 2 km) + per-km beyond it + booking fee, shown as a range (-10% / +20%), using road distance = straight line x 1.35.
  These are estimates from typical Karnataka city fares, **not live prices**. Rapido and Uber publish no rate cards or free fare API.
  Edit the numbers to match what you see in the apps in Belagavi. Shown on each listing, in the reserve dialog, on the pickup code screen, and in the Ride cost tab.
- Demo data uses invented names and placeholder phone numbers.

## Accounts and sharing data between phones
Accounts use a strictly formatted Indian mobile number + password (stored hashed); no OTP provider or OTP configuration is required. Phone ownership is not independently verified, so do not describe accounts as phone-verified. Password recovery is admin-assisted after an identity check; the admin issues a temporary password, and the user must change it before using the account. A supplied PIN needs internet access to India Post's directory. The map uses Leaflet/OpenStreetMap, Nominatim address search, and OSRM routing; if these public services are unavailable, map search/routing may be unavailable, with no route distance fabricated. Data lives on the server, so all phones share it and the app refreshes itself every 15 seconds.
The admin panel includes daily report snapshots and database-backed analytics exports. See `DEPLOY.md` to configure PythonAnywhere report scheduling and persistent image storage.
The admin login lets a configured administrator view accounts and delete fraudulent accounts and their listings/claims.
See `DEPLOY.md` to put the server online (free laptop tunnel, PythonAnywhere, or a host with a persistent disk).
