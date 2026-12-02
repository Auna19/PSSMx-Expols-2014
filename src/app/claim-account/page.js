'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import PasswordInput from '@/components/ui/PasswordInput';
import BackButton from '@/components/ui/BackButton';
import { useToast } from '@/components/ui/ToastProvider';

export default function ClaimAccountPage() {
  const router = useRouter();
  const toast = useToast();
  const [identifier, setIdentifier] = useState('');
  const [matchedProfile, setMatchedProfile] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setMatchedProfile(null);

    if (!isSupabaseConfigured()) {
      setError('Supabase is not configured yet.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/lookup-imported', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.profile) {
        const msg = json.error || 'No unclaimed imported record found for that email or phone number.';
        setError(msg);
        toast.error(msg);
      } else {
        setMatchedProfile(json.profile);
        setEmail(json.profile.email || '');
        toast.info('Imported profile located. Set a password to claim it.');
      }
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleClaim = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            first_name: matchedProfile.first_name,
            last_name: matchedProfile.last_name,
          },
        },
      });

      if (signUpErr) {
        setError(signUpErr.message);
        setLoading(false);
        return;
      }

      if (signUpData?.user) {
        const { data: claimRes, error: claimErr } = await supabase.rpc('claim_imported_profile', {
          p_email: email.trim(),
          p_phone: matchedProfile.phone_number || null,
        });

        if (claimErr || !claimRes?.claimed) {
          setError(claimErr?.message || claimRes?.reason || 'Could not link imported profile.');
          setLoading(false);
          return;
        }
      }

      setSuccess(true);
      toast.success('Account claimed and activated!');
      setTimeout(() => router.push('/dashboard'), 1800);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-surface px-4 py-12">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-4">
          <BackButton href="/admin/members" label="Back to Member Management" />
        </div>
        <Link href="/" className="mb-6 flex flex-col items-center text-center">
          <img
            src="/images/logo-expols.png"
            alt="PSSMx Expols"
            className="h-14 w-14 rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200 object-contain"
          />
          <h1 className="mt-3 text-2xl font-extrabold text-navy-900">
            Claim Your Imported Profile
          </h1>
          <p className="mt-1 text-xs text-slate-500 max-w-sm">
            Link your existing 2014 Set alumni record and historical contributions from July 2026 to
            a secure login.
          </p>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {error && (
            <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-emerald-800">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h2 className="mt-2 text-base font-bold">Account Claimed Successfully!</h2>
              <p className="mt-1 text-xs">
                Your historical contributions are now linked. Redirecting to your dashboard...
              </p>
            </div>
          ) : !matchedProfile ? (
            <form onSubmit={handleLookup} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Registered Email or Phone Number
                </label>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. classmate@email.com or 08031234567"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-700"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-navy-900 py-3 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {loading ? 'Searching Records...' : 'Find My Record'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleClaim} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Imported Record Found</span>
                </div>
                <p className="mt-1 text-sm font-bold text-navy-900">
                  {matchedProfile.first_name} {matchedProfile.middle_name || ''}{' '}
                  {matchedProfile.last_name}
                </p>
                <p className="text-xs text-slate-600">
                  Cleared Historical Months: <strong>{matchedProfile.cleared_months || 0}</strong>
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Login Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-navy-700"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Create Password
                  </label>
                  <PasswordInput
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Confirm Password
                  </label>
                  <PasswordInput
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMatchedProfile(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-xl bg-navy-900 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {loading ? 'Linking Account...' : 'Claim & Activate Account'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            <Link href="/login" className="font-semibold text-navy-900 hover:underline">
              Already claimed? Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
