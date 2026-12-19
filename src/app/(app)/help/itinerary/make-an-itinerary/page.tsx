import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers ITIN-2 (making an itinerary), ITIN-3 (stops), ITIN-4 (contact numbers), ITIN-5 (the list),
// ITIN-6 (editing and keeping) and ITIN-7 (warnings).

export const metadata: Metadata = {
  title: "Make an itinerary · Example ERP",
};

const h = headings("itinerary", "make-an-itinerary");

export default function MakeAnItineraryHelpPage() {
  return (
    <HelpArticle
      chapter="itinerary"
      page="make-an-itinerary"
      nextSteps={[
        { href: "/help/itinerary/put-stops-in-order", label: "Put the stops in order" },
        { href: "/help/itinerary/print-it#download", label: "Download the PDF" },
      ]}
    >
      <Section id="make" title={h("make")}>
        <Where>Itinerary › New itinerary</Where>
        <Needs>Itinerary Create</Needs>
        <p>An <b>Itinerary</b> is one day&apos;s plan of errands for one or more employees. It replaces the paper itinerary sheet.</p>
        <Steps>
          <li>Pick the <b>Date</b>. It starts on today. Days before today can&apos;t be picked.</li>
          <li>Pick the <b>People</b>. Any employee who hasn&apos;t separated can go, not only Field staff. Pick at least one.</li>
          <li>Pick the <b>Vehicle</b>. The list holds active passenger cars, motorcycles and utility vehicles.</li>
          <li>Set the <b>Departure time</b>, when they leave.</li>
          <li>Add the stops (next section), then choose <b>Save itinerary</b>.</li>
        </Steps>
        <p>The itinerary, its people and its stops save together, or not at all. The itinerary keeps your name as the person who prepared it.</p>
      </Section>

      <Section id="stops" title={h("stops")}>
        <Needs>Itinerary Create</Needs>
        <p>A <b>Stop</b> is one errand. An itinerary holds 1 to 10 stops. The form starts with one; choose <b>Add stop</b> for the next. The Stops list shows Start, every stop and End; choose one to edit it, or use <b>Previous stop</b> and <b>Next stop</b>. A stop with a mistake says &ldquo;Needs input&rdquo; in the list.</p>
        <Steps>
          <li>Pick the <b>Place</b> from Google Maps. The stop takes its name in the Stops list.</li>
          <li>Type the <b>Address</b> so the driver knows where to go. It is optional, and it is what prints on the sheet: the Google place doesn&apos;t print.</li>
          <li>Type the <b>Purpose</b>, what they do at the stop. It can run to several lines.</li>
          <li>Type the <b>Contact person</b> and the <b>Contact number</b> if the stop has them. They are optional.</li>
          <li>Add a <b>Time</b> if the stop has one. It is optional.</li>
          <li>Add <b>Instructions</b> if the driver needs them, such as what to bring. They print under the purpose and the address as &ldquo;Note: …&rdquo;.</li>
        </Steps>
        <p>A contact number is an 11-digit mobile number starting with 09. Type it with or without spaces or dashes. It is shown and printed as &ldquo;0917 123 4567&rdquo;. A wrong number says &ldquo;Enter a mobile number like 0917 123 4567.&rdquo;</p>
        <p>Choose <b>Remove stop</b> to drop a stop before you save. It shows once there is more than one stop.</p>
      </Section>

      <Section id="warnings" title={h("warnings")}>
        <p>A warning appears on the form when an employee or the vehicle is already on another itinerary that day. It names that itinerary by its Departure time, when it has one, and its people. A vehicle that is <b>Out of service</b> also warns.</p>
        <p>Warnings change as you change the date, the people or the vehicle. They never stop you from saving, so the decision is yours.</p>
        <Note>Archived itineraries don&apos;t count toward a warning, and an itinerary never warns against itself.</Note>
      </Section>

      <Section id="change" title={h("change")}>
        <Where>Itinerary</Where>
        <p>The Itinerary list shows the itineraries that aren&apos;t archived, grouped by day. <b>Upcoming</b> shows today on, the nearest day first; <b>Past</b> shows earlier days, the latest first. Each itinerary shows its Departure time, the people, the vehicle and the number of stops. Choose one to open it.</p>
        <p>Filter the list by a range of dates or by employee, or search people and vehicles. A date range replaces Upcoming and Past. The filters stay in the address, so a reload or a shared link shows the same itineraries.</p>
        <Needs>Itinerary Edit to change, Itinerary Archive to archive</Needs>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>You can change an itinerary until the end of its date, Manila time: the people, the vehicle, the Departure time and the stops.</li>
          <li>From the next day it is read-only, for everyone. It can still be downloaded, archived and restored.</li>
          <li><b>Archive</b> takes an itinerary off the list, and <b>Restore</b> brings it back. Choose <b>Archived</b>, beside New itinerary, to find an archived one. An archived itinerary can&apos;t be changed until it is restored.</li>
          <li>Without Itinerary Edit you can read an itinerary but not change it.</li>
        </ul>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>A date before today says &ldquo;Pick today or a later date.&rdquo;</li>
          <li>An 11th stop is refused with &ldquo;An itinerary holds at most 10 stops. Make a second itinerary.&rdquo;</li>
          <li>An employee who has separated can&apos;t be picked. If someone on a saved itinerary separates later, they stay on it so it shows what was saved.</li>
          <li>Landline numbers aren&apos;t accepted. Use a mobile number.</li>
          <li>You can&apos;t delete an itinerary. Archive one that was made by mistake.</li>
          <li>An itinerary more than 7 days past is archived on its own overnight. One archived for more than 30 days is deleted and can&apos;t be recovered, so download its PDF first if you need it.</li>
          <li>Removing a stop from a saved itinerary renumbers the rest.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
