'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Save, Upload, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import { NIGERIAN_STATES, validateUploadFile } from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import { useToast } from '@/components/ui/ToastProvider';

export default function MyProfilePage() {
  const { profile, refreshProfile } = useProfile();
  const toast = useToast();
  const [form, setForm] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    phone_number: '',
    whatsapp_number: '',
    state_of_origin: '',
    lga: '',
    current_state: '',
    current_location: '',
    occupation: '',
    company: '',
    bio: '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (profile) {
      setForm({
        first_name: profile.first_name || '',
        middle_name: profile.middle_name || '',
        last_name: profile.last_name || '',
        phone_number: profile.phone_number || '',
        whatsapp_number: profile.whatsapp_number || '',
        state_of_origin: profile.state_of_origin || '',
        lga: profile.lga || '',
        current_state: profile.current_state || '',
        current_location: profile.current_location || '',
        occupation: profile.occupation || '',
        company: profile.company || '',
        bio: profile.bio || '',
      });
    }
  }, [profile]);

  const handleAvatarUpload = async (e) => {
    const raw = e.target.files?.[0];
    if (!raw || !profile?.user_id) return;
    const file = await compressImageIfNeeded(raw, 285);
    const check = validateUploadFile(file, 'Profile photo');
    if (!check.valid) {
      setUploadError(check.error);
      e.target.value = '';
      return;
    }
    setUploadError('');
    const supabase = createClient();
    const ext = file.name.split('.').pop();
    const path = `${profile.user_id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (error) {
      toast.error(error.message || 'Could not upload profile photo.');
      return;
    }
    const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
    const { error: profErr } = await supabase
      .from('profiles')
      .update({ avatar_url: pub.publicUrl })
      .eq('id', profile.id);
    if (profErr) {
      toast.error(profErr.message || 'Photo uploaded, but could not save to profile.');
      return;
    }
    await refreshProfile();
    toast.success('Profile photo updated.');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!profile?.id) return;
    setSaving(true);
    setSaved(false);
    const supabase = createClient();
    const { error: saveErr } = await supabase
      .from('profiles')
      .update({
        ...form,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id);
    if (saveErr) {
      setSaving(false);
      toast.error(saveErr.message || 'Could not save profile details.');
      return;
    }
    await refreshProfile();
    setSaving(false);
    setSaved(true);
    toast.success('Profile details saved.');
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">My Profile</h1>
        <p className="text-xs text-slate-500">
          Keep your contact details, current location, and occupation up to date for classmates.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-6">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.first_name}
              className="h-20 w-20 rounded-full object-cover ring-2 ring-slate-200"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-navy-900 text-white">
              <User className="h-8 w-8" />
            </div>
          )}
          <div>
            <h2 className="text-base font-bold text-navy-900">
              {profile?.first_name} {profile?.last_name}
            </h2>
            <p className="text-xs text-slate-500">{profile?.email}</p>
            <div className="mt-2 flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" />
                <span>Change Photo</span>
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
              <UploadInfoHint text="Images are automatically resized to 250 KB – 300 KB (max 300 KB). Accepted formats: JPG or PNG." />
            </div>
            {uploadError && (
              <p className="mt-1.5 text-xs font-semibold text-rose-600">{uploadError}</p>
            )}
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">First Name</label>
              <input
                type="text"
                required
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                placeholder="First name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Middle Name</label>
              <input
                type="text"
                value={form.middle_name}
                onChange={(e) => setForm({ ...form, middle_name: e.target.value })}
                placeholder="Middle name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Last Name</label>
              <input
                type="text"
                required
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                placeholder="Last name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number</label>
              <input
                type="tel"
                value={form.phone_number}
                onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                placeholder="080..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">WhatsApp Number</label>
              <input
                type="tel"
                value={form.whatsapp_number}
                onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
                placeholder="080..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">State of Origin</label>
              <select
                value={form.state_of_origin}
                onChange={(e) => setForm({ ...form, state_of_origin: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              >
                <option value="">Select State</option>
                {NIGERIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">LGA</label>
              <input
                type="text"
                value={form.lga}
                onChange={(e) => setForm({ ...form, lga: e.target.value })}
                placeholder="e.g. Chanchaga"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Current State</label>
              <select
                value={form.current_state}
                onChange={(e) => setForm({ ...form, current_state: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
              >
                <option value="">Select State</option>
                {NIGERIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Current City / Location</label>
              <input
                type="text"
                value={form.current_location}
                onChange={(e) => setForm({ ...form, current_location: e.target.value })}
                placeholder="e.g. Minna, Maitama, Ikeja"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Occupation</label>
              <input
                type="text"
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                placeholder="e.g. Civil Engineer"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Company / Organisation</label>
              <input
                type="text"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Company or organisation"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Biography</label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="Share a short bio or favourite PSS Minna memory..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {saved ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Profile updated!
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
