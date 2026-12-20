'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import BackButton from '@/components/ui/BackButton';
import { useToast } from '@/components/ui/ToastProvider';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const formRef = useRef(null);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const clearFields = () => {
      setEmail('');
      formRef.current?.reset();
    };
    clearFields();
    window.addEventListener('pageshow', clearFields);
    return () => window.removeEventListener('pageshow', clearFields);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isSupabaseConfigured()) {
      setError('Supabase is not configured.');
      return;
    }

    setLoading(true);
    const supabase = createClient();
    await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });

    setLoading(false);
    // Always display a uniform message to prevent account/email enumeration
    setSent(true);
    toast.success('If an account exists for that email, a password recovery link has been sent.');
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-surface px-4 py-12">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-4">
          <BackButton href="/login" label="Back to Login" />
        </div>
        <h1 className="text-xl font-bold text-navy-900">Reset Your Password</h1>
        <p className="mt-1 text-xs text-slate-500">
          Enter your registered email address and we will send you a password recovery link.
        </p>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {sent ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-5 w-5" />
              <span>Recovery Link Sent</span>
            </div>
            <p className="mt-1 text-xs">
              Please check your email inbox for instructions to reset your password.
            </p>
          </div>
        ) : (
          <form ref={formRef} onSubmit={handleSubmit} autoComplete="off" className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  autoComplete="off"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-navy-700"
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-navy-900 px-7 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60 sm:w-3/4"
              >
                {loading ? 'Sending...' : 'Send Recovery Link'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
