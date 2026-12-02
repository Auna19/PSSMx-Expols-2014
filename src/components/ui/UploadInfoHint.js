'use client';

import { Info } from 'lucide-react';

export default function UploadInfoHint({
  text = 'Accepted file size: 250 KB – 300 KB (max 300 KB).',
  position = 'top',
}) {
  const posClasses =
    position === 'bottom'
      ? 'top-full mt-2 left-1/2 -translate-x-1/2'
      : 'bottom-full mb-2 left-1/2 -translate-x-1/2';

  return (
    <span className="group relative inline-flex items-center">
      <button
        type="button"
        aria-label={text}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-navy-700 transition-colors hover:bg-navy-900 hover:text-white focus:outline-none focus:ring-2 focus:ring-navy-900/20"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-50 w-60 rounded-xl bg-navy-950 px-3 py-2 text-[11px] font-medium leading-relaxed text-white opacity-0 shadow-lg transition-all duration-200 group-hover:opacity-100 group-focus-within:opacity-100 ${posClasses}`}
      >
        {text}
      </span>
    </span>
  );
}
