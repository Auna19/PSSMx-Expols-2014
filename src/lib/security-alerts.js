import { createAdminClient } from './supabase/admin';
import { sendTransactionalEmail } from './mailer';
import { escapeHtml } from './email-templates';

const SECURITY_ALERT_EMAIL =
  process.env.SECURITY_ALERT_EMAIL || 'secretariat@expols.com.ng';

const emailThrottle = new Map();
const dbAlertThrottle = new Map();
const EMAIL_THROTTLE_MS = 5 * 60 * 1000;
const DB_ALERT_THROTTLE_MS = 60 * 1000;
const MAX_THROTTLE_ENTRIES = 500;

function isLoopbackIp(ip) {
  const clean = String(ip || '').trim().toLowerCase();
  return (
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean === '::ffff:127.0.0.1' ||
    clean === 'localhost'
  );
}

function pruneMap(map, ttlMs) {
  const now = Date.now();
  if (map.size > MAX_THROTTLE_ENTRIES) {
    for (const [k, ts] of map.entries()) {
      if (now - ts >= ttlMs) map.delete(k);
    }
    // Hard cap: evict oldest entries if still over limit
    while (map.size > MAX_THROTTLE_ENTRIES) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
  }
}

/**
 * Records a security event in audit_logs, notifies the Super Admin in-app,
 * and emails SECURITY_ALERT_EMAIL when transactional email is configured.
 */
export async function reportSecurityEvent({
  event,
  severity = 'warning', // 'info' | 'warning' | 'critical'
  ip = 'unknown',
  path = '',
  actorId = null,
  details = {},
}) {
  try {
    // Ignore local Playwright / localhost loopback test probes ONLY outside production
    if (
      process.env.NODE_ENV !== 'production' &&
      isLoopbackIp(ip) &&
      /probe|rate_limit/i.test(String(event || ''))
    ) {
      return;
    }

    // Throttle DB audit_logs + Super Admin notification writes per (event, ip) to prevent unauthenticated DB flooding
    const dbKey = `${event}:${ip}`;
    const lastDbAlert = dbAlertThrottle.get(dbKey) || 0;
    if (Date.now() - lastDbAlert < DB_ALERT_THROTTLE_MS) {
      return;
    }
    pruneMap(dbAlertThrottle, DB_ALERT_THROTTLE_MS);
    dbAlertThrottle.set(dbKey, Date.now());

    const admin = createAdminClient();
    const timestamp = new Date().toISOString();

    // 1. Persist to audit_logs
    await admin.from('audit_logs').insert({
      actor_id: actorId,
      action: `security_${event}`,
      entity_type: 'security_alert',
      details: {
        severity,
        ip,
        path,
        timestamp,
        ...details,
      },
    });

    // 2. Notify Super Admin(s) in-app so alerts are always visible in the portal
    const { data: superAdmins } = await admin
      .from('user_roles')
      .select('profile_id')
      .eq('role', 'super_admin');

    if (superAdmins?.length) {
      await admin.from('notifications').insert(
        superAdmins.map((sa) => ({
          recipient_id: sa.profile_id,
          type: 'security_alert',
          title: `Security Alert (${severity.toUpperCase()})`,
          message: `${event.replace(/_/g, ' ')} on ${path || 'platform'} from ${ip}`,
          link: '/admin',
        }))
      );
    }

    // 3. Send email alert to configured SECURITY_ALERT_EMAIL (for warning/critical, throttled)
    if (severity !== 'info') {
      const throttleKey = `${event}:${ip}`;
      const lastSent = emailThrottle.get(throttleKey) || 0;
      if (Date.now() - lastSent < EMAIL_THROTTLE_MS) {
        return;
      }
      pruneMap(emailThrottle, EMAIL_THROTTLE_MS);
      emailThrottle.set(throttleKey, Date.now());

      const plainEvent = String(event || '').replace(/_/g, ' ');
      const plainSeverity = String(severity || 'warning').toUpperCase();
      const safeEvent = escapeHtml(plainEvent);
      const safeSeverity = escapeHtml(plainSeverity);
      const safePath = escapeHtml(path || 'N/A');
      const safeIp = escapeHtml(ip);
      const safeDetails = escapeHtml(JSON.stringify(details, null, 2));

      const html = `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;border:1px solid #E2E8F0;background:#FFFFFF;">
          <div style="background:#0F2342;padding:20px 24px;color:#FFFFFF;">
            <p style="margin:0;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#E5B249;">
              PSSMx Expols Security Monitor
            </p>
            <h2 style="margin:6px 0 0;font-size:18px;">Security Alert: ${safeEvent}</h2>
          </div>
          <div style="padding:24px;font-size:13px;line-height:20px;color:#334155;">
            <p><strong>Severity:</strong> ${safeSeverity}</p>
            <p><strong>Route / Path:</strong> ${safePath}</p>
            <p><strong>Source IP:</strong> ${safeIp}</p>
            <p><strong>Timestamp:</strong> ${escapeHtml(timestamp)}</p>
            <p><strong>Details:</strong></p>
            <pre style="background:#F8FAFC;padding:12px;border:1px solid #E2E8F0;overflow:auto;font-size:12px;">${safeDetails}</pre>
          </div>
        </div>
      `;
      await sendTransactionalEmail({
        to: SECURITY_ALERT_EMAIL,
        subject: `[PSSMx Security ${plainSeverity}] ${plainEvent}`,
        html,
      });
    }
  } catch {
    // Never throw from security telemetry so primary request handling stays resilient
  }
}
