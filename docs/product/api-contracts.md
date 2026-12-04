# API Contracts

## Purpose

This file is the shared index for backend endpoints consumed by the mobile app. It records ownership, frontend consumers, and source-of-truth constraints so future work does not infer contract behavior from UI code alone.

Base local backend URL:

```text
http://127.0.0.1:8010
```

The Compose PWA uses the same paths under the same-origin `/api` prefix. Nginx forwards requests to FastAPI and marks responses `Cache-Control: no-store`.

## Source-Of-Truth Rules

On Render, `/api` is a same-origin rewrite. Hosted-only auth endpoints: POST `/auth/login` (email, password), GET `/auth/session` (owner ID, dataset), POST `/auth/logout`, POST `/auth/request-reset` (email) and POST `/auth/reset` (token, password). Only health and session bootstrap/recovery/logout are public. All mutations require the exact site Origin. Protected reads/writes require an owner cookie; `401`/`403` lock the client. Never cache HTTP API responses. The first hosted shared refresh requires `?confirmed=true` from Settings; an automatic first refresh returns `409 first_import_confirmation_required`. See [hosted runbook](render-hosting.md).

- Roster PDFs define the planned schedule.
- Schedule endpoints return planned roster facts and must not silently hide, reorder, or rewrite duties.
- AF/KLM operations data annotates eligible near-term flights only.
- Traffic, weather, and AI advisor data are decision context only.
- Backend owns credentials and external API calls. The frontend never calls AF/KLM, TomTom, Open-Meteo, or OpenAI directly.
- Raw PDFs, SQLite files, logs, exact home coordinates, and secrets stay in ignored backend runtime storage.

## Endpoint Index

| Endpoint | Method | Backend Owner | Frontend Consumer | Notes |
| --- | --- | --- | --- | --- |
| `/health` | `GET` | `main.py` | Settings connection check | No secrets; used to validate configured API URL. |
| `/rosters/import` | `POST` | `flight_life/api.py`, import/parser services | Direct API in local PDF mode | Accepts one PDF in local PDF mode. Shared mode returns `409 upload_in_flight_desk`. |
| `/rosters/shared/preview` | `POST` | shared roster service | Settings Import Duty preview | Read-only comparison of Flight desk publication versus saved days. Works before switching sources. |
| `/rosters/shared/refresh` | `POST` | shared roster service | App launch and foreground, Settings Import Duty confirmation | Applies the latest shared publication in one transaction. Preview mode returns `409 shared_roster_preview_only`. Concurrent refreshes share one result. |
| `/rosters/imports?limit=10` | `GET` | import history service | Direct API | Successful local imports only. Omits local filesystem paths. `current_import` is the latest successful local PDF import. |
| `/rosters/imports/{import_id}/source-pdf` | `DELETE` | import history service | Direct API | Deletes retained PDF only, clears stored path, records deletion timestamp, preserves parsed data and metadata. |
| `/system/readiness` | `GET` | readiness service | Settings operational readiness | Configuration-only checks, including Flight desk when hosted. Synthetic mode reports providers disabled. Missing input names only; no secrets, coordinates, or outbound requests. |
| `/schedule/next-7-days` | `GET` | schedule service | Home, Calendar seed request, Decisions | Returns exactly 7 calendar days from `start_date` or today in Europe/Amsterdam. Missing dates are explicit. |
| `/schedule` | `GET` | schedule service | Calendar agenda, Decisions roster horizon | Requires `start_date` and `end_date`. Returns every requested date in order for the selected range. |
| `/preferences` | `GET` | preferences service | Settings preferences | Backend-side preference source. Frontend may cache only for display. |
| `/preferences` | `PUT` | preferences service | Settings preferences | Validates editable local preferences. |
| `/decisions/stay-vs-home/{decision_date}` | `GET` | decision and traffic services | Decisions, Home markers, Calendar markers | Deterministic backend recommendation. Add `include_traffic=true` to include TomTom route-specific commute reasoning when configured, with AMS-to-home requested for duty-end departure time and home-to-AMS requested for next-duty arrival deadline. Falls back to preferences when needed. Only AMS-ending flight days should surface decision prompts in the frontend. |
| `/decisions/stay-vs-home/{decision_date}/override` | `PUT` | decision service | Decisions, decision panes | Saves manual choice for the current decision. Roster material changes can mark it needs review. |
| `/decisions/stay-vs-home/{decision_date}/advisor` | `POST` | AI advisor/context services | AI advisor panel inside decision panes | On demand only. GPT interprets compact backend-owned facts and cannot override the deterministic result. |
| `/operations/flights/{flight_leg_id}` | `GET` | operations service | Home operations chips, flight detail panel | Uses schedule `flight_leg_id`. Returns scheduled baseline plus live annotations inside the 90-minute window. |
| `/flights/{flight_leg_id}/briefed-crew` | `GET` | Flight Desk day comparison | Home and Calendar flight popup | On-demand briefed assignment, independent of live ops. Hosted owner session required; no-store. |

Briefed crew returns `status` (available, not_found, unclear, unavailable), nullable `issued_at_utc`, and ordered `crew` entries with only `role` and `name`. Unavailable is distinct from a successful lookup without a briefing. Unknown/inactive leg IDs return 404. UTC operating date, normalized number, route and movement must agree. Repeated matches require UTC departure time; conflicting latest assignments are withheld. Crew are never included in the schedule, advisor, operations snapshots or offline cache.

## Shared roster

- The Flight Life backend calls the authenticated KLMDocumentParser `GET /v1/roster`. The requested interval starts on Monday in Europe/Amsterdam and covers eight weeks. The mobile app uses only the Flight Life API.
- Both schedule endpoints include `roster_source` with the active mode, preview availability, Flight desk URL, covered period, last successful refresh, gaps, conflict dates, and stale dates. Calendar uses the shared covered period. Decisions starts at the current Amsterdam date or the start of that period, whichever is later.
- Shared days carry `publication` document and parse IDs and issue time, coverage, ordered duty blocks, activities, pickups, and hotel references. The date comes from the source calendar. Flights keep absolute UTC departure and arrival timestamps, movement kind, and complete source order. The existing display clock fields remain available.
- Preview returns the requested period and date-level added, changed, unchanged, and missing results. Conflicts are marked separately. Changed fields include saved and published values where they can be compared.
- Refresh returns `status`, `changed_dates`, and `last_successful_refresh`. Older publications and unresolved conflicts preserve the saved baseline. Gaps never imply an off day or cancellation. A complete newer day may remove legs. A failed fetch leaves the snapshot intact. An empty feed returns `coverage_unavailable` and keeps the last successful refresh timestamp.
- A shared duty window crossing a gap, stale date, or conflict needs decision review. Existing confirmed manual choices remain visible. Providers use full UTC schedule times, and the AI advisor is unavailable until roster coverage supports the decision.

## AMS Departure And Turnaround

- A schedule flight may carry a planned `turnaround` for the immediately preceding operating leg arriving at AMS in the same duty. Aircraft registration is not an eligibility condition. Schedule requests never fetch live data.
- The outbound operations response can refine that brief inside the 90-minute window. When needed, the backend looks up the **crew's inbound leg** by flight, route and scheduled arrival window, not the outbound aircraft's previous arrival. An already eligible inbound can also supply a provisional `following_turnaround`.
- `on_blocks_source` is actual, estimated, or scheduled (not touchdown). `departure_source` is TOBT or scheduled (not TSAT). The backend adds 20 minutes to on-blocks, subtracts the AMS leave buffer (default 50 minutes) from the outbound target, and returns both instants, usable minutes and an inclusive 30-minute threshold. Negative visit durations display as zero. Estimates, stale coverage and cached observations are marked provisional.
- Shared publications provide UTC instants. For legacy PDFs with undated clocks, set `FLIGHT_LIFE_ROSTER_CLOCK_ZONE` **only to the known roster time zone** (e.g. `UTC` for UTC rosters). Without a known zone, wall-clock times remain labeled as roster time; the UI does not invent an absolute countdown or subtract incomparable clocks.
- Live `tobt` and `crew_transport` are optional. Transport uses the **departure parking position**, never a passenger gate: A/Y, B91-B95 and D88-D95 use the bus from C02; other numbered B/C/D positions use walk. Unknown positions do not imply walk. On Home the chip is `Bus B93` or `Walk B24`; the popup carries the pickup detail. Roster facts remain unchanged.
- Home opens the outbound flight sheet from the between-legs reference. The countdown runs locally only in the sheet. No background polling, notifications or native Live Activity is required.

## Frontend Contract Boundary

The TypeScript API boundary lives in `flight-life-app/services/backendApi.ts`. When a backend DTO changes, update:

1. backend service tests;
2. `services/backendApi.ts` types;
3. frontend presenter/render-model tests;
4. relevant UI screens.

## Privacy Notes

- Do not add raw provider payloads to frontend state or committed fixtures.
- Do not store live operations responses long-term on the backend. Frontend may keep short-lived/read-only display caches where explicitly designed.
- Test fixtures must use synthetic data only.
