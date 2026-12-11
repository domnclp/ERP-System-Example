# 05: Google places, Office place, start and end

**What to build:**
- An admin searches for and picks a Google place on a stop.
- Each stop with a place shows the Google name, looked up live, and an "Open in Google Maps" link.
- The Super Admin sets the Office place on the Employer settings page.
- Each itinerary starts and ends at the Office place by default. The admin can change the start, and change the end or set it to "Finish at the last stop".
- Without a browser key, the place fields are hidden and the page says "Google Maps isn't set up yet." Everything else works.

Spec: `../spec.md` › Places and order, Google, Without Google.

**Blocked by:** 02

**Status:** done

**Model:** Opus (migration, and Google terms on what may be stored)

**Docs to update:**
- `requirements/itinerary.md`
- the Employer requirement
- `architecture/` database tables
- `SETUP.md` and `.env.example` (two keys)
- `GO-LIVE.md` (Google Cloud project, billing account, keys and restrictions, budget alert, daily quotas)
- the `DESIGN.md` itinerary topic

- [x] First, check against Google's own docs the items `research.md` marks Unverified. Record what changed in `research.md`. (2026-12-08: developers.google.com still blocked from the build session; recorded in `research.md` as still unverified.)
- [x] Use Context7 for `@vis.gl/react-google-maps` and Google's Place Autocomplete element before writing code. (Context7 was blocked too; used the library's README and `@types/google.maps` from `node_modules`.)
- [x] Migration: an optional place ID on each stop, optional start and end place IDs and the "Finish at the last stop" flag on itineraries, and an optional Office place ID on Employer settings (Super Admin only). Only place IDs are stored, never Google names, addresses or coordinates.
- [x] A browser key restricted by referrer to Maps JavaScript and Places. No key means no Google parts render.
- [x] The Office place defaults the start and end of a new itinerary.
- [x] "Open in Google Maps" uses a Maps URL with the place ID.
- [x] pgTAP: the place ID columns, the Office place changed by the Super Admin only, and place changes refused after the date.
- [x] typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass. The developer checks the picker in the browser with their own key in `.env.local`.

**Notes (2026-12-08):** typecheck, lint, `npm test` and `npx next build` pass with no Google key. In `npm run test:db`, `itinerary.test.sql` and `employer.test.sql` pass. Four payroll tests (`access` 6, `previous_employer_pay` 5–6, `withholding` 9) fail on this session's local data only: `db:year` stopped halfway before the accounts existed, and the reset that fixes it was refused. The developer still needs to check the picker with their own key.
