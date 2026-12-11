# 02: Edit, reorder and lock itineraries

**What to build:** An admin with Itinerary Edit opens an itinerary and changes it until the end of its date, Manila time. They can move stops up and down, add and remove stops, and change the people, vehicle and Departure time. From the next day it shows read-only. An admin with Itinerary Archive archives and restores itineraries. The list filters by date and employee and has a "Show archived" view. Spec: `../spec.md` › Editing and keeping, List.

**Blocked by:** 01

**Status:** done

**Model:** Sonnet, high effort (Opus if the trigger needs changing)

**Docs to update:** `requirements/itinerary.md`, the `DESIGN.md` itinerary topic

- [x] The itinerary page edits while the date isn't past, and is read-only after.
- [x] Move up and Move down on each stop. Removing a stop renumbers the rest. Saving keeps the new order.
- [x] Once the date has passed, the database refuses changes to the itinerary, its people and its stops, but archiving and restoring still work. The save function refuses too.
- [x] Archive and Restore set and clear `archived_at`. Archived itineraries leave the list and show under "Show archived".
- [x] The list filters by date and by employee, kept in the address with `history.replaceState`.
- [x] pgTAP: edit refused after the date, archive and restore allowed after it, the save function reorders and removes stops.
- [x] Vitest: the editable rule across Manila midnight.
- [x] typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass.
