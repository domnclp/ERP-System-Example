import Papa from "papaparse";

// A value starting with =, +, -, @, their full-width forms, tab, return or line feed
// runs as a formula in Excel (OWASP), so Papa puts a ' before it. A plain number like -150.00 stays a number.
const FORMULA = /^(?!-?\d+(\.\d+)?$)[=+\-@＝＋－＠\t\r\n]/;

/** Every CSV export goes through this, so a name can't run as a formula. */
export const toCsv = <T>(data: Parameters<typeof Papa.unparse<T>>[0]) => Papa.unparse(data, { escapeFormulae: FORMULA });
