import Papa from "papaparse";

// A value starting with =, +, -, @, tab or return runs as a formula in Excel,
// so Papa puts a ' before it. A plain number like -150.00 stays a number.
const FORMULA = /^(?!-?\d+(\.\d+)?$)[=+\-@\t\r]/;

/** Every CSV export goes through this, so a name can't run as a formula. */
export const toCsv = <T>(data: Parameters<typeof Papa.unparse<T>>[0]) => Papa.unparse(data, { escapeFormulae: FORMULA });
