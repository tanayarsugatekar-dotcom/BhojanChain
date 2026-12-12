# Putting BhojanChain online so every phone shares the same data

The server in `backend/` holds the accounts and listings and also serves the web app, so ONE address
is the website, the installable app and the API. Everyone who opens that address sees the same food,
and new listings appear on other phones within about 15 seconds without refreshing.

## Option A: free, from your own laptop (good for a college demo)
1. `pip install -r requirements.txt`
2. `cd backend && python -m uvicorn main:app --host 0.0.0.0 --port 8000`
3. Install Cloudflare's free `cloudflared` and run: `cloudflared tunnel --url http://localhost:8000`
   It prints an https link such as https://something.trycloudflare.com. Open it on any phone.
The laptop must stay on and online. Data is saved in `backend/bhojanchain.db` and uploaded images in `backend/uploads/` on the laptop.
(Set `BHOJAN_SEED=0` first if you do not want the demo listings.)

## Option B: no-card hosting with PythonAnywhere
PythonAnywhere's free Beginner account can keep the SQLite database on its persistent home directory and serves the app over HTTPS. Its free plan has limited daily CPU and storage, so it is best for a small demo rather than a high-traffic production service.

1. Create a free Beginner account at [pythonanywhere.com](https://www.pythonanywhere.com/registration/register/beginner/), then open a Bash console.
2. Clone this repository into your home directory (or upload the project files). In the console:
   ```
   git clone https://github.com/tanayasugatekar/bhojanchain.git
   cd ~/bhojanchain
   mkvirtualenv --python=/usr/bin/python3.13 bhojanchain
   pip install -r requirements.txt
   ```
   If the repository is private, use PythonAnywhere's GitHub authentication to clone it, or upload the files from the private repository.
3. In the **Web** tab, add a web app using **Manual configuration** and the same Python version as the virtualenv.
4. Set the web app's virtualenv to `/home/<your-username>/.virtualenvs/bhojanchain`.
5. Edit the WSGI configuration file linked in the Web tab. Replace its contents with:
   ```
   import os
   import sys

   project = "/home/<your-username>/bhojanchain/backend"
   if project not in sys.path:
       sys.path.insert(0, project)

   os.environ["BHOJAN_SEED"] = "0"
   os.environ["BHOJAN_DB"] = "/home/<your-username>/bhojanchain/backend/bhojanchain.db"
   os.environ["BHOJAN_UPLOAD_DIR"] = "/home/<your-username>/bhojanchain/backend/uploads"
   from wsgi import application
   ```
   Replace `<your-username>` with your PythonAnywhere username.
   `BHOJAN_DB` and `BHOJAN_UPLOAD_DIR` point to the SQLite file and image directory in your persistent home directory. Keep both paths unchanged when updating code so existing records and images remain available.
   The supplied WSGI adapter creates its event loop inside each uWSGI worker. Keep your existing `BHOJAN_ADMIN_USERNAME` and `BHOJAN_ADMIN_PASSWORD` settings if admin access is enabled. Remove the old third-party authentication settings.
6. Click **Reload** in the Web tab and open `https://<your-username>.pythonanywhere.com/api/health`. A healthy service returns `{"status":"ok"}`. Then open the same address without `/api/health` to install the app on phones.
7. In **Tasks → Scheduled tasks**, if your account supports scheduled tasks, add a daily task shortly after midnight India time:
   ```
   /home/<your-username>/.virtualenvs/bhojanchain/bin/python /home/<your-username>/bhojanchain/backend/daily_report.py
   ```
   It saves the previous India-local calendar day's report. If `BHOJAN_DB` is set to a custom path in WSGI, set the same value for this scheduled task.

The SQLite database is stored at `backend/bhojanchain.db` in your home directory and persists across app reloads. Back it up regularly. Scheduled tasks may not be available on newer PythonAnywhere free accounts; check the Tasks tab or account plan. Without a scheduled task, run the report script manually when needed.

## Option C: paid always-on hosting with auto-deploy (Render, Railway or Fly.io)
1. Put this folder on GitHub.
2. Create a web service from the repo using the `Dockerfile` (on Render, "New > Blueprint" reads `render.yaml`).
3. Attach a persistent disk/volume mounted at `/data`. The app stores the database at `/data/bhojanchain.db` and food images at `/data/uploads`; without persistent storage, both are wiped on restart or deploy.
   Free tiers usually have no persistent disk, so check the host's current plans.
4. Open the address the host gives you. Phone: browser menu > "Install app" / "Add to Home Screen".

## How changes reach users automatically
| You change | What happens |
|---|---|
| Listings, reservations, accounts | Stored on the server; every phone sees them within ~15 seconds. |
| Code (`frontend/` or `backend/`) | `git push`; the host redeploys. Installed apps load the new version the next time they open online. |
| Areas (`backend/belagavi_areas.json`) | Same as code. |
| Ride rates (`RIDE` in `frontend/app.js`) | Same as code. |

## Good to know
- Back up the `bhojanchain.db` file and the matching `uploads/` directory. The database stores image metadata and references; the image bytes are separate files.
- Sign-in uses a format-validated Indian mobile number and password. Passwords are stored hashed (scrypt); no OTP provider/configuration is required.
- Mobile numbers are not independently verified, so do not treat them as proof of phone ownership. For forgotten passwords, an admin must identity-check the user and issue a temporary password. The account is restricted until the user signs in and changes it.
- A supplied PIN code is checked through a public lookup service against India Post district/state records; registration without a PIN remains available if that service is unreachable. Food photos accept JPG, PNG and WebP files up to 5 MB and are stored under `BHOJAN_UPLOAD_DIR` (default: `backend/uploads`); configure this directory on persistent storage in deployments.
- NGO route planning uses Google OR-Tools (installed from `requirements.txt`) with OSRM road distances for up to eight pickups and an NGO return destination. The UI draws a schematic from returned route geometry; it does not load map tiles. A user may open turn-by-turn directions in Google Maps. OSRM requires outbound network access and may be rate-limited or blocked by hosting allowlists; if routing is unavailable, planning reports the issue and does not invent a distance.
- New listing and reservation events appear through polling while the app is open. Optional browser notifications are not background push; production background alerts require configuring a push provider and subscription lifecycle.
- SQLite initialization creates the safety checklist, ratings, notifications and moderation-report tables on existing databases. Make a database backup before deployment upgrades.
- Using only the web files on Netlify or similar: edit `frontend/config.js` and set `window.BHOJAN_API` to the server's address.

## Admin configuration and daily reports
- Set `BHOJAN_ADMIN_USERNAME` and `BHOJAN_ADMIN_PASSWORD` in the PythonAnywhere WSGI config before importing `wsgi`.
- Daily reports include new accounts, new listings, reservations, pickups, cancellations, quantities rescued by unit, and the food/donor/receiver details for completed pickups. The scheduled task stores one snapshot per India-local date; admins can download each report as PDF or CSV. PDFs are generated from the database for that India-local date, not fabricated metrics. If `BHOJAN_SEED=1`, seeded demo records are included; use `BHOJAN_SEED=0` for a production database. If scheduling is unavailable, opening the report panel creates the previous day's missing summary.
- **Admin → Accounts & analytics** shows actual database totals, daily/weekly/monthly/yearly reservation trends, completed food distribution, rescued quantities grouped by unit, and a CSV export. No analytics demo data is generated.
- If scheduled tasks are unavailable, run the same command manually after midnight India time; it saves the previous day's report.
- For an existing PythonAnywhere deployment, update the code, install the updated `requirements.txt`, preserve the database and upload directories, and reload the web app. OR-Tools is an added Python dependency; ensure the deployment's Python version has a compatible wheel.
- `BHOJAN_ADMIN_USERNAME` and `BHOJAN_ADMIN_PASSWORD` protect the admin account-management screen.
