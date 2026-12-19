import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers ITIN-6 (Move up and Move down, and dragging), ITIN-8 (places and the Office place), ITIN-9 (Suggest order),
// ITIN-11 (without Google) and ITIN-13 (the route map).

export const metadata: Metadata = {
  title: "Put the stops in order · Example ERP",
};

const h = headings("itinerary", "put-stops-in-order");

export default function PutStopsInOrderHelpPage() {
  return (
    <HelpArticle
      chapter="itinerary"
      page="put-stops-in-order"
      nextSteps={[
        { href: "/help/itinerary/make-an-itinerary#stops", label: "Add the stops" },
        { href: "/help/itinerary/print-it", label: "Print it" },
      ]}
    >
      <Section id="move" title={h("move")}>
        <Where>Itinerary › an itinerary, until the end of its date</Where>
        <Needs>Itinerary Edit</Needs>
        <p>Each stop&apos;s header has <b>Move up</b> and <b>Move down</b>. Move up is off on the first stop, and Move down is off on the last. You can also drag a stop up or down the Stops list. The stops renumber as they move.</p>
        <Steps>
          <li>Open the itinerary.</li>
          <li>Choose <b>Move up</b> or <b>Move down</b> on the stop that is out of place, or drag it in the Stops list.</li>
          <li>Choose <b>Save itinerary</b>.</li>
        </Steps>
        <Note>A stop keeps its own time when it moves. Nothing checks that the times still run in order, so set them yourself.</Note>
      </Section>

      <Section id="places" title={h("places")}>
        <Needs>Itinerary Create or Edit</Needs>
        <p>Each stop needs a Google place. Search Google Maps in the stop&apos;s <b>Place</b> field, limited to the Philippines, and pick the result. The stop then takes the place&apos;s name in the Stops list and shows an <b>Open in Google Maps</b> link with driving directions. Choose <b>Change place</b> to pick another.</p>
        <p><b>Start</b> and <b>End</b>, at the top and bottom of the Stops list, set where the day starts and ends:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>A new itinerary starts and ends at the <b>Office place</b>. The Super Admin sets it on the Employer page.</li>
          <li>Change the <b>Start</b> to somewhere else, or change the <b>End</b>.</li>
          <li>Choose <b>Finish at the last stop</b> when the day doesn&apos;t return to the office. The End place then goes away.</li>
        </ul>
        <p>Each itinerary keeps the places it was saved with, so a later change to the Office place doesn&apos;t move it. Places can&apos;t change once the date has passed.</p>
        <Note>Only Google&apos;s place ID is kept. The name is looked up from Google each time the page opens.</Note>
      </Section>

      <Section id="suggest" title={h("suggest")}>
        <Where>Itinerary › under the Stops list</Where>
        <Needs>Itinerary Create or Edit</Needs>
        <p><b>Suggest order</b> asks Google for the fastest order between the start and the end. It shows with two or more stops, when Google Maps is set up.</p>
        <Steps>
          <li>Put a place on every stop, and set the Start and the End (or <b>Finish at the last stop</b>).</li>
          <li>Choose <b>Suggest order</b>. It reads &ldquo;Asking Google…&rdquo; while it waits.</li>
          <li>Read the card: the fastest order, the stops listed in it, and the total drive time, such as &ldquo;Fastest order: 1 h 25 min of driving&rdquo;.</li>
          <li>Choose <b>Use this order</b> to put the stops in that order, or <b>Keep mine</b> to leave them as they are.</li>
          <li>Choose <b>Save itinerary</b>. Nothing is saved until you do.</li>
        </Steps>
        <p>The drive time is only shown. It is never saved.</p>
        <p>If it can&apos;t ask, it tells you what is missing:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>&ldquo;Add a place to every stop to suggest an order.&rdquo;</li>
          <li>&ldquo;Set the Office place in Employer settings, or pick a start.&rdquo;</li>
          <li>&ldquo;Pick an end, or choose Finish at the last stop, to suggest an order.&rdquo;</li>
        </ul>
        <p>Any change to the stops, places, start or end removes a suggestion that is waiting.</p>
      </Section>

      <Section id="route-map" title={h("route-map")}>
        <Where>Itinerary › an itinerary, the Route card</Where>
        <Needs>Itinerary View</Needs>
        <p>The <b>Route</b> card shows the day on a Google map. On the form it sits above Summary. On an itinerary you can&apos;t change, it sits beside the stops.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>Each stop&apos;s pin carries its number from the Stops list. The Start pin is a home and the End pin a flag. When the Start and the End are the same place there is one home pin. With <b>Finish at the last stop</b> there is no End pin.</li>
          <li>The line is the driving route from the Start through each stop to the End, in the order on screen. Under the map is the total drive time, such as &ldquo;1 h 25 min of driving&rdquo;. It updates about a second after you change a place, the order, the Start, the End or Finish at the last stop.</li>
          <li>A stop with no place has no pin, and the other pins keep their numbers. A line under the map names it, such as &ldquo;Stop 2 has no place, so it isn&apos;t on the map.&rdquo;</li>
          <li>On the form, click a pin to open that stop, or the Start or End, in the editor. Its pin is highlighted. On an itinerary you can&apos;t change, the pins do nothing.</li>
        </ul>
        <p>The map only shows. Nothing on it changes the itinerary, and the drive time is never saved. While a <b>Suggest order</b> card is waiting, the map keeps your order until you choose Use this order.</p>
      </Section>

      <Section id="without-google" title={h("without-google")}>
        <p>Without Google set up, the place fields and <b>Suggest order</b> are hidden, and Start and End say &ldquo;Google Maps isn&apos;t set up yet.&rdquo; Everything else works: you order the stops yourself with Move up and Move down, or by dragging them in the Stops list.</p>
        <p>Without the browser key or a Map ID there is no route map. Without the server key the map shows the pins only, with no line and no drive time.</p>
        <p>Saving keeps the places already on the itinerary. Ask the Super Admin to set up Google Maps.</p>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>Times stay as typed. Each stop keeps its own time when it moves, and no time is changed.</li>
          <li>With <b>Finish at the last stop</b>, the stop that is last stays last. Google orders only the stops before it.</li>
          <li>With one stop there is nothing to order, so <b>Suggest order</b> is hidden.</li>
          <li>When Google can&apos;t draw the route, the pins stay and the map says &ldquo;Google couldn&apos;t draw the route.&rdquo; A place Google can&apos;t find has no pin.</li>
          <li>When Google fails or sends no usable order: &ldquo;Google couldn&apos;t suggest an order. Try again, or order the stops yourself.&rdquo;</li>
          <li>Once the date has passed the itinerary is read-only, so the order and the places can&apos;t change.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
