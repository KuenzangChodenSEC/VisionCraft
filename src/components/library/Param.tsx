/** A single label/value pair used in detail and prompt dialogs. */
export function Param({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-xs text-foreground" title={value}>
        {value}
      </p>
    </div>
  );
}
