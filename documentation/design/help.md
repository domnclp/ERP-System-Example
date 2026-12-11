# Design: Help

Help uses a plain reading layout with a breadcrumb, contents and related links (SYS-11). [Back to the index](../DESIGN.md).

## The frame

- Three columns on wide screens: the contents on the left (13rem), the page, and "On this page" on the right (12rem, from xl). All three come from the Help list, so nothing is listed twice.
- The contents list every chapter the admin can see. A chapter button toggles its pages. The chapter of the current page starts open. Each level sits indented under the one above (Help, then chapters, then pages). The current page has a navy left line and medium weight.
- Below lg the contents fold behind **Show contents** above the page. Below xl "On this page" sits above the page's first section.
- Each page starts with a breadcrumb (Help › Payroll › Payroll introduction), then the page title and its one-line summary in the page header.
- The foot has "Next steps" links when the page has some, then Previous and Next text links in reading order, across chapters. The Payroll introduction currently omits the footer.
- Every section has its own address (`#id`), so a link lands on it.
- A thin rule follows the article summary and separates consecutive sections.
- The Payroll introduction uses the cutoff card's interactive workflow. Open's details are visible when the page loads. Select another status to see its details, which stay visible until you select a different status.
- Without the chapter's view permission a page shows the module's "You don't have access to …" empty state under its title.

## Search

- **Search Help** sits at the top of the contents. Ctrl+K (⌘K on a Mac) opens it on any Help page.
- It opens the house Dialog with the field focused. Results are grouped by page (Payroll › Deductions), one row per section; arrow keys move, Enter opens, Escape closes.
- It matches page titles, section headings and each section's search words in the Help list, never the page text, and only in chapters the admin can see. Title and heading matches come first.
- No match: "No page matches 'xyz'. Try a shorter word."

## The parts

| Part | Use it for |
|---|---|
| Section | One `h2` section; its heading comes from the Help list |
| Steps | How-to steps as a plain numbered list (1. 2. 3.), each a short sentence or two |
| Where | The screen a how-to starts on: "Where: Payroll › Menu › Holidays" |
| Needs | The permission a step needs: "Needs Payroll Approve" |
| Note | One tip or warning in a paragraph that starts with **Note.** |
| Special cases | The settled edge cases of the page, one per list item |
| Still being decided | Open rules, so admins know the system is waiting, not wrong |
| Example | One worked example, at a ₱645 daily rate |
| HelpTable | A table with plain row dividers and row headings in the first column |

## Copy

- Help uses the app's body font and 1.15 line spacing. Paragraphs are flush left with 0.75rem of space after each one.
- Use text labels and links for Help controls. Use lists and headings for steps, examples and special cases.
- How-tos: what to do, in order, in short sentences. Glossary terms, the app's exact screen and button names in bold.
- No screenshots. Name the screen with a Where line instead.
- Figures that payroll keeps (deduction tables, the minimum wage, premium rates) are read from payroll, never typed.
- Each page has a comment listing the requirement IDs it explains. When one of those rules changes, its Help page changes in the same change.
