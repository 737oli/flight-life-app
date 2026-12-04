# Local development and deliberate releases

The two repositories have independent release histories. Work and push on `develop` in each. Render watches `main`; a push to `main` is a release, not a backup. The installed iPhone PWA stays on the hosted version.

## Run on the Mac

From the backend repo, activate the local Python environment. For ordinary private development, pin **both** database URLs to an ignored local SQLite file before migrating or starting the API:

```sh
source .venv/bin/activate
export RENDER=false FLIGHT_LIFE_HOSTED=false FLIGHT_LIFE_SHARED_ROSTER_ENABLED=false
export FLIGHT_LIFE_DATABASE_URL="sqlite:///$PWD/runtime/development.sqlite3"
export FLIGHT_LIFE_MIGRATION_DATABASE_URL="$FLIGHT_LIFE_DATABASE_URL"
python -m alembic upgrade head
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8010
```

In the frontend repo, start the development frontend:

```sh
EXPO_NO_DOTENV=1 EXPO_PUBLIC_FLIGHT_LIFE_CLOUD=false EXPO_PUBLIC_FLIGHT_LIFE_HOSTING=local \
  EXPO_PUBLIC_FLIGHT_LIFE_API_URL=http://127.0.0.1:8010 npm run start -- --localhost --clear
```

Open `http://127.0.0.1:8090` in a fresh browser profile/tab with no saved backend override. Confirm the local API URL in Settings. Clear Metro's cache when switching hosted/private builds; a previous bundle can otherwise show the wrong sign-in mode.

**Phone over trusted Wi-Fi:** Use the Mac's Wi-Fi IP instead of `127.0.0.1` for both URLs. Bind the backend to that LAN IP and start it with `FLIGHT_LIFE_BROWSER_ORIGINS=http://<mac-ip>:8090`; use `--lan --clear` instead of `--localhost --clear` for Expo. In a separate Safari tab open `http://<mac-ip>:8090` and check that Settings points to `http://<mac-ip>:8010`. Do not expose this unauthenticated backend on public Wi-Fi or the internet. This does not reconfigure the installed Render PWA.

## Flight Life Test: interactive iPhone scenarios

On the Mac, with the backend venv and frontend dependencies installed, run this from the workspace:

```sh
bash flight-life-app-server/scripts/start-scenario-lab.sh
```

Keep the Mac awake on trusted Wi-Fi. Open the printed **controller** URL on the Mac and the separate **iPhone** URL in Safari on the same network. Use Safari's Add to Home Screen and name it **Flight Life Test** if desired. This local HTTP rehearsal does not provide production offline/service-worker behavior. Do not use the installed Render app, a public tunnel or port forwarding. If Wi-Fi uses another interface, pass its private IPv4 address to the launcher. Pass `127.0.0.1` for Mac-only testing or set `LAB_PORT` to change port 8093.

1. Select a preset and **Start / restart**. Reload the test app to clear the previous run's device baseline. Each run puts fictional ZZ9001 about 45 minutes from departure, including on weekends.
2. Open the flight from Home or Calendar and wait for B24. Close the detail and open Settings. Keep the app in the foreground.
3. Use the controller's step button. Wait up to 65 seconds per update. Stand/TOBT should show a red `+10'` next to the previous and new TOBT. Aircraft swap should produce one two-field popup. For CTOT, acknowledge each popup before moving on: first assignment has no delta, then expect red `+10'` and green `-15'` alongside the previous and new UTC times. An outage followed by unchanged recovery should produce no popup. For two successive stand changes, leave the first popup visible, apply the second change, allow another polling cycle, then acknowledge the first popup.
4. **Got it** should leave you in place; **View flight** should open ZZ9001. Repeat with a fresh run. Stop the launcher with Control-C.

Each preset includes 31 consecutive roster days starting on the UTC date of ZZ9001. Home shows seven days; Calendar shows the full roster, and Decisions has AMS-ending duties beyond the first week. The first pairing is ZZ9001 from AMS to TST with a hotel layover, then a pickup and ZZ9002/ZZ9003 back to AMS via SYN. Later dates include two- and three-day European pairings, early and late AMS returns, simulator training, standby and off-day blocks. Open any leg for its fictional briefed crew, including a different first officer on ZZ9003. Only ZZ9001 receives simulated live operations updates. This is a plausible UI test fixture, not a legality-checked roster.

Only the provider and roster inputs are fictional; the operations and crew endpoints, monitor and popup are the app's normal code. The launcher uses a temporary SQLite database, disables external provider requests and serves a dedicated same-origin test build. No login, real briefing, API key, production database or hosting change is needed.

## Rehearse without deploying

1. In each repo run `git fetch origin`, `git status -sb`, `git rev-parse origin/main origin/develop`, `git log --oneline origin/main..origin/develop`, and `git diff --stat origin/main...origin/develop`. Record the two candidate SHAs and each service's **live deploy ID and commit** in Render. Test clean checkouts at those candidate SHAs; re-test if the candidate changes.
2. Backend: run `python -m pytest`. Frontend: run `npm run test`, `npm run typecheck`, `npm run lint`, and `TMPDIR="$(mktemp -d)" EXPO_NO_DOTENV=1 EXPO_PUBLIC_FLIGHT_LIFE_CLOUD=true npm run build:render` (isolated Metro cache, no deploy).
3. For the browser smoke use **synthetic data only**. Instead of the normal backend, run `python -m scripts.rehearse_local` from the backend repo. It serves the fictional publication with the real local API, a disposable SQLite database, no inherited provider settings and no outgoing provider requests. It binds only to loopback. If 8010 is occupied, pass e.g. `--port 8011` and use the same port in the frontend API URL. Never stop another project to free a port.
4. With the local frontend above, verify Home shows all seven dates including off days. Tap a fictional flight: the sheet shows Roster Plan and Operations. Close it and open Calendar: check the full agenda extends past Home and contains the same duty. Stop both rehearsal processes when finished. Do not import a real roster, point at Neon, merge, or touch Render settings for this check.

## Release only on explicit request

- **"Commit and push" means push to `develop`. Only "release to production" authorizes promoting the tested batch to `main`.** No scheduled merges or staging service.
- Fetch again and compare both branch tips with the recorded SHAs. If either changed, stop and review the new range. Promote only the reviewed commits from each affected repo, by fast-forward when possible. A divergent history requires reconciliation and a new rehearsal on `develop`, never a force push.
- For a paired change, promote the backward-compatible backend first. Wait for its expected commit to be live. Through the production PWA origin check `GET /api/health` returns 200 with JSON status `ok`, and signed-out `GET /api/schedule/next-7-days` returns 401. On any failure stop; **do not release the frontend**. Review migration compatibility before any rollback.
- Then promote the frontend, verify its live commit, and reopen the iPhone app to check owner sign-in and the planned schedule. Record the released SHAs/deploy IDs, without roster details. Return local checkouts to `develop`.
- To verify a **non-release** push, compare `git ls-remote --heads origin main develop` and both services' latest/live Render deploy IDs against the pre-push baseline: only the intended `develop` refs should move.
