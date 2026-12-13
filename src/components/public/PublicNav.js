'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';

export default function PublicNav({ active = 'home' }) {
  const [open, setOpen] = useState(false);

  const links = [
    { href: '/', label: 'Home', key: 'home' },
    { href: '/#about', label: 'About Us', key: 'about' },
    { href: '/gallery', label: 'Gallery', key: 'gallery' },
    { href: '/dashboard/directory', label: 'Alumni Members', key: 'directory' },
    { href: '/#contact', label: 'Contact', key: 'contact' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex items-center gap-1.5">
            <img
              src="/images/logo-expols.png"
              alt="PSSMx Expols Official Crest"
              className="h-11 w-11 rounded-lg bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200"
            />
            <img
              src="/images/logo-pss.jpg"
              alt="Police Secondary School Minna Crest"
              className="h-11 w-11 rounded-lg object-contain bg-white p-0.5 shadow-sm ring-1 ring-slate-200"
            />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-navy-900">
              PSSMx Expols
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              PSS Minna • 2014 Set
            </span>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex">
          {links.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active === item.key ? 'page' : undefined}
              className={`relative py-1 text-sm font-medium transition-colors duration-200 after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:origin-left after:rounded-full after:bg-gold-500 after:transition-transform after:duration-200 ${
                active === item.key
                  ? 'text-navy-900 font-semibold after:scale-x-100'
                  : 'text-slate-600 hover:text-navy-900 after:scale-x-0 hover:after:scale-x-100'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/login"
            className="motion-btn rounded-lg px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-100"
          >
            Login
          </Link>
          <Link
            href="/register"
            className="motion-btn rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-navy-800"
          >
            Join the Alumni
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
          aria-label="Toggle Menu"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="motion-fade-up border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {links.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-navy-900"
              >
                Login
              </Link>
              <Link
                href="/register"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-navy-900 px-4 py-2.5 text-center text-sm font-semibold text-white"
              >
                Join the Alumni
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
