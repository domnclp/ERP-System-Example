// The privacy notice (REC-9, RA 10173 Sec. 16(b)): Tagalog first, then English.
// The page and its PDF both read it from here. The Tagalog is a draft: someone in
// the business who speaks Tagalog checks it before the first print.

export type NoticeSection = {
  heading: string;
  /** A bold label, then its text. */
  items?: { label: string; text: string }[];
  paras?: string[];
};

export type NoticeText = {
  language: string;
  sections: NoticeSection[];
};

export const NOTICE_TITLE = "Abiso sa Privacy ng Empleyado / Employee Privacy Notice";

export const PRIVACY_NOTICE: { tl: NoticeText; en: NoticeText } = {
  tl: {
    language: "Tagalog",
    sections: [
      {
        heading: "1. Ano ang itinatago namin tungkol sa iyo, at bakit",
        items: [
          {
            label: "Personal na detalye",
            text: "Pangalan, kaarawan, tirahan, numero ng telepono, kasarian at civil status. Upang makilala ka, makontak ka, at maibigay ang mga benepisyo at leave na itinakda ng batas.",
          },
          {
            label: "Mga numero sa gobyerno",
            text: "SSS, PhilHealth, Pag-IBIG at TIN. Upang maibayad ang iyong mga kontribusyon at withholding tax, at maiulat ang mga ito sa kaukulang ahensiya.",
          },
          {
            label: "Rekord sa trabaho at sahod",
            text: "Job designation, petsa ng pagkakatanggap, arawang sahod (daily rate), attendance, leave, bale (cash advance), loan, adjustment at payslip. Upang tama ang pasahod sa iyo at maitago ang mga rekord na hinihingi ng DOLE at BIR.",
          },
          {
            label: "Mga dokumento para sa leave na itinakda ng batas",
            text: "Halimbawa, mga papeles ng maternity leave o mga detalye bilang solo parent. Kinokolekta lamang kapag nag-apply ka ng ganitong leave.",
          },
          {
            label: "Template ng iyong mukha (sa face terminal sa pinto)",
            text: "Isang beses lang itong sine-save sa terminal, kapag ini-register ka. Araw-araw, ang oras lang ng iyong pagpasok at paglabas ang itinatala, hindi ang larawan ng iyong mukha. Binubura ang template sa terminal sa huling araw mo sa trabaho.",
          },
        ],
      },
      {
        heading: "2. Sino ang nakakakita nito at saan ito itinatago",
        items: [
          { label: "Access", text: "Ang mga kawani lamang na kailangan ito sa kanilang trabaho, at bawat isa ay may sariling sign-in." },
          { label: "Lokasyon", text: "Sa isang secure na cloud database sa Singapore, sa Google Drive ng kompanya, at sa papel sa iyong 201 file." },
          {
            label: "Pagbabahagi sa labas ng kompanya",
            text: "Sa SSS, PhilHealth, Pag-IBIG, BIR, sa bangkong nagpapasahod sa iyo, at sa iba pang hinihingi ng batas lamang.",
          },
        ],
      },
      {
        heading: "3. Gaano katagal ito itinatago",
        paras: [
          "Habang nagtatrabaho ka rito, at hanggang 5 taon pagkatapos ng year-end filing sa BIR para sa huling taon mo sa trabaho. Pagkatapos noon, buburahin ang iyong mga personal na detalye. Mananatili sa mga rekord ng pananalapi ang mga halagang ibinayad sa iyo, ayon sa hinihingi ng mga patakaran sa buwis at audit.",
        ],
      },
      {
        heading: "4. Ang iyong mga karapatan at kung sino ang lalapitan",
        paras: [
          "Sa ilalim ng Data Privacy Act of 2012, maaari kang humingi ng kopya ng iyong impormasyon, ipatama ang anumang mali, o tumutol sa paggamit nito. Para sa mga tanong o kahilingan, lumapit sa aming data protection officer, si Juan Dela Cruz.",
          "Maaari ka ring magreklamo sa National Privacy Commission sa www.privacy.gov.ph.",
        ],
      },
    ],
  },
  en: {
    language: "English",
    sections: [
      {
        heading: "1. What we keep about you, and why",
        items: [
          {
            label: "Personal details",
            text: "Name, birthday, home address, contact number, sex and civil status. To identify you, contact you, and give you the benefits and leave the law requires.",
          },
          {
            label: "Government numbers",
            text: "SSS, PhilHealth, Pag-IBIG and TIN. To remit your contributions and withholding tax, and report them to those agencies.",
          },
          {
            label: "Employment and payroll records",
            text: "Job designation, hire date, daily rate, attendance, leave, cash advances, loans, adjustments and payslips. To pay you correctly and keep the records DOLE and BIR require.",
          },
          {
            label: "Statutory leave documents",
            text: "For example, maternity leave papers or solo parent details. Collected only when you apply for leave the law provides.",
          },
          {
            label: "Face template (on the face terminal at the door)",
            text: "Saved once on the terminal, when you are registered. Each day the terminal records only your time in and time out, never a photo of your face. The template is deleted from the terminal on your last day of work.",
          },
        ],
      },
      {
        heading: "2. Who sees it and where it is kept",
        items: [
          { label: "Access", text: "Only staff whose work needs it, each with their own sign-in." },
          { label: "Storage", text: "A secure cloud database in Singapore, the company's Google Drive, and on paper in your 201 file." },
          {
            label: "Sharing outside the company",
            text: "Only with SSS, PhilHealth, Pag-IBIG, BIR, the bank that pays you, and others the law requires.",
          },
        ],
      },
      {
        heading: "3. How long it is kept",
        paras: [
          "While you work here, and for 5 years after the year-end BIR filing for your last year of work. After that, your personal details are deleted. The amounts you were paid stay in the financial records, as tax and audit rules require.",
        ],
      },
      {
        heading: "4. Your rights and who to contact",
        paras: [
          "Under the Data Privacy Act of 2012, you may ask for a copy of your information, ask to have it corrected, or object to its use. For questions or requests, contact our data protection officer, Juan Dela Cruz.",
          "You may also file a complaint with the National Privacy Commission at www.privacy.gov.ph.",
        ],
      },
    ],
  },
};

// Signed once, under both languages: the notice read, then face consent.
// Face consent says plainly that it is required (open-questions.md, REC-9 accepted risk).
export const NOTICE_SIGNATURES = {
  heading: "Pagpapatunay at pahintulot / Acknowledgment and consent",
  blocks: [
    {
      heading: "Pagpapatunay sa abiso / Acknowledgment of notice",
      text: [
        "Nabasa at naintindihan ko ang abisong ito.",
        "I have read and understood this notice.",
      ],
    },
    {
      heading: "Pahintulot sa face terminal / Face consent",
      text: [
        "Pumapayag akong ma-save ang template ng aking mukha sa face terminal para maitala ang oras ko sa trabaho. Alam kong kailangan ang pahintulot na ito para makapagtrabaho sa Example ERP.",
        "I agree to have a template of my face saved on the face terminal to record my working time. I understand this consent is required to work at Example ERP.",
      ],
    },
  ],
  signLine: "Lagda sa ibabaw ng nakalimbag na pangalan / Signature over printed name",
  date: "Petsa / Date",
};
