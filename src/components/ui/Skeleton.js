'use client';

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="h-3 w-24 rounded motion-skeleton" />
      <div className="mt-4 h-7 w-28 rounded motion-skeleton" />
      <div className="mt-2 h-2.5 w-36 rounded motion-skeleton" />
    </div>
  );
}

export function SkeletonRows({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 w-full rounded-xl motion-skeleton" />
      ))}
    </div>
  );
}
