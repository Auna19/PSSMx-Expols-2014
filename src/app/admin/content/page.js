'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { DEFAULT_SITE_CONTENT } from '@/lib/constants';
import { useProfile } from '@/components/providers/ProfileProvider';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminContentPage() {
  const { profile } = useProfile();
  const toast = useToast();
  const [content, setContent] = useState(DEFAULT_SITE_CONTENT);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase.from('site_settings').select('key, value');
      if (data?.length) {
        const merged = { ...DEFAULT_SITE_CONTENT };
        for (const row of data) {
          if (row.key && row.value) merged[row.key] = { ...merged[row.key], ...row.value };
        }
        setContent(merged);
      }
    };
    load();
  }, []);

  const updateSection = (section, field, value) => {
    setContent((prev) => ({
      ...prev,
      [section]: { ...prev[section], [field]: value },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);

    try {
      for (const key of ['general', 'hero', 'about', 'contact', 'footer']) {
        const res = await fetch('/api/admin/content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value: content[key] }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || `Failed to save ${key} settings.`);
        }
      }

      setSaved(true);
      toast.success('Website content & settings saved.');
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      toast.error(err.message || 'Could not save website settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Website Content &amp; Settings</h1>
        <p className="text-xs text-slate-500">
          Update Landing Page headlines, About Us, Mission &amp; Vision, Contact details, and
          Registration Mode without touching code.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Registration & General */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-navy-900">
            Registration &amp; Association Settings
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                New Member Registration Mode
              </label>
              <select
                value={content.general.registration_mode}
                onChange={(e) => updateSection('general', 'registration_mode', e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              >
                <option value="open">Open Registration (Instant Access)</option>
                <option value="approval_required">Require Administrator Approval</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Motto</label>
              <input
                type="text"
                value={content.general.motto}
                onChange={(e) => updateSection('general', 'motto', e.target.value)}
                placeholder="e.g. Courage and Perseverance"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        {/* Hero Section */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-navy-900">
            Landing Page Hero
          </h2>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Headline</label>
            <input
              type="text"
              value={content.hero.headline}
              onChange={(e) => updateSection('hero', 'headline', e.target.value)}
              placeholder="e.g. One School. One Set. A Lifetime of Brotherhood."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Supporting Text</label>
            <textarea
              rows={3}
              value={content.hero.subheadline}
              onChange={(e) => updateSection('hero', 'subheadline', e.target.value)}
              placeholder="Enter supporting hero description..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            />
          </div>
        </div>

        {/* About Us */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-navy-900">
            About Us, Mission &amp; Vision
          </h2>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Our Story</label>
            <textarea
              rows={3}
              value={content.about.story}
              onChange={(e) => updateSection('about', 'story', e.target.value)}
              placeholder="Share the story of the 2014 Set..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Our Mission</label>
              <textarea
                rows={3}
                value={content.about.mission}
                onChange={(e) => updateSection('about', 'mission', e.target.value)}
                placeholder="Enter association mission statement..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Our Vision</label>
              <textarea
                rows={3}
                value={content.about.vision}
                onChange={(e) => updateSection('about', 'vision', e.target.value)}
                placeholder="Enter association vision statement..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        {/* Contact & Bank Details */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-navy-900">
            Contact &amp; Official Bank Account
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                value={content.contact.email}
                onChange={(e) => updateSection('contact', 'email', e.target.value)}
                placeholder="secretariat@expols.com.ng"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
              <input
                type="text"
                value={content.contact.phone}
                onChange={(e) => updateSection('contact', 'phone', e.target.value)}
                placeholder="+234 800 000 2014"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-bank-name" className="mb-1 block text-xs font-semibold text-slate-700">
                Bank Name
              </label>
              <input
                id="contact-bank-name"
                type="text"
                value={content.contact.bank_name || ''}
                onChange={(e) => updateSection('contact', 'bank_name', e.target.value)}
                placeholder="e.g. First Bank of Nigeria"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy-700"
              />
            </div>
            <div>
              <label htmlFor="contact-account-name" className="mb-1 block text-xs font-semibold text-slate-700">
                Account Name
              </label>
              <input
                id="contact-account-name"
                type="text"
                value={content.contact.account_name || ''}
                onChange={(e) => updateSection('contact', 'account_name', e.target.value)}
                placeholder="e.g. PSSMx Expols 2014 Alumni Association"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="contact-account-number" className="mb-1 block text-xs font-semibold text-slate-700">
                Account Number
              </label>
              <input
                id="contact-account-number"
                type="text"
                value={content.contact.account_number || ''}
                onChange={(e) => updateSection('contact', 'account_number', e.target.value)}
                placeholder="10-digit NUBAN account number"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-navy-700"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          {saved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Website content saved!
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-6 py-3 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save All Website Content'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
