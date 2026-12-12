# BhojanChain Belagavi 🍲
Market vendors, wedding venues and restaurants list leftover **cooked and raw food**, free or at a low price.
NGOs and people in need find it nearby, reserve it, and see a conservative **handling-time guidance window**.

## Run
    pip install -r requirements.txt
    cd backend && python -m uvicorn main:app --host 0.0.0.0 --port 8000
Open http://localhost:8000 (the web app is served by the same server; no build step).
Invented demo organizations and listings load on first run for local demos. Set `BHOJAN_SEED=0` before the first run on a real deployment to keep demo data out of production. Tests: `cd backend && python -m pytest`.

## How it works
- **Sign up** as market vendor / wedding venue / restaurant (donor) or NGO / person in need (receiver).
- **Share food**: pick the food type, quantity, price (0 = free), when it was cooked/bought, and room or cold storage. Donors also record a handling checklist and may add a temperature reading.
- **Safety screening**: the checklist and temperature are donor-reported information only. They are not verified and do not certify food as safe; harmful germs may not be visible. Reservations are blocked after the guidance window expires.
- **Food images**: donors can attach JPG, PNG or WebP photos (up to 5 MB) to listings; images are validated and stored separately from SQLite.
- **Shelf life**: `backend/shelf_life.py` holds conservative safe-hours per food (rice 4h room / 24h cold, leafy greens 12h / 72h, milk 2h / 2 days ...).
  Safe-until = prepared time + limit. Donors may shorten the limit, never extend it. Reserving is blocked once it expires.
- **Nearby and matching**: listings and organisations are sorted by distance from your location (GPS or city preset), with a radius filter. Receivers can state a requested quantity and estimated pickup load. Recommendations use an explainable heuristic (distance 35%, urgency 25%, free status 10%, quantity fit 20%, stated load fit 10%), not machine learning; load conversions are rough estimates and do not verify capacity.
- **Reserve**: atomic stock decrement, duplicate active-reservation prevention, a 4-digit pickup code, and Reserved → Confirmed → Picked Up → Completed or Cancelled workflow; donors see incoming reservations.
- **Profile locations**: donors and NGOs can update their address, verified Belagavi PIN and area. Saved coordinates are retained unless the area changes; changing it uses that area's approximate centre. Donor listing pickup points are updated with the profile.
- **Notifications**: nearby receivers are notified about new listings, and participants about reservation changes. The app polls while open; browser alerts are opt-in and work while the app is running. Background push needs a separately configured push service.
- **Pickup planning**: NGOs can select up to eight available listings and plan an OR-Tools visiting order using OSRM road distances, returning to the NGO location. A schematic route view shows OSRM geometry, with an optional link to turn-by-turn directions in Google Maps.
- **Ratings and reports**: after a pickup is completed, participants can rate coordination; receivers can additionally rate food condition at handover and listing accuracy. Ratings are not food-safety proof. Users can report listing concerns for administrator review.
- **Impact dashboard**: public totals count only completed pickups and show quantities by their original unit. Quantities listed in plates are counted as plate portions; other units are not converted into meals or emissions.
- **Admin analytics and moderation**: real database totals, daily/weekly/monthly/yearly trends, unit-aware rescued quantities, food distribution charts, CSV export and a queue for user reports. Admins can download a daily PDF with actual date-bounded activity counts and completed-pickup details.
- **Language and connectivity**: English, Kannada, Hindi and Marathi interface options, with translated navigation and common controls. The app shell is cached, and the last food list is available offline as read-only, with a stale-data warning.

## Algorithms used
- **Binary search** finds an exact area name in the sorted frontend index, and an exact name or alias in the standalone browser demo (`O(log n)` per lookup after sorting).
- **Merge sort** orders nearby organisations and food listings by distance/expiry in the backend and browser demo. It is stable and runs in `O(n log n)`.
- **Recommendation ranking** uses transparent weights for distance (35%), time-window urgency (25%), free status (10%), requested quantity (20%) and stated pickup load capacity (10%). Without optional amount/capacity preferences, those dimensions use neutral scores. It does not infer food quality or verify real vehicle capacity.
- **OR-Tools route optimization** chooses an NGO pickup order from an OSRM road-distance matrix for up to eight selected listings. Public routing availability is required; if the distance service fails, planning reports an error. When route geometry is returned, the UI draws a schematic polyline; map directions open only when the user clicks the external link.
- **Greedy selection** picks the lowest-estimated-fare ride that can carry the requested load in the frontend. Ride prices remain estimates, not live fare quotes.

Handling-time values and checklists are guidance only—not a guarantee. Do not rely on a photo, checklist, smell or appearance to prove food is safe. Follow local food-safety guidance.

## Belagavi (Belgaum) setup
- `backend/belagavi_areas.json` lists 24 Belagavi areas (Camp, Tilakwadi, Shahapur, Udyambag, Khade Bazaar, Mahantesh Nagar ...).
  **The coordinates are approximate area centres (about 1 km), not surveyed points.** Fix or add areas in that file; the server and the web app both read it.
- **Address checks** (`backend/areas.py`): area must be one of the list; donors must give a street/shop/landmark (5+ characters);
  supplied PIN codes must pass six-digit format checks and are verified through a public lookup service against India Post district/state records for Belagavi. Location matching uses saved coordinates for nearby search; new profiles use approximate area centres.
  The saved address is built as `street, area, Belagavi pincode`.
- **Ride cost** (`RIDE` table at the top of `frontend/app.js`): Rapido Bike, Rapido Auto, Uber Auto, Uber Go.
  fare = base (covers first 2 km) + per-km beyond it + booking fee, shown as a range (-10% / +20%), using road distance = straight line x 1.35.
  These are estimates from typical Karnataka city fares, **not live prices**. Rapido and Uber publish no rate cards or free fare API.
  Edit the numbers to match what you see in the apps in Belagavi. Shown on each listing, in the reserve dialog, on the pickup code screen, and in the Ride cost tab.
- Demo data uses invented names and placeholder phone numbers.

## Accounts and sharing data between phones
Accounts use a strictly formatted Indian mobile number + password (stored hashed); no OTP provider or OTP configuration is required. Phone ownership is not independently verified, so do not describe accounts as phone-verified. Password recovery is admin-assisted after an identity check; the admin issues a temporary password, and the user must change it before using the account. A supplied PIN needs internet access to India Post's directory. The map is a schematic drawing of OSRM route geometry, not a street-tile map. OSRM road distances are not fabricated when routing is unavailable. Data lives on the server, so all phones share it and the app refreshes itself every 15 seconds. Browser notifications are polled while the app is open; this deployment does not implement background web push.
The admin panel includes daily report snapshots and database-backed analytics exports. See `DEPLOY.md` to configure PythonAnywhere report scheduling and persistent image storage.
The admin login lets a configured administrator view accounts and delete fraudulent accounts and their listings/claims.
See `DEPLOY.md` to put the server online (free laptop tunnel, PythonAnywhere, or a host with a persistent disk).
