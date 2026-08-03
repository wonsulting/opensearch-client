export default function BrandMark({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-lg font-black text-green-400 shadow-sm">
        W
      </span>
      <div className="leading-tight">
        <div className="text-lg font-bold tracking-tight text-navy-900">Wonsulting</div>
        <div className="text-xs font-semibold uppercase tracking-widest text-green-600">
          {subtitle ?? "Community"}
        </div>
      </div>
    </div>
  );
}
