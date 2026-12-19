import { Error as ErrorIcon } from "@material-symbols-svg/react/w300";

// An error under its own field (design/foundations.md › Fields and errors). The field
// points at `id` with aria-describedby and sets aria-invalid.
export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm text-danger">
      <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      {children}
    </p>
  );
}
