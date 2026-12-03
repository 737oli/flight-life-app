# Current Status: Flight Life App

Last updated: 2026-12-03

## Current State

The app has a working private single-user baseline:

- Backend imports roster PDFs, parses and persists roster data, preserves dates outside the imported roster period, and exposes schedule, preferences, traffic-aware decisions, operations, AI advisor, import-history, and operational-readiness APIs.
- Frontend shows Home, Calendar, Decisions, Settings Duty Plan preview and import from Flight desk, local data reset, provider readiness, operations panels, deterministic decision surfaces with TomTom commute reasoning when available, and on-demand AI advisor context.
- Shared docs are tracked in both child repositories, with the backend repo as the canonical source.
- Docker Compose runs FastAPI and the installable Expo PWA. Tailscale Serve provides the private HTTPS install URL on Raspberry Pi.
- The [hosted PWA and API](docs/product/render-hosting.md) use Render and dedicated Neon PostgreSQL/Auth. After iPhone acceptance, production switched to the real database. The QA database is separate and retained; the Pi/SQLite deployment remains supported.
- Home includes the [AMS departure and turnaround brief](docs/product/api-contracts.md#ams-departure-and-turnaround), stand-based transport chips, and a popup-only countdown. Validate live target availability and the inbound on-block observation during an actual AMS turn.

## Active Milestone

The Flight desk roster comparison and shared-source switch are implemented behind backend configuration. The Pi remains in local PDF mode by default. Validate the preview against a current and revised publication on the iPhone before enabling shared mode.

Most recent completed local issues:

- `048` Real roster batch QA and text false positive guard.
- `049` Settings local data reset.
- `050` TomTom commute in Decisions.
- `051` TomTom time-specific routing.
- `052` Decisions full roster horizon.

## Manual Validation Still Open

- `023` Tailscale Raspberry Pi smoke test remains a real-device/manual validation item. The shared roster rollout adds a Flight desk preview, refresh, and comparison with Flightbook to that device acceptance.
- Live AF/KLM, TomTom, and OpenAI behavior still requires local credentials and operational-window/manual checks.

## Local Development Ports

- Backend API: `http://127.0.0.1:8010`
- Compose PWA or Expo frontend: port `8090`

Useful commands:

```bash
cd flight-life-app-server
uvicorn main:app --reload --host 0.0.0.0 --port 8010
python -m pytest

cd ../flight-life-app
npm run start
npm run test
npm run lint
npm run typecheck
```

## Current Risks

- Pi/Tailscale path is designed and documented, but still needs real-device validation.
- Frontend automated coverage currently includes deterministic presenter tests and backend API-client boundary tests; native/device automation remains out of scope.
- Source-of-truth boundaries must remain explicit: roster data is planned baseline, live/traffic/weather/AI data is annotation or decision context only.
- Parser reliability should continue to be checked with each new real roster release using counts-only local QA and sanitized regression fixtures for any new edge case.
- The April-May 2026 private roster batch QA passed for normal IDP rosters; a structurally incompatible `duty-plan` PDF rejects before import.
- Real roster PDFs, parsed private outputs, exact home coordinates, secrets, and screenshots with private data must remain uncommitted.

## Next Recommended Work

1. In hosted Settings, check Operational readiness and manually preview/import the first real Flight desk publication.
2. Verify a real near-departure flight, predicted traffic and an on-demand advisor result on the iPhone. Provider readiness is not a connectivity or billing check.
3. Run issue `023` when the Raspberry Pi is available.
