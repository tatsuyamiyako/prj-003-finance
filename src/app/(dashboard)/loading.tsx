export default function Loading() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-6 w-40 rounded bg-slate-300/60" />
      <div className="h-10 w-full rounded bg-white" />
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 w-full rounded bg-white" />
        ))}
      </div>
    </div>
  );
}
