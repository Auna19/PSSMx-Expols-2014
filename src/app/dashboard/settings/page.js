'use client';

import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Lock, Shield } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/components/providers/ProfileProvider';
import PasswordInput from '@/components/ui/PasswordInput';
import { useToast } from '@/components/ui/ToastProvider';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_PRIVACY_SETTINGS,
  mergeNotificationPreferences,
  mergePrivacySettings,
} from '@/lib/preferences';

export default function SettingsPage() {
  const { profile, loading: profileLoading, refreshProfile } = useProfile();
  const toast = useToast();
  const [privacy, setPrivacy] = useState(DEFAULT_PRIVACY_SETTINGS);
  const [notifs, setNotifs] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!profile) return;
    setPrivacy(mergePrivacySettings(profile.privacy_settings));
    setNotifs(mergeNotificationPreferences(profile.notification_preferences));
  }, [profile]);

  const persistPreferences = async (nextPrivacy, nextNotifs, { silentSuccess = false } = {}) => {
    if (!profile?.id) return false;
    setErr('');
    setMsg('');
    setSavingPrefs(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          privacy_settings: nextPrivacy,
          notification_preferences: nextNotifs,
        })
        .eq('id', profile.id);

      if (error) {
        setErr(error.message || 'Unable to save preferences.');
        toast.error(error.message || 'Unable to save preferences.');
        setSavingPrefs(false);
        return false;
      }

      await refreshProfile();
      if (!silentSuccess) {
        setMsg('Privacy and notification preferences saved.');
      }
      toast.success('Preferences updated.');
      setSavingPrefs(false);
      return true;
    } catch (e) {
      setErr(e?.message || 'Unable to save preferences.');
      toast.error(e?.message || 'Unable to save preferences.');
      setSavingPrefs(false);
      return false;
    }
  };

  const handleTogglePrivacy = async (key, checked) => {
    const prevPrivacy = privacy;
    const nextPrivacy = { ...privacy, [key]: checked };
    setPrivacy(nextPrivacy);
    const ok = await persistPreferences(nextPrivacy, notifs, { silentSuccess: true });
    if (!ok) {
      setPrivacy(prevPrivacy);
    }
  };

  const handleToggleNotif = async (key, checked) => {
    const prevNotifs = notifs;
    const nextNotifs = { ...notifs, [key]: checked };
    setNotifs(nextNotifs);
    const ok = await persistPreferences(privacy, nextNotifs, { silentSuccess: true });
    if (!ok) {
      setNotifs(prevNotifs);
    }
  };

  const savePreferences = async () => {
    await persistPreferences(privacy, notifs);
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!currentPassword) {
      setErr('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setErr('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr('Passwords do not match.');
      return;
    }
    const supabase = createClient();
    if (profile?.email) {
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: currentPassword,
      });
      if (verifyErr) {
        setErr('Current password is incorrect.');
        return;
      }
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setErr(error.message);
    } else {
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {});
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMsg('Password updated successfully. Other active sessions have been signed out.');
      toast.success('Password updated successfully.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Account Settings</h1>
        <p className="text-xs text-slate-500">
          Manage directory privacy, notification preferences, and account password. Changes save
          automatically when toggled.
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-navy-900" />
            <h2 className="text-base font-bold text-navy-900">Alumni Directory Privacy</h2>
          </div>
          {profileLoading ? (
            <span className="text-[11px] font-medium text-slate-500">Loading...</span>
          ) : (
            savingPrefs && <span className="text-[11px] font-medium text-slate-500">Saving...</span>
          )}
        </div>
        <div className="space-y-3 text-xs">
          {[
            { key: 'show_phone', label: 'Show my Phone Number in the Alumni Directory' },
            { key: 'show_whatsapp', label: 'Show my WhatsApp Number in the Alumni Directory' },
            { key: 'show_email', label: 'Show my Email Address in the Alumni Directory' },
            { key: 'show_location', label: 'Show my Current State & City' },
            { key: 'show_occupation', label: 'Show my Occupation & Company' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 hover:bg-slate-100/80"
            >
              <span className="font-medium text-slate-700">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(privacy[item.key])}
                disabled={profileLoading || !profile?.id || savingPrefs}
                onChange={(e) => handleTogglePrivacy(item.key, e.target.checked)}
                className="h-4 w-4 shrink-0 rounded text-navy-900"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Notifications */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-gold-600" />
            <h2 className="text-base font-bold text-navy-900">Notification Preferences</h2>
          </div>
          {profileLoading ? (
            <span className="text-[11px] font-medium text-slate-500">Loading...</span>
          ) : (
            savingPrefs && <span className="text-[11px] font-medium text-slate-500">Saving...</span>
          )}
        </div>
        <div className="space-y-3 text-xs">
          {[
            { key: 'email_payments', label: 'Payment submission & approval alerts' },
            { key: 'contribution_reminders', label: 'Monthly contribution reminders' },
            { key: 'email_announcements', label: 'Community announcements & events' },
            { key: 'in_app_chat', label: 'In-app community chat notifications' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 hover:bg-slate-100/80"
            >
              <span className="font-medium text-slate-700">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(notifs[item.key])}
                disabled={profileLoading || !profile?.id || savingPrefs}
                onChange={(e) => handleToggleNotif(item.key, e.target.checked)}
                className="h-4 w-4 shrink-0 rounded text-navy-900"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={savePreferences}
          disabled={profileLoading || !profile?.id || savingPrefs}
          className="motion-btn rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
        >
          {savingPrefs ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>

      {/* Change Password */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Lock className="h-5 w-5 text-navy-900" />
          <h2 className="text-base font-bold text-navy-900">Change Password</h2>
        </div>
        <form onSubmit={handlePasswordChange} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="settings-current-password" className="mb-1 block text-xs font-semibold text-slate-700">
              Current Password
            </label>
            <PasswordInput
              id="settings-current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter your current password"
            />
          </div>
          <div>
            <label htmlFor="settings-new-password" className="mb-1 block text-xs font-semibold text-slate-700">
              New Password
            </label>
            <PasswordInput
              id="settings-new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div>
            <label htmlFor="settings-confirm-password" className="mb-1 block text-xs font-semibold text-slate-700">
              Confirm Password
            </label>
            <PasswordInput
              id="settings-confirm-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="motion-btn rounded-xl border border-navy-900 px-5 py-2 text-xs font-bold text-navy-900 hover:bg-navy-900 hover:text-white transition-colors"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
