# Design: Help

Help uses a plain reading layout with a breadcrumb, contents and related links (SYS-11). [Back to the index](../DESIGN.md).

## The frame

- The contents and "On this page" come from the Help list, so nothing is listed twice. The contents list only chapters the admin can see.
- Every section has its own address (`#id`).
- Without the chapter's view permission a page shows the module's "You don't have access to …" empty state.
- **Search Help** (Ctrl+K, ⌘K on a Mac) matches page titles, section headings and search words in the Help list, never the page text, and only in chapters the admin can see.

## The parts

| Part | Use it for |
|---|---|
| Section | One `h2` section; its heading comes from the Help list |
| Steps | How-to steps as a plain numbered list, each a short sentence or two |
| Where | The screen a how-to starts on: "Where: Payroll › Menu › Holidays" |
| Needs | The permission a step needs: "Needs Payroll Approve" |
| Note | One tip or warning in a paragraph that starts with **Note.** |
| Special cases | The settled edge cases of the page, one per list item |
| Still being decided | Open rules, so admins know the system is waiting, not wrong |
| Example | One worked example, at a ₱645 daily rate |
| HelpTable | A table with plain row dividers and row headings in the first column |

## Copy

- How-tos: what to do, in order, in short sentences. Glossary terms, the app's exact screen and button names in bold.
- No screenshots. Name the screen with a Where line instead.
- Figures that payroll keeps (deduction tables, the minimum wage, premium rates) are read from payroll, never typed.
- Each page has a comment listing the requirement IDs it explains. When one of those rules changes, its Help page changes in the same change.
