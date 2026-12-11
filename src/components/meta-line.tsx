// A row of short facts under a title, split by thin vertical rules (design/components.md).
// Empty items are skipped. Each item carries its own left rule; the wrapper's
// negative margin pushes the first item on every line out of the clipped box,
// so a wrapped line never starts with a rule.
export function MetaLine({ items, className = "" }: { items: React.ReactNode[]; className?: string }) {
  const shown = items.filter((i) => i !== null && i !== undefined && i !== false && i !== "");
  return (
    <div className={`overflow-hidden ${className}`}>
      <div className="-ml-[13px] flex flex-wrap items-center gap-x-3 gap-y-1">
        {shown.map((item, i) => (
          <span key={i} className="border-l border-hairline pl-3 leading-4">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
