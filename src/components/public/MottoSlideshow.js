'use client';

import { useEffect, useState } from 'react';

const MOTTO_SLIDES = [
  {
    src: '/images/pss-parade.jpg',
    alt: 'PSS Minna Passing Out Parade',
    caption: 'Courage and Perseverance',
  },
  {
    src: '/images/pss-class-ss1c.jpg',
    alt: 'SS1C Class at Police Secondary School Minna',
    caption: 'Classmates & Brotherhood',
  },
  {
    src: '/images/pss-graduation.jpg',
    alt: 'Class of 2014 Ceremonial Group',
    caption: 'Class of 2014 Passing Out',
  },
  {
    src: '/images/pss-collage.jpg',
    alt: 'PSS Minna Memories Collage',
    caption: 'Lifelong School Memories',
  },
];

export default function MottoSlideshow({ initialImage }) {
  const slides = initialImage
    ? [{ src: initialImage, alt: 'PSS Minna Passing Out Parade', caption: 'Courage and Perseverance' }, ...MOTTO_SLIDES.slice(1)]
    : MOTTO_SLIDES;

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (
      paused ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      return;
    }

    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 4500);

    return () => clearInterval(timer);
  }, [paused, slides.length]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="motion-fade-up motion-delay-3 motion-card group overflow-hidden rounded-2xl border border-white/15 bg-navy-800 shadow-xl hover:border-gold-400/50 hover:shadow-2xl sm:mt-8"
    >
      <div className="relative h-64 w-full overflow-hidden sm:h-72 bg-navy-950">
        {slides.map((slide, idx) => (
          <img
            key={slide.src}
            src={slide.src}
            alt={slide.alt}
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out group-hover:scale-[1.04] ${
              idx === index ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />
        ))}
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-navy-950/65 px-2.5 py-1 backdrop-blur-xs">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setIndex(idx)}
              aria-label={`View motto slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === index ? 'w-4 bg-gold-400' : 'w-1.5 bg-white/50 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      </div>
      <div className="p-3.5">
        <p className="text-xs font-semibold text-gold-400">Motto</p>
        <p className="text-sm font-medium text-white transition-opacity duration-300">
          {slides[index].caption}
        </p>
      </div>
    </div>
  );
}
