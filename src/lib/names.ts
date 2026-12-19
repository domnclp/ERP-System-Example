// An employee's name as the app, its PDFs and the official forms show it
// (REC-5). The name extension (Jr., III) follows the last name, as SSS's own
// example writes it, so relatives with the same name can be told apart.

type Name = { first_name: string; middle_name?: string | null; last_name: string; name_extension: string | null };

/** The last name and name extension: "San Juan Jr.". */
export const lastName = (e: Pick<Name, "last_name" | "name_extension">) =>
  e.name_extension ? `${e.last_name} ${e.name_extension}` : e.last_name;

/** "San Juan Jr., Lucio Reyes": last name, then first and middle names. */
export const fullName = (e: Name) => `${lastName(e)}, ${e.first_name}${e.middle_name ? ` ${e.middle_name}` : ""}`;
