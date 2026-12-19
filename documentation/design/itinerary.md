# Design: Itinerary

Part of the [design system](../DESIGN.md).

## Itinerary list

- Filters are kept in the address with `history.replaceState`.
- With Itinerary Export, each card ends in a Download `rowIcon` (the A4 PDF, ITIN-10). It sits beside the card's link, never inside it.
- The empty state names what's empty ("Nothing planned from today on", "No itineraries on these dates") and says what to change.

## Itinerary form

- **Warnings** (ITIN-7) show in the amber notice as the date, people or vehicle change. They never block Save itinerary.
- Everything stays on the form, hidden when not shown, so it all saves.
- An itinerary holds at most 10 stops.
- Errors go under their own fields; focus moves to the first error. Nothing typed is lost on an error.
- **Address** (ITIN-3) sits under Place, with a slate line saying it is what prints on the sheet. It starts empty and is never filled from the Google place.
- **Suggest order** (ITIN-9) only reorders the form; Save itinerary saves it. Any change to the stops removes the suggestion.
- **Route map** (ITIN-13): the driving line is drawn in the theme's link colour. Under the map come the drive time (medium, ink), then "Google couldn't draw the route." and the no-place line in slate.
- Without the Google keys, the map and place fields don't render, and saving keeps the places already saved.

## Itinerary page

- Editable while the date isn't before today in Manila, it isn't archived and the admin has Itinerary Edit. Otherwise it's read-only, with a slate line saying why.
- Download A4 and A6 (ITIN-10) show on every date, archived too.
- Read-only, the **Route map** (ITIN-13) is the form's Route card, without clicks or a highlighted pin. From `lg` it sits in a sticky 24rem right column beside The day and the stop cards. Below `lg` it sits between The day and the stops. Without the browser key or the Map ID there is no right column.
