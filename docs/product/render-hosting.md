# Hosted Flight Life

The iPhone Home Screen URL is https://flight-life-app.onrender.com. This deployment needs neither a Pi nor a VPN. The Expo frontend is a Render Static Site. Its Blueprint rewrites only `/api/*` to the free Docker web service. Credentials, PostgreSQL and provider calls are backend-only; the free web service has no attached disk. Expect a cold start after inactivity. Do not configure keep-alive polling.

## Synthetic release gate

1. In Safari on the iPhone, open the site with Tailscale off. Use Share > Add to Home Screen; open the installed icon (Safari and the installed app can have separate sessions).
2. Enter the provisioned owner email and choose **Set or reset password**. Follow the private email link, set the password, then sign in inside the installed app. There is no public registration. Never share the password, link, session cookie or screenshots of a real roster.
3. Expect the **Test roster** banner and no imported days on first launch. In Settings open **Import Duty**. Preview must not write; tap **Import schedule** to apply. Home should show seven dates, Calendar the published range, and Decisions the eligible AMS-ending days. Import again; expect no changes.
4. Change a preference or confirm a test decision; reopen and check persistence. After opening Home online, switch to airplane mode and reopen. Only the dated, read-only planned schedule should be available. Sign out while offline: no roster should be visible after relaunch or reconnect.
5. Sign back in online, sign out, then open a Calendar or Settings deep link. It must show sign-in, not private content. A rejected or expired session must not unlock an offline roster. Check that the account recovery email actually arrives and works. Do not enable real imports until these checks pass.

## Configuration and cutover

- Frontend: `npm ci && npm run build:render`, publish `dist`, `EXPO_PUBLIC_FLIGHT_LIFE_CLOUD=true`. No keys or configurable remote destination. The frontend repository's `render.yaml` describes the existing site; adopt it, do not create a duplicate. Configuration changes require reviewing and syncing its Blueprint.
- Backend: a single Free Docker web service in Frankfurt from the backend repository. Startup runs Alembic then binds Render's `PORT`. Set `FLIGHT_LIFE_HOSTED=true`, `FLIGHT_LIFE_PUBLIC_ORIGIN` to the exact HTTPS site origin, `NEON_AUTH_URL` to the dedicated Auth base and `FLIGHT_LIFE_OWNER_ID` to the immutable provider user ID. Leave public email sign-up disabled at Neon. Add only the intended site origin to trusted domains. Do not copy Pi environment files.
- Set backend-only `FLIGHT_LIFE_DATABASE_URL` to a pooled Neon PostgreSQL URL and `FLIGHT_LIFE_MIGRATION_DATABASE_URL` to its direct equivalent, both with TLS and pointing to the **same database**. The initial QA target is `flight_life_qa`; it generates fictional publications, never contacts Flight desk and never enables AF/KLM. Hosted mode never falls back to SQLite.
- After iPhone acceptance, sign out, select the fresh application database (`neondb`) for **both** URLs and set a dedicated Flight desk `KLM_API_TOKEN` server-side. Optionally add `AFKLM_API_KEY` for the real 90-minute window. Redeploy, check health and signed-out denial again, sign back in and confirm no synthetic banner or previously imported days. Preview and manually import a fresh publication. Do not migrate old Pi data or upload a PDF to Render.
- Keep TomTom, weather, home coordinates and OpenAI off for this deployment. Deterministic recommendations still use stored preferences. Operational data does not alter roster facts.
- Roll back before importing by restoring the QA connection pair and removing real provider keys. After a real import, preserve a private database backup before changing targets. Never use an old unauthenticated backend build on a public URL.

## Restore and return to the Pi

Run `bash scripts/rehearse-postgres.sh` from the backend with Docker and the Python requirements installed. It migrates disposable Postgres 17, runs shared-roster behavior tests, dumps only the application schema, restores to a second database, and checks schedule, preference and override via the API. It does not touch Neon, local SQLite or existing Docker volumes.

For a future Pi migration, stop hosted writes, use the direct TLS connection to make an encrypted-at-rest private `pg_dump -Fc -n public --no-owner --no-acl` outside git, then restore into a fresh application Postgres database with no existing application tables/schema. Do not copy the provider's auth schema or credentials. Point the private backend at that database, migrate, verify roster counts, overrides and dates over Tailscale and only then switch the iPhone URL. Retain the hosted database as rollback until verified. A PostgreSQL dump is not a SQLite import.
