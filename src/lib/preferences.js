export const DEFAULT_PRIVACY_SETTINGS = {
  show_email: false,
  show_phone: true,
  show_whatsapp: true,
  show_location: true,
  show_occupation: true,
};

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  email_announcements: true,
  email_payments: true,
  in_app_chat: true,
  contribution_reminders: true,
};

export function mergePrivacySettings(raw) {
  return { ...DEFAULT_PRIVACY_SETTINGS, ...(raw || {}) };
}

export function mergeNotificationPreferences(raw) {
  return { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(raw || {}) };
}

/**
 * Determines whether a member's field should be visible in the Alumni Directory.
 * Email defaults to hidden (opt-in === true); other fields default to visible (!== false).
 */
export function shouldShowDirectoryField(privacySettings, field) {
  const priv = mergePrivacySettings(privacySettings);
  if (field === 'email') return priv.show_email === true;
  if (field === 'phone') return priv.show_phone !== false;
  if (field === 'whatsapp') return priv.show_whatsapp !== false;
  if (field === 'location') return priv.show_location !== false;
  if (field === 'occupation') return priv.show_occupation !== false;
  // Fail-closed for any unknown or unmapped PII fields
  return false;
}

/**
 * Determines whether a notification of a given kind/type should be delivered to a member
 * based on their saved notification_preferences.
 */
export function shouldDeliverNotification(notificationPrefs, kindOrType) {
  const prefs = mergeNotificationPreferences(notificationPrefs);
  const key = String(kindOrType || '').toLowerCase();

  if (key === 'announcement' || key === 'event') {
    return prefs.email_announcements !== false;
  }
  if (key === 'chat' || key === 'direct_message') {
    return prefs.in_app_chat !== false;
  }
  if (key === 'payment' || key === 'payment_approved' || key === 'payment_rejected') {
    return prefs.email_payments !== false;
  }
  if (key === 'contribution_reminder' || key === 'reminder') {
    return prefs.contribution_reminders !== false;
  }
  // Security alerts and system notices always deliver
  return true;
}
