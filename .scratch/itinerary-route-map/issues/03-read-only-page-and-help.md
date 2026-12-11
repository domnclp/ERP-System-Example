# 03: Route map on the read-only itinerary page, and Help

**What to build:** An admin opening an itinerary they can't edit (the date has passed, it's archived, or they lack Itinerary Edit) sees the same route map beside the stops, with pins, line and drive time. The Help page explains the map. Spec: `.scratch/itinerary-route-map/spec.md`.

**Blocked by:** 02 (Driving line and drive time).

**Status:** ready-for-agent

- [ ] From `lg`, the read-only page has the same 24rem right column with the map, sticky, and the stop cards on the left. Below `lg`, the map sits between "The day" and the stops.
- [ ] It shows the saved Start, End, "Finish at the last stop" and stop places, with the same pins and the "has no place" line as the form.
- [ ] Pins don't respond to clicks, and no pin is highlighted.
- [ ] The line and drive time are asked for once when the page loads. The no-key and failure cases match the form.
- [ ] Past and archived itineraries show their map.
- [ ] The Help page "Put the stops in order" explains the route map:
  - the pins and their numbers
  - the line and the drive time
  - stops without a place
  - clicking a pin
  - what happens without Google
- [ ] Docs:
  - ITIN-1's Help line lists ITIN-13
  - ITIN-13 is marked Built with the date
  - the design doc's itinerary page section gains the map
- [ ] Browser check at 1440×900:
  - a past itinerary
  - an archived itinerary
  - an itinerary opened without Itinerary Edit
  - below `lg`
- [ ] Typecheck, lint, `npm test` and `npx next build` pass.
