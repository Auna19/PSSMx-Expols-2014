'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import PasswordInput from '@/components/ui/PasswordInput';
import BackButton from '@/components/ui/BackButton';
import { useToast } from '@/components/ui/ToastProvider';

export default function ResetPasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const clearFields = () => {
      setPassword('');
      setConfirm('');
      formRef.current?.reset();
    };
    clearFields();
    window.addEventListener('pageshow', clearFields);
    return () => window.removeEventListener('pageshow', clearFields);
  }, []);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (err) {
      setError(err.message);
      toast.error(err.message);
    } else {
      // Revoke all other active sessions so stolen credentials cannot survive a password reset
      await supabase.auth.signOut({ scope: 'global' }).catch(() => {});
      setDone(true);
      toast.success('Password updated! Redirecting to login...');
      setTimeout(() => window.location.assign('/login'), 1800);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-surface px-4 py-12">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-4">
          <BackButton href="/login" label="Back to Login" />
        </div>
        <h1 className="text-xl font-bold text-navy-900">Set New Password</h1>
        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {done ? (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5" />
            <span>Password updated! Redirecting to login...</span>
          </div>
        ) : (
          <form ref={formRef} onSubmit={handleUpdate} autoComplete="off" className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">New Password</label>
              <PasswordInput
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm Password</label>
              <PasswordInput
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter new password"
              />
            </div>
            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-navy-900 px-7 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60 sm:w-3/4"
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
