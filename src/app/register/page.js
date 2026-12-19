'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle2, MailCheck, Upload, UserPlus } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { NIGERIAN_STATES, validateUploadFile } from '@/lib/constants';
import { compressImageIfNeeded } from '@/lib/image-compress';
import UploadInfoHint from '@/components/ui/UploadInfoHint';
import PasswordInput from '@/components/ui/PasswordInput';
import { useToast } from '@/components/ui/ToastProvider';

const INITIAL_FORM = {
  first_name: '',
  middle_name: '',
  last_name: '',
  email: '',
  phone_number: '',
  whatsapp_number: '',
  gender: 'Male',
  date_of_birth: '',
  graduation_set: '2014',
  state_of_origin: '',
  lga: '',
  current_state: '',
  current_location: '',
  occupation: '',
  company: '',
  password: '',
  confirm_password: '',
};

export default function RegisterPage() {
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [inviteValid, setInviteValid] = useState(false);
  const [inviteStatusMsg, setInviteStatusMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('invite');

    const resetBlankForm = () => {
      if (!token) {
        setForm({ ...INITIAL_FORM });
        setAvatarFile(null);
        setAvatarPreview('');
        formRef.current?.reset();
      }
    };
    resetBlankForm();
    window.addEventListener('pageshow', resetBlankForm);

    if (!token) {
      return () => window.removeEventListener('pageshow', resetBlankForm);
    }
    setInviteToken(token);
    fetch(`/api/auth/validate-invitation?token=${encodeURIComponent(token)}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ok && data.valid) {
          setInviteValid(true);
          setInviteStatusMsg(`Invitation verified for ${data.email}`);
          setForm((prev) => ({
            ...prev,
            email: data.email || prev.email,
            first_name: data.first_name || prev.first_name,
            last_name: data.last_name || prev.last_name,
          }));
        } else {
          setInviteValid(false);
          setError(data.error || 'This invitation link is invalid or has expired.');
        }
      })
      .catch(() => {
        setError('Unable to verify invitation link.');
      });

    return () => window.removeEventListener('pageshow', resetBlankForm);
  }, []);

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleFileChange = async (e) => {
    const raw = e.target.files?.[0];
    if (!raw) return;
    const file = await compressImageIfNeeded(raw, 285);
    const check = validateUploadFile(file, 'Profile photograph');
    if (!check.valid) {
      setError(check.error);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      e.target.value = '';
      return;
    }
    setError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!isSupabaseConfigured()) {
      setError('Supabase is not configured yet. Please add your credentials to .env.local.');
      return;
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      const signupRes = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: form.first_name,
          middle_name: form.middle_name,
          last_name: form.last_name,
          email: form.email,
          phone_number: form.phone_number,
          whatsapp_number: form.whatsapp_number,
          gender: form.gender,
          date_of_birth: form.date_of_birth,
          state_of_origin: form.state_of_origin,
          lga: form.lga,
          current_state: form.current_state,
          current_location: form.current_location,
          occupation: form.occupation,
          company: form.company,
          password: form.password,
          invite_token: inviteValid ? inviteToken : undefined,
        }),
      });

      const signupJson = await signupRes.json();
      if (!signupRes.ok) {
        setError(signupJson.error || 'Could not complete sign up.');
        toast.error(signupJson.error || 'Could not complete sign up.');
        setLoading(false);
        return;
      }

      if (signupJson.requires_approval) {
        const msg = avatarFile
          ? 'Sign up submitted! An administrator will review and approve your membership shortly. You can upload your profile photo from My Profile once approved.'
          : 'Sign up submitted! An administrator will review and approve your membership shortly.';
        setForm({ ...INITIAL_FORM });
        setAvatarFile(null);
        setAvatarPreview('');
        formRef.current?.reset();
        setSuccessMsg(msg);
        toast.success(msg);
      } else {
        const { error: loginErr } = await supabase.auth.signInWithPassword({
          email: form.email.trim().toLowerCase(),
          password: form.password,
        });

        if (!loginErr && avatarFile && signupJson.user_id) {
          const ext = avatarFile.name.split('.').pop();
          const path = `${signupJson.user_id}/${Date.now()}.${ext}`;
          const { error: uploadErr } = await supabase.storage
            .from('avatars')
            .upload(path, avatarFile, { upsert: true });
          if (!uploadErr) {
            const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
            if (pub?.publicUrl) {
              await supabase
                .from('profiles')
                .update({ avatar_url: pub.publicUrl })
                .eq('id', signupJson.profile_id);
            }
          }
        }

        setForm({ ...INITIAL_FORM });
        setAvatarFile(null);
        setAvatarPreview('');
        formRef.current?.reset();
        setSuccessMsg('Welcome to PSSMx Expols! Redirecting to your dashboard...');
        toast.success('Account created! Welcome to PSSMx Expols.');
        setTimeout(() => router.push('/dashboard'), 1200);
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-surface px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-navy-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>
        <Link href="/" className="mb-8 flex flex-col items-center text-center">
          <img
            src="/images/logo-expols.png"
            alt="PSSMx Expols"
            className="h-14 w-14 rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200 object-contain"
          />
          <h1 className="mt-3 text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Join PSSMx Expols (2014 Set)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Police Secondary School, Minna • Official Alumni Registration
          </p>
        </Link>

        <div className="motion-scale-in rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          {error && (
            <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p>{error}</p>
                {error.includes('Claim Account') && (
                  <Link href="/claim-account" className="mt-1 inline-block font-bold underline">
                    Go to Claim Account →
                  </Link>
                )}
              </div>
            </div>
          )}

          {successMsg ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center text-emerald-800">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h2 className="mt-3 text-lg font-bold">Registration Complete</h2>
              <p className="mt-1 text-sm">{successMsg}</p>
            </div>
          ) : (
            <form ref={formRef} onSubmit={handleSubmit} autoComplete="off" className="space-y-8">
              {/* Profile Photo */}
              <div className="flex flex-col items-center gap-4 border-b border-slate-100 pb-6 sm:flex-row">
                <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-slate-200 bg-slate-100 flex items-center justify-center">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Preview" className="h-full w-full object-cover" />
                  ) : (
                    <UserPlus className="h-8 w-8 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100">
                    <Upload className="h-4 w-4" />
                    <span>Upload Profile Photograph</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <UploadInfoHint text="Images are automatically resized to 250 KB – 300 KB (max 300 KB). Accepted formats: JPG or PNG." />
                </div>
              </div>

              {/* Section 1: Personal Details */}
              <div>
                <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-navy-900">
                  1. Personal Details
                </h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      First Name *
                    </label>
                    <input
                      type="text"
                      name="pssmx_reg_first"
                      autoComplete="off"
                      required
                      value={form.first_name}
                      onChange={(e) => updateField('first_name', e.target.value)}
                      placeholder="e.g. Sarah"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Middle Name
                    </label>
                    <input
                      type="text"
                      name="pssmx_reg_middle"
                      autoComplete="off"
                      value={form.middle_name}
                      onChange={(e) => updateField('middle_name', e.target.value)}
                      placeholder="e.g. Tyabo"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Last Name *
                    </label>
                    <input
                      type="text"
                      name="pssmx_reg_last"
                      autoComplete="off"
                      required
                      value={form.last_name}
                      onChange={(e) => updateField('last_name', e.target.value)}
                      placeholder="e.g. Kamaye"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      name="pssmx_reg_email"
                      autoComplete="off"
                      required
                      readOnly={inviteValid}
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="you@example.com"
                      className={`w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700 ${
                        inviteValid ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    />
                    {inviteValid && inviteStatusMsg && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <MailCheck className="h-3.5 w-3.5" />
                        <span>{inviteStatusMsg}</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      name="pssmx_reg_phone"
                      autoComplete="off"
                      required
                      value={form.phone_number}
                      onChange={(e) => updateField('phone_number', e.target.value)}
                      placeholder="080..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      name="pssmx_reg_whatsapp"
                      autoComplete="off"
                      value={form.whatsapp_number}
                      onChange={(e) => updateField('whatsapp_number', e.target.value)}
                      placeholder="080..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Gender *
                    </label>
                    <select
                      value={form.gender}
                      onChange={(e) => updateField('gender', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={form.date_of_birth}
                      onChange={(e) => updateField('date_of_birth', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Alumni Details */}
              <div className="border-t border-slate-100 pt-6">
                <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-navy-900">
                  2. Alumni &amp; Location Details
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Graduation Set
                    </label>
                    <input
                      type="text"
                      value="2014"
                      readOnly
                      className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-navy-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      State of Origin *
                    </label>
                    <select
                      required
                      value={form.state_of_origin}
                      onChange={(e) => updateField('state_of_origin', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    >
                      <option value="">Select State</option>
                      {NIGERIAN_STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Local Government Area (LGA) *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.lga}
                      onChange={(e) => updateField('lga', e.target.value)}
                      placeholder="e.g. Chanchaga"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Current State of Residence *
                    </label>
                    <select
                      required
                      value={form.current_state}
                      onChange={(e) => updateField('current_state', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    >
                      <option value="">Select State</option>
                      {NIGERIAN_STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Current City or Location
                    </label>
                    <input
                      type="text"
                      value={form.current_location}
                      onChange={(e) => updateField('current_location', e.target.value)}
                      placeholder="e.g. Minna, Maitama, Ikeja"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Occupation
                    </label>
                    <input
                      type="text"
                      value={form.occupation}
                      onChange={(e) => updateField('occupation', e.target.value)}
                      placeholder="e.g. Civil Engineer, Doctor"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Company or Organisation
                    </label>
                    <input
                      type="text"
                      value={form.company}
                      onChange={(e) => updateField('company', e.target.value)}
                      placeholder="e.g. Federal Ministry of Works"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-700"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Account Security */}
              <div className="border-t border-slate-100 pt-6">
                <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-navy-900">
                  3. Account Security
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Password *
                    </label>
                    <PasswordInput
                      required
                      value={form.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      placeholder="Minimum 8 characters"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Confirm Password *
                    </label>
                    <PasswordInput
                      required
                      value={form.confirm_password}
                      onChange={(e) => updateField('confirm_password', e.target.value)}
                      placeholder="Re-enter your password"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="motion-btn inline-flex w-full items-center justify-center rounded-xl bg-navy-900 px-10 py-3 text-sm font-bold text-white shadow-sm hover:bg-navy-800 disabled:opacity-60 sm:w-80"
                >
                  {loading ? 'Creating Account...' : 'Sign Up'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            Already registered?{' '}
            <Link href="/login" className="font-bold text-navy-900 hover:underline">
              Sign in here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
