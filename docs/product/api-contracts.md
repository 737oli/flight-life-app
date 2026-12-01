# API Contracts

## Purpose

This file is the shared index for backend endpoints consumed by the mobile app. It records ownership, frontend consumers, and source-of-truth constraints so future work does not infer contract behavior from UI code alone.

Base local backend URL:

```text
http://127.0.0.1:8010
```

The Compose PWA uses the same paths under the same-origin `/api` prefix. Nginx forwards requests to FastAPI and marks responses `Cache-Control: no-store`.

## Source-Of-Truth Rules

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
| `/rosters/import` | `POST` | `flight_life/api.py`, import/parser services | Settings in local PDF mode | Accepts one PDF in local PDF mode. Shared mode returns `409 upload_in_flight_desk`. |
| `/rosters/shared/preview` | `POST` | shared roster service | Settings roster comparison | Read-only comparison of Flight desk publication versus saved days. Works before switching sources. |
| `/rosters/shared/refresh` | `POST` | shared roster service | App launch and foreground, Settings | Applies the latest shared publication in one transaction. Preview mode returns `409 shared_roster_preview_only`. Concurrent refreshes share one result. |
| `/rosters/imports?limit=10` | `GET` | import history service | Settings current roster/import history | Successful imports only. Does not expose local filesystem paths. `current_import` is the latest successful local PDF import. Shared mode displays it as historical. |
| `/rosters/imports/{import_id}/source-pdf` | `DELETE` | import history service | Settings source-PDF cleanup | Deletes retained PDF only, clears stored path, records deletion timestamp, preserves parsed data and metadata. |
| `/system/readiness` | `GET` | readiness service | Settings operational readiness | Reports provider readiness and missing input names without secrets, coordinates, file paths, or raw provider payloads. |
| `/schedule/next-7-days` | `GET` | schedule service | Home, Calendar seed request, Decisions | Returns exactly 7 calendar days from `start_date` or today in Europe/Amsterdam. Missing dates are explicit. |
| `/schedule` | `GET` | schedule service | Calendar agenda, Decisions roster horizon | Requires `start_date` and `end_date`. Returns every requested date in order for the selected range. |
| `/preferences` | `GET` | preferences service | Settings preferences | Backend-side preference source. Frontend may cache only for display. |
| `/preferences` | `PUT` | preferences service | Settings preferences | Validates editable local preferences. |
| `/decisions/stay-vs-home/{decision_date}` | `GET` | decision and traffic services | Decisions, Home markers, Calendar markers | Deterministic backend recommendation. Add `include_traffic=true` to include TomTom route-specific commute reasoning when configured, with AMS-to-home requested for duty-end departure time and home-to-AMS requested for next-duty arrival deadline. Falls back to preferences when needed. Only AMS-ending flight days should surface decision prompts in the frontend. |
| `/decisions/stay-vs-home/{decision_date}/override` | `PUT` | decision service | Decisions, decision panes | Saves manual choice for the current decision. Roster material changes can mark it needs review. |
| `/decisions/stay-vs-home/{decision_date}/advisor` | `POST` | AI advisor/context services | AI advisor panel inside decision panes | On demand only. GPT interprets compact backend-owned facts and cannot override the deterministic result. |
| `/operations/flights/{flight_leg_id}` | `GET` | operations service | Home operations chips, flight detail panel | Uses schedule `flight_leg_id`. Returns scheduled baseline plus live annotations inside the 90-minute window. |

## Shared roster

- The Flight Life backend calls the authenticated KLMDocumentParser `GET /v1/roster`. The requested interval starts on Monday in Europe/Amsterdam and covers eight weeks. The mobile app uses only the Flight Life API.
- Both schedule endpoints include `roster_source` with the active mode, preview availability, Flight desk URL, covered period, last successful refresh, gaps, conflict dates, and stale dates. Calendar uses the shared covered period. Decisions starts at the current Amsterdam date or the start of that period, whichever is later.
- Shared days carry `publication` document and parse IDs and issue time, coverage, ordered duty blocks, activities, pickups, and hotel references. The date comes from the source calendar. Flights keep absolute UTC departure and arrival timestamps, movement kind, and complete source order. The existing display clock fields remain available.
- Preview returns the requested period and date-level added, changed, unchanged, and missing results. Conflicts are marked separately. Changed fields include saved and published values where they can be compared.
- Refresh returns `status`, `changed_dates`, and `last_successful_refresh`. Older publications and unresolved conflicts preserve the saved baseline. Gaps never imply an off day or cancellation. A complete newer day may remove legs. A failed fetch leaves the snapshot intact. An empty feed returns `coverage_unavailable` and keeps the last successful refresh timestamp.
- A shared duty window crossing a gap, stale date, or conflict needs decision review. Existing confirmed manual choices remain visible. Providers use full UTC schedule times, and the AI advisor is unavailable until roster coverage supports the decision.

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
