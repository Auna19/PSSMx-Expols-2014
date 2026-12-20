'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/ToastProvider';

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const clearFields = () => {
      setEmail('');
      setPassword('');
      setShowPassword(false);
      formRef.current?.reset();
    };
    clearFields();
    window.addEventListener('pageshow', clearFields);
    return () => window.removeEventListener('pageshow', clearFields);
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (!isSupabaseConfigured()) {
      setError('Service is temporarily unavailable. Please try again shortly.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr) {
        setError(signInErr.message);
        toast.error(signInErr.message, 'Sign In Failed');
        setLoading(false);
        return;
      }

      // Check profile status
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, account_status')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (!profile) {
        await supabase.auth.signOut();
        const msg = 'No active member profile found for this account. Please contact the Secretariat.';
        setError(msg);
        toast.error(msg);
        setLoading(false);
        return;
      } else if (profile.account_status === 'suspended') {
        await supabase.auth.signOut();
        setError('Your account has been suspended. Please contact the Secretariat.');
        setLoading(false);
        return;
      } else if (profile.account_status === 'pending') {
        await supabase.auth.signOut();
        setError('Your registration is awaiting administrator approval. You will be notified once approved.');
        setLoading(false);
        return;
      }

      setEmail('');
      setPassword('');
      formRef.current?.reset();
      toast.success('Welcome back! Redirecting to your dashboard...');
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err.message || 'An unexpected error occurred.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-surface px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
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
            className="h-16 w-16 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200 object-contain"
          />
          <h1 className="mt-4 text-2xl font-extrabold text-navy-900">Welcome Back, Expol</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in to the PSSMx Expols 2014 Set Portal
          </p>
        </Link>

        <div className="motion-scale-in rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form ref={formRef} onSubmit={handleLogin} autoComplete="off" className="space-y-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  name="pssmx_login_email"
                  autoComplete="off"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-900/10"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-navy-700 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="pssmx_login_password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-900/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-8 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-navy-800 disabled:opacity-60 sm:w-3/4"
              >
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </div>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-600">
            <p>
              New to the platform?{' '}
              <Link href="/register" className="font-bold text-navy-900 hover:underline">
                Join the Alumni
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
