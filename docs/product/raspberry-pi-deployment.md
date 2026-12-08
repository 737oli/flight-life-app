# Raspberry Pi Deployment

Flight Life runs two services in one Docker Compose project. FastAPI owns the roster and its SQLite database. Nginx serves the installable Expo web app and proxies its same-origin `/api/` requests to FastAPI on the Compose network.

## Start the stack

Clone or pull the `737oli/flight-life-app-server` and `737oli/flight-life-app` repositories into sibling directories with those names. From `flight-life-app-server/`:

```bash
test -e .env || cp deploy/pi.env.example .env
docker compose up -d --build --wait
curl -fsS http://127.0.0.1:8090/api/health
```

Open [Flight Life on localhost](http://127.0.0.1:8090). Settings defaults to `/api` in the Compose build, so the browser uses the same origin for the app and API. If the browser already has a saved API override, enter `/api` in Settings and tap **Check**.

The web service binds to loopback. Set `FLIGHT_LIFE_WEB_PORT` in the backend's ignored `.env` if another process uses port 8090. The optional direct backend port defaults to `127.0.0.1:8010`. Keep that binding for PWA-only use. Existing native clients can still use their configured backend address when `FLIGHT_LIFE_BIND_HOST` is set to the Pi's Tailscale IP. Start only the API with `docker compose up -d --build backend` when needed.

## Install on iPhone over Tailscale

1. Install Docker with Compose and connect the Pi and iPhone to your Tailscale network. Enable MagicDNS and HTTPS certificates for the tailnet.
2. Start the stack on the Pi. Publish the loopback web port within the tailnet using Tailscale Serve:

   ```bash
   sudo tailscale serve --bg http://127.0.0.1:8090
   tailscale serve status
   ```

3. Open the HTTPS URL printed by Tailscale in Safari. Use **Share → Add to Home Screen** and open Flight Life from the installed icon. Open **Settings** and tap **Check**, then verify Home, Calendar, and Decisions.
4. After the first online load, test reopening Home while offline. The service worker saves the app shell. Home can display its last successful schedule from the app's local cache. Refresh, uploads, live operations, and decision updates require the backend.

Tailscale Serve keeps access within the tailnet. Use tailnet policy to limit access to the intended devices. Keep Tailscale Funnel, public port forwarding, and public tunnels off for this deployment. The app expects the root of its HTTPS origin.

## Install from Render instead

For the current no-Pi deployment use the [hosted PWA and API guide](render-hosting.md). The instructions below are for a separate **frontend-only** static site built without the cloud flag or API rewrite. In this alternative the iPhone downloads the shell from Render, then contacts the Pi directly over Tailscale.

1. Create a Render **Static Site** from `737oli/flight-life-app` on `main`. Set Node 22 (`NODE_VERSION=22`), `SKIP_INSTALL_DEPS=true`, build command `npm ci && npm run build:render`, and publish directory `dist`. No provider keys, database, API rewrite, or Pi hostname belong in Render. The build exports directory indexes for deep links.
2. On the Pi, pull the updated backend and set `FLIGHT_LIFE_BROWSER_ORIGINS` in its ignored `.env` to the **exact HTTPS origin assigned to your site** (no path or wildcard). From the backend checkout run `docker compose up -d --build --wait backend`. This setting authorizes requests from that browser origin; it does not replace Tailscale access control. For Expo web on a LAN address, explicitly add its origin to the comma-separated list.
3. On the iPhone, open the Render URL in Safari. Tap **Share > Add to Home Screen**, turn on **Open as Web App** if offered, then tap **Add**. Launch the new icon before configuring Settings: the installed app can have separate storage from Safari or a Pi-hosted installation.
4. With Tailscale connected, enter the HTTPS address from `tailscale serve status` **plus `/api`** in **Settings > Backend > API URL** and tap **Check**. The hosted app sends no backend requests until configured. Do not enter the Render URL, a localhost URL, or any API key.
5. Load Home once, then disconnect Tailscale and confirm the last synced schedule remains readable without live updates. To troubleshoot, first open the Pi's HTTPS `/api/health` URL in Safari while connected. If it responds but Settings cannot connect, check the exact allowed browser origin and any local-network permission on the phone. The original Pi-hosted Home Screen install remains available without cross-origin requests.

## Runtime state

The Compose project uses the existing named volumes:

- `flight_life_runtime` at `/app/runtime` for SQLite.
- `flight_life_rosters` at `/app/rosters` for uploaded PDFs.
- `flight_life_logs` at `/app/logs` for runtime logs.

The backend runs `alembic upgrade head` on startup. Run Compose from the existing backend checkout using the same project name to keep the current volumes. Use `docker compose down` to stop the stack while retaining data. Keep provider credentials and the shared roster token in the backend's ignored `.env`. Browser API responses bypass the service worker and the proxy marks them `no-store`.

## Switch to the Flight desk roster

1. Set a dedicated `FLIGHT_DESK_API_TOKEN` in the Pi's ignored Compose env file and leave `FLIGHT_LIFE_SHARED_ROSTER_ENABLED=false`. The default `KLM_API_URL` is `https://klm-document-parser.onrender.com`. Keep the parser credential on the backend.
2. Run `docker compose up -d --build` with the existing named volumes. The startup migration adds publication and refresh fields to SQLite.
3. On the iPhone over Tailscale, open **Settings → Import Duty**. Review a currently published Duty Plan and one revised publication against the saved Flight Life roster. Resolve unexpected times, leg order, and coverage differences against the source before switching. Preview leaves the local schedule and manual decisions intact.
4. Save a private SQLite backup with the backend stopped. Set `FLIGHT_LIFE_SHARED_ROSTER_ENABLED=true` and recreate the backend with `docker compose up -d`. Use one backend worker for shared refresh coordination. Open **Import Duty**, review the preview, and tap **Import schedule**. Verify Home, Calendar, and eligible AMS-ending Decisions on the iPhone. Historical import records and source-PDF cleanup remain accessible through the backend API.
5. For future publications, upload the Duty Plan in Flight desk. Flight Life checks on launch and foreground, with a five-minute throttle. The manual import in Settings bypasses that throttle. Use a Flightbook roster import to verify the same publication and any retiming.

During an upstream outage, Flight Life serves its last saved shared roster. Preserve the pre-switch backup if a rollback is needed. The first shared refresh replaces overlapping local dates, so switching the env flag back by itself cannot restore the original local roster.

## Operational Notes

- Uploaded source PDFs remain in the `flight_life_rosters` Docker volume.
- The durable app data is the SQLite database in `flight_life_runtime`.
- AF/KLM, traffic, weather, and OpenAI credentials must be stored in ignored backend env config, never in the frontend.
- Exact home coordinates are backend-only decision-context data and must never be stored in frontend code, screenshots, logs, or committed docs.
- Cloudflare Tunnel remains deferred until authentication/security is designed.
