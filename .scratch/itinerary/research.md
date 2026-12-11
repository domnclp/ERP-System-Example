# Itinerary research: picking places, best stop order, cost and terms

Researched on 2026-12-07 for a planned Itinerary module: a staff member plans a day for a driver or liaison, with a vehicle, a date and a list of stops. Each stop has a time, purpose, contact person, contact number and instructions. A stop can have a place picked from Google Maps, and the system suggests the best visiting order. Volume is tiny: a few itineraries a day, under 15 stops each.

**This is research, not a decision.** The open questions in section 10 go to the owner before a spec.

How sources are marked:

- **Read**: the primary source was opened and read on 2026-12-07.
- **Unverified**: the primary source couldn't be opened. developers.google.com, developers.google.cn, docs.cloud.google.com, operations.osmfoundation.org and github.com pages returned 403 from this session's network proxy. For these, the claim comes from search-engine snippets of the Google page named next to it. Check each one on the page before the spec relies on it. Pricing is all in this group.

**Recheck on 2026-12-08 (ticket 05):** developers.google.com was still blocked from the build session (the proxy refused the connection, and a page fetch couldn't resolve the host), so every item marked Unverified below stays unverified: the free monthly limits and prices (§3), the waypoint limit and SKU with `optimizeWaypointOrder` (§2), that a billing account is required (§3), the Maps URLs details (§6) and the place ID refresh advice (§1). Context7 was blocked too; the Place Autocomplete code was written from `@vis.gl/react-google-maps` 1.10.2's README and `@types/google.maps` 3.67.1 in `node_modules`. The developer checks these pages and the picker with their own key.

Primary sources that could be read:

| Source | What it is | Version |
|---|---|---|
| [Maps Platform Terms of Service](https://cloud.google.com/maps-platform/terms) | The main terms | Last modified 2026-08-26 |
| [Maps Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) | Per-API rules: caching, maps | Last modified 2026-11-24 |
| [googleapis protos for Routes](https://github.com/googleapis/googleapis/tree/master/google/maps/routing/v2) and [Places](https://github.com/googleapis/googleapis/tree/master/google/maps/places/v1) | Google's own API definitions, with field docs | master on 2026-12-07 |
| [@types/google.maps](https://www.npmjs.com/package/@types/google.maps) | Google's Maps JavaScript API types, with deprecation notes | 3.67.1 |
| [@vis.gl/react-google-maps](https://github.com/visgl/react-google-maps) | React library for the Maps JavaScript API | 1.10.2, 2026-10-30 |
| [OSRM HTTP docs](https://github.com/Project-OSRM/osrm-backend/blob/master/docs/http.md) | OSRM trip service | master |

## 1. Picking a place

| Option | Status | Source |
|---|---|---|
| `PlaceAutocompleteElement` (`<gmp-place-autocomplete>`), Maps JavaScript API | Current. The recommended replacement for the legacy widget. Fires `gmp-select` with a `placePrediction`. Has `includedRegionCodes` (up to 15) and `locationRestriction`. | Read: [@types/google.maps](https://www.npmjs.com/package/@types/google.maps) `index.d.ts` (class `PlaceAutocompleteElement`, event `gmp-select`) |
| `AutocompleteSuggestion` data API (build your own list) | Current. The replacement for `AutocompleteService`. More code; only worth it for a custom look. | Read: same file, deprecation note on `AutocompleteService` |
| Places API (New) `places:autocomplete` REST | Current. Takes a `session_token`. | Read: [places_service.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/places/v1/places_service.proto) |
| `google.maps.places.Autocomplete`, `AutocompleteService`, `PlacesService`, `SearchBox` | Legacy. "As of March 1st, 2025 ... not available to new customers." Not scheduled to be switched off; at least 12 months' notice before that. | Read: [@types/google.maps](https://www.npmjs.com/package/@types/google.maps) `index.d.ts` deprecation notes |
| Map click to pick a point | Needs a full map on screen (Dynamic Maps billing) and gives a coordinate, not a place. More work for no gain at this volume. | Reasoning |

This is a new Google Cloud project, so the legacy widgets are out.

**Sessions.** One typing session plus one Place Details call is billed as a session. Without a session token, or with a reused one, each request is billed on its own. Use a fresh token per session (UUID v4). The token, the autocomplete calls and the Place Details call must all use the same Cloud project. Read: [places_service.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/places/v1/places_service.proto) (`session_token`). The element handles tokens itself. Unverified: [JS session pricing](https://developers.google.com/maps/documentation/javascript/session-pricing).

**What to store per stop.** The terms decide this (section 4):

| Field | Store? | Why |
|---|---|---|
| Place ID | Yes, permanently | Google IDs may be cached; place IDs from Places and Routes are named. Read: [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) A.3 |
| Location text the staff member types or edits | Yes | It is the company's own data, so an itinerary still reads well with no Google call |
| Google's name and formatted address | Not permanently | "Customer will not ... copy and save business names, addresses". Read: [Terms](https://cloud.google.com/maps-platform/terms) 3.2.3(a)(iii) |
| Latitude and longitude | No, or at most 30 days | Places lat/lng may be cached for 30 consecutive days, then deleted. Read: [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) 15.3 |

Lat/lng isn't needed anyway: a Routes waypoint takes a place ID. Read: [waypoint.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/waypoint.proto) (`place_id`).

Unverified: Google's place ID page says to refresh place IDs older than 12 months, because they can change ([place ID docs](https://developers.google.com/maps/documentation/places/web-service/place-id)). An old place ID that fails should fall back to the typed location text.

## 2. Best order

| Option | What it does | Fit |
|---|---|---|
| **Routes API `computeRoutes` with `optimizeWaypointOrder: true`** | Reorders the intermediate waypoints to lower the route's total cost. Origin and destination are required and stay fixed, so the office can be both. Up to 25 intermediate waypoints. Fails if any waypoint is a `via` waypoint. The response field `optimizedIntermediateWaypointIndex` gives the new order and must be in the field mask, or the request fails. | **Best fit.** Read: [routes_service.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/routes_service.proto), [route.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/route.proto), [waypoint.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/waypoint.proto) |
| Directions API (Legacy) `optimize:true` | Legacy since 2025-03-01. Snippet says it can't be enabled for new Cloud projects as of October 2026. JS `DirectionsService` deprecated 2026-02-25. | Out. Unverified: [legacy list](https://developers.google.com/maps/legacy), [Directions quick reference](https://developers.google.com/maps/documentation/directions/quick-reference). Read: [@types/google.maps](https://www.npmjs.com/package/@types/google.maps) (`DirectionsService` note) |
| Route Optimization API | Fleet planning: many vehicles, time windows, capacities. Not covered by the Maps SLA. | Overkill for one vehicle and under 15 stops. Read: [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) 19.4 |

Traffic. The default routing preference is `TRAFFIC_UNAWARE`: road network and average traffic, not live conditions. Read: [routing_preference.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/routing_preference.proto). The order is planned ahead of the day, so live traffic adds nothing. Unverified: Google's [optimize stops page](https://developers.google.com/maps/documentation/routes/opt-way) says not to use `TRAFFIC_AWARE_OPTIMAL` with optimization, and that optimized requests bill at the Compute Routes Pro SKU.

Stop times. `optimizeWaypointOrder` minimises travel only. It ignores each stop's time. The suggestion must stay a suggestion: the staff member sees the proposed order, accepts it or not, then sets the times. Stops with a fixed appointment can be left out of the reorder or placed by hand. Reasoning.

How to call it. REST `POST https://routes.googleapis.com/directions/v2:computeRoutes`, with the field mask in the `X-Goog-FieldMask` header. Read: [routes_service.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/routes_service.proto). The JS library also has `optimizeWaypointOrder` in `google.maps.routes`. Read: [@types/google.maps](https://www.npmjs.com/package/@types/google.maps).

**Recommendation:** Routes API `computeRoutes`, office as origin and destination, the stops' place IDs as intermediates, `optimizeWaypointOrder: true`, field mask `routes.optimizedIntermediateWaypointIndex,routes.duration,routes.distanceMeters`.

## 3. Pricing

All rows Unverified: from search snippets of [the pricing list](https://developers.google.com/maps/billing-and-pricing/pricing), [Places usage and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing) and [pricing categories](https://developers.google.com/maps/billing-and-pricing/pricing-categories).

Since March 2025 each SKU has its own free monthly usage cap, which replaced the old $200 monthly credit. Caps by category: Essentials 10,000, Pro 5,000, Enterprise 1,000 billable events a month. They reset on the first of each month, Pacific time. Unverified: [March 2025 changes](https://developers.google.com/maps/billing-and-pricing/march-2025), [pricing categories](https://developers.google.com/maps/billing-and-pricing/pricing-categories).

| SKU this feature hits | Category | Free a month | Price per 1,000 after the cap (first tier) |
|---|---|---|---|
| Autocomplete Requests (first 12 requests of a session) | Essentials | 10,000 | $2.83 |
| Autocomplete Session Usage (requests past 12 in a session) | Essentials | 10,000 | No charge |
| Place Details Essentials (ends the session; needs the place's location or ID) | Essentials | 10,000 | $5.00 |
| Compute Routes Pro (any request with `optimizeWaypointOrder`) | Pro | 5,000 | $10.00 |
| Dynamic Maps (only if a map is shown) | Essentials | 10,000 | Not checked; not needed |

Estimate. 5 itineraries a day × 30 days × 8 stops = 1,200 place picks a month.

| SKU | Monthly use | Cost |
|---|---|---|
| Autocomplete Requests, at about 6 calls per pick | about 7,200 | $0, under 10,000 |
| Place Details Essentials, 1 per pick | 1,200 | $0 |
| Compute Routes Pro, 150 itineraries × 3 tries | 450 | $0 |

Expected cost: **$0 a month**, with room for about 8 times the volume before the autocomplete cap is reached. Set a budget alert and per-API daily quotas in the Cloud console so a leaked key or a bug can't run up a bill. Reasoning.

A billing account must be linked to the project even when use stays under the free caps. Unverified: [Get started](https://developers.google.com/maps/get-started).

## 4. Terms that affect saved itineraries

| Rule | Source |
|---|---|
| No caching of Google Maps content except as the Service Specific Terms allow | Read: [Terms](https://cloud.google.com/maps-platform/terms) 3.2.3(b) |
| Place IDs (from Places, Directions, Geolocation and Routes) may be cached | Read: [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) A.3 |
| Places lat/lng: up to 30 consecutive days, then delete | Read: same, 15.3 |
| Routes lat/lng: up to 30 consecutive days, then delete | Read: same, 20.3 |
| No copying and saving business names, addresses or reviews | Read: [Terms](https://cloud.google.com/maps-platform/terms) 3.2.3(a)(iii) |
| Places and Routes content may be used without any map | Read: [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) 15.1, 20.1 |
| Places and Routes content must not be used on or near a non-Google map (for example OpenStreetMap) | Read: same, 15.2, 20.2; [Terms](https://cloud.google.com/maps-platform/terms) 3.2.3(e) |
| Places UI Kit may be used with any map, or none | Read: [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) 16.1 |
| Show all attribution Google provides (logos, notices); never hide or change it | Read: [Terms](https://cloud.google.com/maps-platform/terms) 3.2.3 Attribution; Service Specific Terms A.2 |

What this means for the module:

- Save the place ID and the staff member's own location text. Don't save Google's address or coordinates on the itinerary.
- The suggested order is a list of numbers (the new stop order). It is the company's own decision once saved. Don't save Google's durations or distances past 30 days. Reasoning.
- Mixing Google results with an OpenStreetMap map breaks 3.2.3(e). Pick one provider.
- The autocomplete element shows Google's attribution itself. A custom list needs the Google Maps logo. Unverified: [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies).

## 5. Keys and security

| Key | Used for | Restrictions |
|---|---|---|
| Browser key, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Maps JavaScript API with the Places library (autocomplete element, Place Details) | Website restriction (HTTP referrers): the Vercel domain and `localhost:3000`. API restriction: Maps JavaScript API and Places API (New) only. |
| Server key, `GOOGLE_MAPS_SERVER_KEY` | Routes API from a Server Action | API restriction: Routes API only. Never `NEXT_PUBLIC_`. |

Google advises one application restriction and one or more API restrictions per key, and a separate key per app. Server keys use IP address restrictions. Unverified: [security guidance](https://developers.google.com/maps/api-key-best-practices).

Vercel functions have no fixed outbound IP on standard plans, so the server key can't be IP-restricted. It relies on the API restriction and on staying secret, with the quota caps from section 3. Unverified: Vercel docs were not checked.

The optimize call can run in a Server Action. It is a plain HTTPS POST with the key in a header. Read: [routes_service.proto](https://github.com/googleapis/googleapis/blob/master/google/maps/routing/v2/routes_service.proto). Running it on the server keeps the key private and lets RLS check the user first.

Philippines. No Philippines-specific note was found in the read sources. Routes coverage per country is on Google's [coverage page](https://developers.google.com/maps/coverage). Unverified. Metro Manila driving routes are long-standing in Google Maps; still, test one real itinerary before relying on it. Use `regionCode: "PH"` and `includedRegionCodes: ["ph"]` on autocomplete. Read: [@types/google.maps](https://www.npmjs.com/package/@types/google.maps) (`includedRegionCodes`).

## 6. React integration

[`@vis.gl/react-google-maps`](https://github.com/visgl/react-google-maps) 1.10.2 (published 2026-10-30) supports React 19 (`peerDependencies` include `^19.0`). It "was first provisioned by the Google Maps Platform team". Read: [npm registry](https://registry.npmjs.org/@vis.gl/react-google-maps), [docs intro](https://github.com/visgl/react-google-maps/blob/main/docs/README.md).

- `<APIProvider>` loads the Maps JavaScript API. `useMapsLibrary('places')` loads Places without a map. Read: [README](https://github.com/visgl/react-google-maps/blob/main/README.md).
- There's no ready-made autocomplete component. The repo's [autocomplete example](https://github.com/visgl/react-google-maps/tree/main/examples/autocomplete) shows three ways; the simplest wraps `<gmp-place-autocomplete>`. That README still calls the element preview, which the `@types/google.maps` notes contradict. Read both; trust the types.

**No map at all** is enough for this feature: autocomplete on each stop, a reorder button, and "Open in Google Maps" links.

Maps URLs (Unverified: [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)):

- No API key is needed, and Maps URLs aren't billed.
- Every URL needs `api=1`. Directions: `https://www.google.com/maps/dir/?api=1&origin=...&destination=...&waypoints=a|b|c&travelmode=driving`.
- Waypoints: up to 3 on mobile browsers, up to 9 elsewhere. Some Google Maps apps ignore them.
- So a 15-stop day can't be one link. Give one link per stop (search by place ID), or a link per leg. The driver opens it on their phone.

## 7. Free alternative

- [OSRM `/trip`](https://github.com/Project-OSRM/osrm-backend/blob/master/docs/http.md) solves the visiting order: brute force under 10 points, a heuristic from 10 up. `source=first` and `destination=last` fix the office as start and end; not every combination with `roundtrip` works. Read.
- The public demo server has a usage policy on the OSRM wiki. Unverified: [Demo server](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server). Running our own OSRM means hosting Philippine OpenStreetMap data, which is not simple.
- [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) search has a strict usage policy and isn't built for autocomplete. Unverified.
- OSRM needs coordinates, and Google coordinates can't be used with it (section 4). It only works with OpenStreetMap search as well.

Not a realistic fallback while Google is free at this volume.

## 8. Simplest viable setup

1. One Google Cloud project with a billing account, a budget alert and per-API daily quotas.
2. Enable: **Maps JavaScript API**, **Places API (New)**, **Routes API**. Nothing else.
3. Two keys as in section 5.
4. Stop form: `<gmp-place-autocomplete>` through `@vis.gl/react-google-maps` (`APIProvider` and `useMapsLibrary('places')`), limited to the Philippines. On select, keep the place ID and fill the location text, which the staff member can edit.
5. "Suggest order" button: a Server Action posts the office and the stops' place IDs to `computeRoutes` with `optimizeWaypointOrder: true`. It shows the new order and the total drive time. The staff member accepts or keeps their order, then sets times.
6. Save: stop order, location text, place ID. No coordinates and no Google address.
7. Each stop gets an "Open in Google Maps" link. No map on screen.
8. Stops without a place ID (typed text only) are left out of the reorder and keep their place in the list.

Later, only if asked: a map with the route drawn (Dynamic Maps billing; Maps JavaScript API).

## 9. What the repo already has

- Vehicles: one equipment list in Maintenance, with categories Passenger car, Motorcycle and Utility vehicle under the Vehicles group (MAINT-13), fuel type and mileage (MAINT-14). `documentation/requirements/maintenance.md`; table `maintenance_equipment` with `equipment_category` in `supabase/migrations/20261114034905_maintenance.sql`.
- Drivers and liaisons: **Field staff** in `documentation/context/access.md`; a job designation flag, `job_designations.field_staff`, in `supabase/migrations/20261126021224_job_designation_field_staff.sql`.
- No Google Maps key, itinerary table or Maps code exists yet. The design system uses Iconoir icons; a map pin icon must come from Iconoir.

## 10. Open questions for the owner

1. Is a suggested order enough, with times set by hand afterwards? Recommended: yes. Time-window planning needs the Route Optimization API, which is overkill.
2. Does every itinerary start and end at the main office? Recommended: yes, as the default, with the start changeable.
3. Is a map on screen needed, or are "Open in Google Maps" links enough? Recommended: links only.
4. Is a Google Cloud billing account with a card acceptable, given expected cost is $0? It is required.
5. Who can create itineraries, and can a driver see their own? This sets the permission module and RLS.
