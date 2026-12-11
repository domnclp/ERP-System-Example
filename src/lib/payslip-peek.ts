// The payslip peek's two rules (DES-11).

/** The peek takes only a plain left click on a screen 1024px or wider; anything else stays a link. */
export function opensPeek(
  e: { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
  width: number,
) {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && width >= 1024;
}

/** The next (1) or previous (-1) of the shown rows, stopping at the ends. */
export function stepTo(ids: string[], current: string, dir: 1 | -1) {
  const i = ids.indexOf(current);
  return i < 0 ? current : (ids[i + dir] ?? current);
}
