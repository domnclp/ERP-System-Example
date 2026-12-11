# 04: Itinerary PDF

**What to build:** An admin with Itinerary Export downloads an itinerary as a PDF in A4 (default) or A6, at any time, including after its date. The PDF has the paper sheet's layout:
- "ITINERARY", the date, the TIN, the names, the vehicle, the start and end, and the Departure time
- a table of Time, Purpose (Instructions under it as "Note: …"), Contact (person and number) and a blank Status column
- "Prepared by" with the preparer's name, and a blank "Received by" line

It runs to a second page when needed. Spec: `../spec.md` › PDF.

**Blocked by:** 01

**Status:** done

**Model:** Sonnet, high effort

**Docs to update:** `requirements/itinerary.md`, `DESIGN.md` PDFs topic

- [x] A new document in the PDF documents module, with A4 and A6 sizes.
- [x] The business name and TIN come from Employer settings. Prepared by uses the existing admin name lookup, which gives the account name for the Proprietress.
- [x] Numbers print as "0917 123 4567".
- [x] Download A4 and Download A6 buttons in the itinerary page's header, shown with Itinerary Export.
- [x] `documents.test.ts`: A4 and A6 render the names, vehicle, stops, "Note:", blank Status, Prepared by and Received by; 10 stops on A6 run to a second page.
- [x] typecheck, lint, `npm test`, `npx next build` pass.
