import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Compass,
  HeartHandshake,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import PublicNav from '@/components/public/PublicNav';
import PublicFooter from '@/components/public/PublicFooter';
import GallerySection from '@/components/public/GallerySection';
import MottoSlideshow from '@/components/public/MottoSlideshow';
import Reveal from '@/components/ui/Reveal';
import { getPublicSiteData } from '@/lib/site-data';
import { formatNaira } from '@/lib/formatters';

export const revalidate = 30;

export default async function HomePage() {
  const { content, gallery, stats } = await getPublicSiteData();
  const hero = content.hero || {};
  const about = content.about || {};
  const contact = content.contact || {};

  const highlights = [
    {
      label: 'Registered Members',
      value: Number(stats?.registered_members || 0).toLocaleString(),
      icon: Users,
      note: 'Verified 2014 Set classmates',
    },
    {
      label: 'Current Available Balance',
      value: formatNaira(stats?.current_available_balance ?? stats?.total_approved_contributions ?? 0),
      icon: Wallet,
      note: 'Opening balance + contributions + income − expenses',
    },
    {
      label: 'Community Activities',
      value: Number(stats?.community_activities || 0).toLocaleString(),
      icon: Calendar,
      note: 'Events & official announcements',
    },
    {
      label: 'Years of Friendship',
      value: `${stats?.years_of_friendship || 12}+`,
      icon: HeartHandshake,
      note: 'Since passing out in 2014',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <PublicNav active="home" />

      <main id="main-content" className="flex-1">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="absolute inset-0 opacity-15">
          <div className="h-full w-full bg-[radial-gradient(circle_at_top_right,_#D49B28_0%,_transparent_45%)]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <div className="motion-fade-up inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-navy-800/80 px-3.5 py-1.5 text-xs font-semibold text-gold-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Police Secondary School, Minna • Class of 2014</span>
              </div>

              <h1 className="motion-fade-up motion-delay-1 text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.12]">
                {hero.headline || 'One School. One Set. A Lifetime of Brotherhood.'}
              </h1>

              <p className="motion-fade-up motion-delay-2 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                {hero.subheadline ||
                  'Welcome to PSSMx Expols, the digital community of Police Secondary School Minna, 2014 Set. Reconnecting classmates, preserving memories and building a stronger community together.'}
              </p>

              <div className="motion-fade-up motion-delay-3 flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/register"
                  className="motion-btn inline-flex items-center gap-2 rounded-xl bg-gold-500 px-6 py-3.5 text-sm font-bold text-navy-950 shadow-md hover:bg-gold-400"
                >
                  <span>Join the Alumni</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/gallery"
                  className="motion-btn inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10"
                >
                  <span>Explore Our Memories</span>
                </Link>
              </div>

              <div className="motion-fade-up motion-delay-4 flex flex-wrap items-center gap-6 pt-3 text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-gold-400" />
                  Monthly Dues Tracker (₦1,000/mo)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-gold-400" />
                  Open Financial Ledger
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-gold-400" />
                  Private Classmate Chat
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="motion-fade-up motion-delay-2 motion-card group overflow-hidden rounded-2xl border border-white/15 bg-navy-800 shadow-xl hover:border-gold-400/50 hover:shadow-2xl">
                  <div className="h-64 w-full overflow-hidden sm:h-72">
                    <img
                      src={hero.hero_image || '/images/pss-gate.jpg'}
                      alt="Police Secondary School Minna Gate"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-3.5">
                    <p className="text-xs font-semibold text-gold-400">Alma Mater</p>
                    <p className="text-sm font-medium text-white">Police Secondary School, Minna</p>
                  </div>
                </div>
                <MottoSlideshow initialImage={hero.secondary_image} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* REAL ALUMNI HIGHLIGHTS */}
      <section className="relative z-10 mx-auto -mt-8 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <Reveal key={stat.label} delay={idx * 70}>
                <div className="motion-card h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {stat.label}
                    </span>
                    <div className="rounded-lg bg-navy-900/5 p-2 text-navy-900">
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{stat.note}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* ABOUT US SECTION */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <Reveal>
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold text-gold-600">
              <Award className="h-4 w-4" />
              <span>About PSSMx Expols</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
              Our Story, Mission &amp; Vision
            </h2>
            <p className="text-base leading-relaxed text-slate-600">{about.story}</p>

            <div className="motion-card group overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm hover:border-gold-400/60 hover:shadow-md">
              <div className="h-60 w-full overflow-hidden rounded-xl">
                <img
                  src="/images/pss-class-ss1c.jpg"
                  alt="SS1C Class at Police Secondary School Minna"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <p className="mt-2.5 px-1 text-xs font-medium text-slate-500">
                Classmates in green berets outside SS1C classroom — Police Secondary School, Minna.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="motion-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md">
                <div className="mb-3 inline-flex rounded-xl bg-navy-900 p-2.5 text-gold-400">
                  <Target className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-navy-900">Our Mission</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{about.mission}</p>
              </div>

              <div className="motion-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md">
                <div className="mb-3 inline-flex rounded-xl bg-gold-500 p-2.5 text-navy-950">
                  <Compass className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-navy-900">Our Vision</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{about.vision}</p>
              </div>
            </div>

            <div className="motion-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-gold-400/60 hover:shadow-md">
              <div className="mb-4 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-gold-500" />
                <h3 className="text-lg font-bold text-navy-900">Our Core Values</h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {(about.values || []).map((val, idx) => (
                  <div key={idx} className="motion-card rounded-xl bg-slate-50 p-4 border border-slate-100 hover:border-gold-400/60 hover:bg-white hover:shadow-xs">
                    <h4 className="text-sm font-bold text-navy-900">{val.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{val.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          </div>
        </Reveal>
      </section>

      {/* GALLERY PREVIEW SECTION */}
      <section className="border-y border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-gold-600">
                Preserving Our Heritage
              </span>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-navy-900">
                School &amp; Alumni Gallery
              </h2>
            </div>
            <Link
              href="/gallery"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-surface px-4 py-2.5 text-sm font-semibold text-navy-900 hover:bg-slate-100"
            >
              <span>View Full Gallery</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <GallerySection items={gallery} limit={6} />
        </div>
      </section>

      {/* CONTACT SECTION */}
      <section id="contact" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-gold-600">
                Get in Touch
              </span>
              <h2 className="mt-1 text-3xl font-bold text-navy-900">Contact the Secretariat</h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Have questions about membership verification, historical contribution records, or
                alumni events? Reach out to the 2014 Set Executive Committee.
              </p>

              <div className="mt-8 space-y-4 text-sm">
                <div className="flex items-center gap-3 text-slate-700">
                  <div className="rounded-lg bg-slate-100 p-2.5 text-navy-900">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Email Address</p>
                    <p className="font-semibold">{contact.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-slate-700">
                  <div className="rounded-lg bg-slate-100 p-2.5 text-navy-900">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Phone / Secretariat</p>
                    <p className="font-semibold">{contact.phone}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-slate-700">
                  <div className="rounded-lg bg-slate-100 p-2.5 text-navy-900">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Alma Mater</p>
                    <p className="font-semibold">{contact.address}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-6 border border-slate-200/80 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-navy-900">Official Association Account</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Monthly dues are ₦1,000 per month. After transfer, upload your receipt in your
                  Member Dashboard for verification.
                </p>
                <div className="mt-5 space-y-3 rounded-xl bg-white p-4 border border-slate-200 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bank Name</span>
                    <span className="font-semibold text-navy-900">
                      {contact.bank_name || 'First Bank of Nigeria'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Account Name</span>
                    <span className="font-semibold text-navy-900">
                      {contact.account_name || 'PSSMx Expols 2014 Alumni'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Account Number</span>
                    <span className="font-mono font-bold text-navy-900">
                      {contact.account_number || '2014000000'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="flex-1 rounded-xl bg-navy-900 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-navy-800"
                >
                  Login to Submit Receipt
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      </main>

      <PublicFooter content={content} />
    </div>
  );
}
