'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';

const CATEGORIES = [
  { slug: 'all', name: 'All Memories' },
  { slug: 'school-days', name: 'School Days' },
  { slug: 'class-memories', name: 'Class Memories' },
  { slug: 'graduation', name: 'Graduation' },
  { slug: 'alumni-gatherings', name: 'Alumni Gatherings' },
  { slug: 'reunions', name: 'Reunions' },
  { slug: 'other-memories', name: 'Other Memories' },
];

export default function GallerySection({ items = [], limit = null }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const filtered =
    selectedCategory === 'all'
      ? items
      : items.filter((item) => item.category_slug === selectedCategory);

  const visibleItems = limit ? filtered.slice(0, limit) : filtered;

  const openLightbox = (idx) => setLightboxIndex(idx);
  const closeLightbox = () => setLightboxIndex(null);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowLeft' && visibleItems.length > 1) {
        setLightboxIndex((prev) => (prev > 0 ? prev - 1 : visibleItems.length - 1));
      } else if (e.key === 'ArrowRight' && visibleItems.length > 1) {
        setLightboxIndex((prev) => (prev < visibleItems.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, visibleItems.length]);

  const goPrev = (e) => {
    e.stopPropagation();
    setLightboxIndex((prev) => (prev > 0 ? prev - 1 : visibleItems.length - 1));
  };

  const goNext = (e) => {
    e.stopPropagation();
    setLightboxIndex((prev) => (prev < visibleItems.length - 1 ? prev + 1 : 0));
  };

  return (
    <div>
      {/* Category Filters */}
      <div className="mb-8 flex flex-wrap items-center justify-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.slug}
            type="button"
            onClick={() => setSelectedCategory(cat.slug)}
            className={`motion-btn rounded-full px-4 py-1.5 text-xs font-semibold sm:text-sm ${
              selectedCategory === cat.slug
                ? 'bg-navy-900 text-white shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-navy-900'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Grid */}
      {visibleItems.length === 0 ? (
        <div className="motion-fade-in rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-500">
            No photographs uploaded in this category yet.
          </p>
        </div>
      ) : (
        <div key={selectedCategory} className="motion-fade-in grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item, idx) => (
            <div
              key={item.id || idx}
              role="button"
              tabIndex={0}
              onClick={() => openLightbox(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openLightbox(idx);
                }
              }}
              className="motion-card group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-900"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                <img
                  src={item.image_url}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/30 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 pointer-events-none" />
              <div className="absolute right-3 top-3 rounded-full bg-navy-950/75 p-2 text-white opacity-0 backdrop-blur-sm transition-all duration-300 group-hover:opacity-100">
                <Maximize2 className="h-4 w-4" />
              </div>
              <div className="p-4">
                <span className="inline-block rounded-md bg-gold-100 px-2 py-0.5 text-[11px] font-semibold text-gold-600">
                  {item.category_name || 'Memories'}
                </span>
                <h3 className="mt-2 break-words [overflow-wrap:anywhere] text-base font-semibold text-navy-900 line-clamp-2">
                  {item.title}
                </h3>
                {item.caption && (
                  <p className="mt-1 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-slate-500 line-clamp-2">
                    {item.caption}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxIndex !== null && visibleItems[lightboxIndex] && (
        <div
          onClick={closeLightbox}
          className="motion-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/95 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={closeLightbox}
            className="motion-btn absolute right-4 top-4 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
            aria-label="Close"
          >
            <X className="h-6 w-6" />
          </button>

          {visibleItems.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                className="motion-btn absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
                aria-label="Previous image"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={goNext}
                className="motion-btn absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
                aria-label="Next image"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          <div
            key={lightboxIndex}
            role="dialog"
            aria-modal="true"
            aria-label={visibleItems[lightboxIndex].title || 'Photo preview'}
            onClick={(e) => e.stopPropagation()}
            className="motion-scale-in max-h-[90vh] max-w-4xl overflow-y-auto rounded-2xl bg-navy-900 shadow-2xl"
          >
            <img
              src={visibleItems[lightboxIndex].image_url}
              alt={visibleItems[lightboxIndex].title}
              className="max-h-[70vh] w-full object-contain bg-black"
            />
            <div className="p-5 text-white">
              <div className="flex items-center justify-between gap-4">
                <span className="rounded bg-gold-500/20 px-2.5 py-0.5 text-xs font-semibold text-gold-400">
                  {visibleItems[lightboxIndex].category_name}
                </span>
                <span className="text-xs text-slate-400">
                  {lightboxIndex + 1} / {visibleItems.length}
                </span>
              </div>
              <h4 className="mt-2 break-words [overflow-wrap:anywhere] text-lg font-bold">
                {visibleItems[lightboxIndex].title}
              </h4>
              {visibleItems[lightboxIndex].caption && (
                <p className="mt-1 break-words [overflow-wrap:anywhere] text-sm text-slate-300">
                  {visibleItems[lightboxIndex].caption}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
