import type { Placement } from "../form-placements";
import { FORMS, fillForm } from "./form-filler";

/** One page of BIR's 2316 per employee, with that employee's placements written on (PAY-21). */
export async function fillCertificateForms(pages: Placement[][], title: string) {
  return fillForm(FORMS.bir2316, pages, title);
}
