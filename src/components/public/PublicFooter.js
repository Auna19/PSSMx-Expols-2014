import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';

export default function PublicFooter({ content }) {
  const contact = content?.contact || {};
  const footer = content?.footer || {};

  return (
    <footer className="border-t border-navy-800 bg-navy-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <div className="flex flex-col items-start gap-3">
              <div className="flex shrink-0 items-center gap-2">
                <img
                  src="/images/logo-expols.png"
                  alt="PSSMx Expols Logo"
                  className="h-12 w-12 shrink-0 rounded-lg bg-white p-1 object-contain"
                />
                <img
                  src="/images/logo-pss.jpg"
                  alt="Police Secondary School Minna Logo"
                  className="h-12 w-12 shrink-0 rounded-lg bg-white p-1 object-contain"
                />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">PSSMx Expols</h3>
                <p className="text-xs text-gold-400">Police Secondary School, Minna • 2014 Set</p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-slate-400">
              {footer.about_text ||
                'Official alumni association platform for the 2014 Graduating Set of Police Secondary School, Minna.'}
            </p>
          </div>

          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gold-400">
              Navigation
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/#about" className="hover:text-white transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/gallery" className="hover:text-white transition-colors">
                  Gallery
                </Link>
              </li>
              <li>
                <Link href="/dashboard/directory" className="hover:text-white transition-colors">
                  Alumni Members
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-white transition-colors">
                  Member Login
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-white transition-colors">
                  Join the Alumni
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gold-400">
              Contact Secretariat
            </h4>
            <ul className="space-y-3 text-sm text-slate-400">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
                <span>{contact.email || 'secretariat@expols.com.ng'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
                <span>{contact.phone || '+234 800 000 2014'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
                <span>{contact.address || 'Police Secondary School, Minna, Niger State'}</span>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-gold-400">
              Connect &amp; Portal
            </h4>
            <p className="mb-4 text-sm text-slate-400">
              Already a verified member of the 2014 Set? Sign in to track monthly dues, view financial reports, and chat with classmates.
            </p>
            <div className="flex flex-wrap gap-2">
              {(() => {
                const safeHref = (raw) => {
                  try {
                    const u = new URL(String(raw || '').trim());
                    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
                  } catch {
                    return null;
                  }
                };
                const waUrl = safeHref(contact.whatsapp_link);
                const fbUrl = safeHref(contact.facebook_link);
                const igUrl = safeHref(contact.instagram_link);
                return (
                  <>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-navy-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-gold-500 hover:text-white"
                      >
                        WhatsApp
                      </a>
                    )}
                    {fbUrl && (
                      <a
                        href={fbUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-navy-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-gold-500 hover:text-white"
                      >
                        Facebook
                      </a>
                    )}
                    {igUrl && (
                      <a
                        href={igUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-navy-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-gold-500 hover:text-white"
                      >
                        Instagram
                      </a>
                    )}
                  </>
                );
              })()}
              <Link
                href="/register"
                className="rounded-md bg-gold-500 px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-gold-400"
              >
                Register Now
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t border-navy-800/80 pt-6 text-center text-xs text-slate-400">
          {footer.copyright ||
            '© 2026 PSSMx Expols — Police Secondary School Minna, 2014 Set. All rights reserved.'}
        </div>
      </div>
    </footer>
  );
}
