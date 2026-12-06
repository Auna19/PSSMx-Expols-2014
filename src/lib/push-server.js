import * as webpush from 'web-push';
import { createAdminClient } from './supabase/admin';

function configureWebPush() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:policesecondaryschool01@gmail.com';

  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

export async function sendPushToUsers({
  recipientProfileIds = null,
  excludeProfileId = null,
  title,
  body,
  url = '/dashboard',
  tag = 'pssmx-update',
}) {
  if (!configureWebPush()) {
    return { sent: 0, skipped: 'VAPID keys not configured' };
  }

  const admin = createAdminClient();
  let query = admin.from('push_subscriptions').select('id, profile_id, endpoint, p256dh, auth');

  if (Array.isArray(recipientProfileIds)) {
    if (recipientProfileIds.length === 0) return { sent: 0 };
    query = query.in('profile_id', recipientProfileIds);
  }
  if (excludeProfileId) {
    query = query.neq('profile_id', excludeProfileId);
  }

  const { data: subs, error } = await query;
  if (error || !subs?.length) {
    return { sent: 0 };
  }

  const payload = JSON.stringify({ title, body, url, tag });
  const staleIds = [];
  let sent = 0;

  const BATCH_SIZE = 30;
  for (let i = 0; i < subs.length; i += BATCH_SIZE) {
    const batch = subs.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
          sent += 1;
        } catch (err) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            staleIds.push(sub.id);
          }
        }
      })
    );
  }

  if (staleIds.length > 0) {
    await admin.from('push_subscriptions').delete().in('id', staleIds);
  }

  return { sent, cleaned: staleIds.length };
}
