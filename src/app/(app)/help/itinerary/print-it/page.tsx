import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers ITIN-10 (the PDF).

export const metadata: Metadata = {
  title: "Print it · Acme Enterprises",
};

const h = headings("itinerary", "print-it");

export default function PrintItHelpPage() {
  return (
    <HelpArticle
      chapter="itinerary"
      page="print-it"
      nextSteps={[
        { href: "/help/itinerary/make-an-itinerary", label: "Make an itinerary" },
      ]}
    >
      <Section id="download" title={h("download")}>
        <Where>Itinerary › an itinerary</Where>
        <Needs>Itinerary Export</Needs>
        <Steps>
          <li>Open the itinerary from the list.</li>
          <li>Choose <b>Download A4</b> for a full page, or <b>Download A6</b> for a small card the driver can carry.</li>
          <li>Open the PDF and print it, or send it to the driver.</li>
        </Steps>
        <p>You can download an itinerary at any time: before its date, after it, and when it is archived.</p>
      </Section>

      <Section id="sheet" title={h("sheet")}>
        <p>The PDF is laid out like the paper sheet. At the top are the business name and ITINERARY, then the date, the TIN, the names, the vehicle (&ldquo;No vehicle&rdquo; when there is none) and the Departure time when there is one.</p>
        <p>A table follows with one row per stop:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>Time</b>, when the stop has one.</li>
          <li><b>Purpose</b>, with the Instructions under it as &ldquo;Note: …&rdquo;.</li>
          <li><b>Contact</b>, the person and then the number, such as 0917 123 4567.</li>
          <li><b>Status</b>, blank, for the driver to fill in.</li>
        </ul>
        <p>At the foot, <b>Prepared by</b> is the name of the admin who made the itinerary, and <b>Received by</b> is a blank line for the driver to sign. The business name and TIN come from the Employer settings.</p>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>When the stops don&apos;t fit, the PDF runs to more pages. The table heading repeats, and every page says &ldquo;Page 1 of 2&rdquo;. Ten stops on A6 always run to a second page.</li>
          <li>The PDF doesn&apos;t print the start, the end or the stops&apos; places. Only Google place IDs are kept, and Google&apos;s terms don&apos;t allow printing names from them. Use <b>Open in Google Maps</b> on the itinerary page when you need directions.</li>
          <li>Without Itinerary Export the download buttons don&apos;t show. Ask the Super Admin if you need them.</li>
        </SpecialCases>
        <Note>The PDF always shows the itinerary as it was last saved. Save your changes before you download.</Note>
      </Section>
    </HelpArticle>
  );
}
