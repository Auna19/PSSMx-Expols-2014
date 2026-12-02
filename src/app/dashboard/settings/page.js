'use client';

import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Lock, Shield } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import PasswordInput from '@/components/ui/PasswordInput';
import { useToast } from '@/components/ui/ToastProvider';

export default function SettingsPage() {
  const { profile, refreshProfile } = useProfile();
  const toast = useToast();
  const [privacy, setPrivacy] = useState({
    show_email: false,
    show_phone: true,
    show_whatsapp: true,
    show_location: true,
    show_occupation: true,
  });
  const [notifs, setNotifs] = useState({
    email_announcements: true,
    email_payments: true,
    in_app_chat: true,
    contribution_reminders: true,
  });
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (profile?.privacy_settings) setPrivacy({ ...privacy, ...profile.privacy_settings });
    if (profile?.notification_preferences) setNotifs({ ...notifs, ...profile.notification_preferences });
  }, [profile]);

  const savePreferences = async () => {
    if (!profile?.id) return;
    setMsg('');
    const supabase = createClient();
    await supabase
      .from('profiles')
      .update({
        privacy_settings: privacy,
        notification_preferences: notifs,
      })
      .eq('id', profile.id);
    await refreshProfile();
    setMsg('Privacy and notification preferences saved.');
    toast.success('Privacy and notification preferences saved.');
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (newPassword.length < 6) {
      setErr('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr('Passwords do not match.');
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setErr(error.message);
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setMsg('Password updated successfully.');
      toast.success('Password updated successfully.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Account Settings</h1>
        <p className="text-xs text-slate-500">
          Manage directory privacy, notification preferences, and account password.
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700">
          {err}
        </div>
      )}

      {/* Privacy */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-navy-900" />
          <h2 className="text-base font-bold text-navy-900">Alumni Directory Privacy</h2>
        </div>
        <div className="space-y-3 text-xs">
          {[
            { key: 'show_phone', label: 'Show my Phone Number in the Alumni Directory' },
            { key: 'show_whatsapp', label: 'Show my WhatsApp Number in the Alumni Directory' },
            { key: 'show_email', label: 'Show my Email Address in the Alumni Directory' },
            { key: 'show_location', label: 'Show my Current State & City' },
            { key: 'show_occupation', label: 'Show my Occupation & Company' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
              <span className="font-medium text-slate-700">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(privacy[item.key])}
                onChange={(e) => setPrivacy({ ...privacy, [item.key]: e.target.checked })}
                className="h-4 w-4 rounded text-navy-900"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Notifications */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-gold-600" />
          <h2 className="text-base font-bold text-navy-900">Notification Preferences</h2>
        </div>
        <div className="space-y-3 text-xs">
          {[
            { key: 'email_payments', label: 'Payment submission & approval alerts' },
            { key: 'contribution_reminders', label: 'Monthly contribution reminders' },
            { key: 'email_announcements', label: 'Community announcements & events' },
            { key: 'in_app_chat', label: 'In-app community chat notifications' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
              <span className="font-medium text-slate-700">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(notifs[item.key])}
                onChange={(e) => setNotifs({ ...notifs, [item.key]: e.target.checked })}
                className="h-4 w-4 rounded text-navy-900"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={savePreferences}
          className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
        >
          Save Preferences
        </button>
      </div>

      {/* Change Password */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Lock className="h-5 w-5 text-navy-900" />
          <h2 className="text-base font-bold text-navy-900">Change Password</h2>
        </div>
        <form onSubmit={handlePasswordChange} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">New Password</label>
            <PasswordInput
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm Password</label>
            <PasswordInput
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-xl border border-navy-900 px-5 py-2 text-xs font-bold text-navy-900 hover:bg-navy-900 hover:text-white transition-colors"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
