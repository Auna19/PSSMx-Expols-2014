import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import PublicNav from '@/components/public/PublicNav';
import PublicFooter from '@/components/public/PublicFooter';
import { getPublicSiteData } from '@/lib/site-data';

export const revalidate = 3600;

export const metadata = {
  title: 'Privacy Policy — PSSMx Expols (2014 Set)',
  description:
    'Privacy Policy for the PSSMx Expols web platform and Android mobile application (ng.com.expols.app) for Police Secondary School, Minna (2014 Set).',
};

export default async function PrivacyPolicyPage() {
  const { content } = await getPublicSiteData();
  const contactEmail = content?.contact?.email || 'secretariat@expols.com.ng';

  return (
    <div className="min-h-screen flex flex-col bg-surface text-slate-900">
      <PublicNav />

      <main id="main-content" className="flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl">
          <div className="mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-navy-900"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
            <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-6">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-400">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
                  Privacy Policy
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  PSSMx Expols Web Portal &amp; Android App (<code>ng.com.expols.app</code>) &bull; Effective Date: December 2026
                </p>
              </div>
            </div>

            <div className="space-y-6 text-sm leading-relaxed text-slate-700">
              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">1. Overview</h2>
                <p>
                  This Privacy Policy describes how the <strong>PSSMx Expols (Police Secondary School, Minna &mdash; 2014 Graduating Set) Alumni Association</strong> (&ldquo;PSSMx Expols&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) collects, uses, stores, and protects your personal information when you use our official website (<strong>https://expols.com.ng</strong>) and our official Android mobile application (<code>ng.com.expols.app</code>).
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">2. Information We Collect</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Account &amp; Profile Details:</strong> Name, email address, phone/WhatsApp number, gender, date of birth, state of origin, current location, occupation, company, biography, and profile photograph provided during registration or profile updates.
                  </li>
                  <li>
                    <strong>Financial &amp; Contribution Records:</strong> Monthly alumni dues payment submissions, payment receipts/evidence, and verification status maintained for association financial transparency.
                  </li>
                  <li>
                    <strong>Community Activity:</strong> Messages, shared images, and voice notes posted in community channels or private 1-to-1 alumni direct messages, as well as uploaded shared documents and event RSVPs.
                  </li>
                  <li>
                    <strong>Notification Subscriptions:</strong> Web Push subscription tokens stored when you voluntarily enable push notifications for announcements and chat messages.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">3. Device Permissions (Android App &amp; Browser)</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Microphone:</strong> Used strictly when you tap the record button in Community Chat or Direct Messages to record and share a voice note. Audio is never recorded in the background.
                  </li>
                  <li>
                    <strong>Camera / Photo Library:</strong> Used strictly when you choose to upload a profile photo, payment receipt, gallery photograph, or chat image.
                  </li>
                  <li>
                    <strong>Notifications:</strong> Used strictly to deliver official alumni announcements, community chat alerts, and private message notifications when enabled in your preferences.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">4. How We Use Your Information</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>Verify 2014 Set alumni membership and secure access to the member portal.</li>
                  <li>Enable classmates to reconnect via the Alumni Directory, Community Chat, and Direct Messages.</li>
                  <li>Record, verify, and report association dues and financial transparency statements.</li>
                  <li>Send transactional emails (invitations, password setup, and security notifications) and optional push notifications.</li>
                </ul>
                <p className="mt-2">
                  We <strong>never sell, rent, or trade</strong> member data to third parties or advertisers.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">5. Member Privacy Controls &amp; Data Security</h2>
                <p>
                  Every member can control what classmates see in the Alumni Directory (including phone number, email address, location, occupation, and birthday visibility) and manage notification preferences anytime under <strong>Dashboard &rarr; Settings</strong>.
                </p>
                <p className="mt-2">
                  All data is transmitted over HTTPS/TLS encryption and protected by Role-Based Access Control (RBAC) and Postgres Row-Level Security (RLS) on Supabase infrastructure.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">6. Data Retention &amp; Account Deletion</h2>
                <p>
                  You may request deletion of your account at any time by contacting the Alumni Secretariat. Upon deletion, your authentication credentials are revoked and personal profile details (name, email, phone, photo, and bio) are permanently anonymized, while anonymized historical association ledger entries are preserved strictly for financial audit integrity.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-bold text-navy-900">7. Contact Us</h2>
                <p>
                  If you have any questions about this Privacy Policy or wish to exercise your data privacy rights, please contact the PSSMx Expols (2014 Set) Secretariat at{' '}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="font-semibold text-navy-900 underline hover:text-navy-700"
                  >
                    {contactEmail}
                  </a>
                  .
                </p>
              </section>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter content={content} />
    </div>
  );
}
