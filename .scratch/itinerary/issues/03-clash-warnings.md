# 03: Clash warnings

**What to build:** When an admin saves an itinerary, they see a warning, and can still save, if:
- an employee on it is on another itinerary that day
- its vehicle is on another itinerary that day
- its vehicle is Out of service

Each warning names the other itinerary. Archived itineraries are ignored. Spec: `../spec.md` › Warnings.

**Blocked by:** 01

**Status:** done

**Model:** Sonnet, high effort

**Docs to update:** `requirements/itinerary.md`

- [x] The pure itinerary module returns the warnings, given this itinerary, the other itineraries on its date, and the vehicle's Out of service state.
- [x] Vitest: same employee, same vehicle, Out of service, archived ignored, and the itinerary itself not counted against itself on edit.
- [x] The new page shows the warnings and still lets the admin save. The form takes an optional `selfId`; the edit page (ticket 02) passes it and `loadBusy()` to reuse them.
- [x] typecheck, lint, `npm test`, `npx next build` pass.
