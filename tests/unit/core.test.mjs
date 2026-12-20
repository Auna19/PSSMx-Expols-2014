import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  checkRateLimit,
  checkRateLimitAsync,
  getClientIp,
  _resetRateLimitBuckets,
} from '../../src/lib/rate-limit.js';
import {
  canUserPerform,
  validateUploadFile,
  generateContributionMonths,
  MONTHLY_DUES_AMOUNT,
  MAX_UPLOAD_SIZE_BYTES,
  NIGERIAN_STATES,
  DEFAULT_SITE_CONTENT,
} from '../../src/lib/constants.js';
import {
  formatNaira,
  formatDate,
  formatDateTime,
  formatReportPeriodLabel,
  buildContributionReportFilename,
  sanitizeSpreadsheetCell,
} from '../../src/lib/formatters.js';
import {
  mergePrivacySettings,
  mergeNotificationPreferences,
  shouldShowDirectoryField,
  shouldDeliverNotification,
} from '../../src/lib/preferences.js';
import {
  escapeHtml,
  welcomeMemberEmail,
  paymentApprovedEmail,
  paymentRejectedEmail,
  announcementEmail,
  invitationEmail,
  invitationEmailText,
  accountSetupEmail,
} from '../../src/lib/email-templates.js';
import { htmlToPlainText } from '../../src/lib/mailer.js';
import { compressImageIfNeeded } from '../../src/lib/image-compress.js';

describe('Rate Limiter (src/lib/rate-limit.js)', () => {
  beforeEach(() => {
    _resetRateLimitBuckets();
  });

  it('extracts client IP prioritizing x-vercel-forwarded-for, cf-connecting-ip, x-real-ip, then x-forwarded-for', () => {
    const reqVercel = {
      headers: new Headers({
        'x-vercel-forwarded-for': '198.51.100.42, 10.0.0.1',
        'x-forwarded-for': '127.0.0.1',
      }),
    };
    assert.equal(getClientIp(reqVercel), '198.51.100.42');

    const reqCf = {
      headers: new Headers({
        'cf-connecting-ip': '203.0.113.55',
        'x-forwarded-for': '127.0.0.1',
      }),
    };
    assert.equal(getClientIp(reqCf), '203.0.113.55');

    const req1 = { headers: new Headers({ 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }) };
    assert.equal(getClientIp(req1), '203.0.113.10');

    const req2 = { headers: new Headers({ 'x-real-ip': '198.51.100.7' }) };
    assert.equal(getClientIp(req2), '198.51.100.7');

    const req3 = { headers: new Headers() };
    assert.equal(getClientIp(req3), 'unknown');

    assert.equal(getClientIp(null), 'unknown');
  });

  it('enforces sliding-window limit, isolates keys, and returns retryAfterSeconds when exceeded', () => {
    const r1 = checkRateLimit('signup:ip1', { limit: 2, windowMs: 60_000 });
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    const r2 = checkRateLimit('signup:ip1', { limit: 2, windowMs: 60_000 });
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    const r3 = checkRateLimit('signup:ip1', { limit: 2, windowMs: 60_000 });
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
    assert.ok(r3.retryAfterSeconds >= 1);

    // Different key should still be allowed
    const other = checkRateLimit('signup:ip2', { limit: 2, windowMs: 60_000 });
    assert.equal(other.allowed, true);
    assert.equal(other.remaining, 1);
  });

  it('falls back cleanly in checkRateLimitAsync when Upstash env vars are unset', async () => {
    const r1 = await checkRateLimitAsync('async:ip1', { limit: 2, windowMs: 60_000 });
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    const r2 = await checkRateLimitAsync('async:ip1', { limit: 2, windowMs: 60_000 });
    assert.equal(r2.allowed, true);

    const r3 = await checkRateLimitAsync('async:ip1', { limit: 2, windowMs: 60_000 });
    assert.equal(r3.allowed, false);
  });
});

describe('RBAC, Constants & Upload Validation (src/lib/constants.js)', () => {
  it('grants super_admin all permissions and restricts delete_member strictly to super_admin', () => {
    assert.equal(canUserPerform('super_admin', {}, 'delete_member'), true);
    assert.equal(canUserPerform('super_admin', {}, 'set_opening_balance'), true);
    assert.equal(canUserPerform('admin', { delete_member: true }, 'delete_member'), false);
    assert.equal(canUserPerform('finance_officer', { delete_member: true }, 'delete_member'), false);
    assert.equal(canUserPerform('member', { verify_payments: true }, 'verify_payments'), false);
  });

  it('enforces admin default permissions and explicit boolean overrides', () => {
    assert.equal(canUserPerform('admin', {}, 'invite_members'), true);
    assert.equal(canUserPerform('admin', { invite_members: false }, 'invite_members'), false);
    assert.equal(canUserPerform('admin', {}, 'set_opening_balance'), false);
    assert.equal(canUserPerform('admin', { set_opening_balance: true }, 'set_opening_balance'), true);
    assert.equal(canUserPerform('admin', {}, 'add_income'), false);
    assert.equal(canUserPerform('admin', { add_income: true }, 'add_income'), true);
  });

  it('enforces finance_officer default permissions and explicit overrides', () => {
    assert.equal(canUserPerform('finance_officer', {}, 'verify_payments'), true);
    assert.equal(canUserPerform('finance_officer', {}, 'add_expense'), true);
    assert.equal(canUserPerform('finance_officer', {}, 'view_financial_reports'), true);
    assert.equal(canUserPerform('finance_officer', {}, 'suspend_member'), false);
    assert.equal(canUserPerform('finance_officer', {}, 'add_income'), false);
    assert.equal(canUserPerform('finance_officer', { add_income: true }, 'add_income'), true);
  });

  it('validates upload files accurately around the 300 KB boundary', () => {
    assert.equal(validateUploadFile(null, 'Receipt').valid, false);
    assert.equal(validateUploadFile({ size: 1024 }, 'Receipt').valid, true);
    assert.equal(validateUploadFile({ size: MAX_UPLOAD_SIZE_BYTES }, 'Receipt').valid, true);
    const over = validateUploadFile({ size: MAX_UPLOAD_SIZE_BYTES + 1 }, 'Receipt');
    assert.equal(over.valid, false);
    assert.match(over.error, /too large/i);
  });

  it('generates monthly dues schedule starting July 2026 across multiple years at 1000 NGN', () => {
    assert.equal(MONTHLY_DUES_AMOUNT, 1000);
    const m2026 = generateContributionMonths(2026, 12);
    assert.equal(m2026.length, 6);
    assert.equal(m2026[0].key, '2026-07');
    assert.equal(m2026[5].key, '2026-12');

    const m2028 = generateContributionMonths(2028, 12);
    assert.equal(m2028.length, 6 + 12 + 12);
    assert.equal(m2028[m2028.length - 1].key, '2028-12');
  });

  it('includes all 36 Nigerian states, FCT Abuja, and Diaspora option', () => {
    assert.equal(NIGERIAN_STATES.length, 38);
    assert.ok(NIGERIAN_STATES.includes('Niger'));
    assert.ok(NIGERIAN_STATES.includes('FCT Abuja'));
  });

  it('defines complete Official Bank Account fields including account_name and expols.com.ng email in DEFAULT_SITE_CONTENT', () => {
    assert.ok(DEFAULT_SITE_CONTENT.contact.bank_name);
    assert.ok(DEFAULT_SITE_CONTENT.contact.account_name);
    assert.ok(DEFAULT_SITE_CONTENT.contact.account_number);
    assert.equal(DEFAULT_SITE_CONTENT.contact.email, 'secretariat@expols.com.ng');
    assert.ok(DEFAULT_SITE_CONTENT.contact.phone);
  });
});

describe('Formatters & Report Builders (src/lib/formatters.js)', () => {
  it('formats Naira currency safely for positive, zero, null, and large values', () => {
    assert.equal(formatNaira(15000), '₦15,000');
    assert.equal(formatNaira(1250000), '₦1,250,000');
    assert.equal(formatNaira(0), '₦0');
    assert.equal(formatNaira(null), '₦0');
  });

  it('formats dates and date-times safely including invalid/empty inputs', () => {
    assert.equal(formatDate(null), 'Unspecified');
    assert.equal(formatDate(''), 'Unspecified');
    assert.equal(formatDate('not-a-date'), 'not-a-date');
    assert.ok(formatDate('2026-07-01').includes('2026'));

    assert.equal(formatDateTime(null), '');
    assert.ok(formatDateTime('2026-07-01T10:30:00Z').includes('2026'));
  });

  it('builds consistent report period labels and deterministic filenames', () => {
    assert.equal(formatReportPeriodLabel('', ''), 'All Approved Records');
    assert.ok(formatReportPeriodLabel('2026-07-01', '').startsWith('From '));
    assert.ok(formatReportPeriodLabel('', '2026-12-31').startsWith('Up to '));
    assert.equal(formatReportPeriodLabel('2026-07-01', '2026-07-31'), 'July 2026');

    assert.equal(
      buildContributionReportFilename('2026-07-01', '2026-07-31', 'xlsx'),
      'PSSMx_Contribution_Report_July_2026.xlsx'
    );
    assert.equal(
      buildContributionReportFilename('2026-07-01', '2026-11-30', 'xlsx'),
      'PSSMx_Contribution_Report_July-November_2026.xlsx'
    );
    assert.equal(
      buildContributionReportFilename('', '', 'pdf', 'Summary'),
      'PSSMx_Contribution_Report_All_Periods_Summary.pdf'
    );
  });
});

describe('Directory Privacy & Notification Preferences (src/lib/preferences.js)', () => {
  it('merges defaults and enforces Alumni Directory Privacy toggles accurately', () => {
    const defaults = mergePrivacySettings(null);
    assert.equal(defaults.show_email, false);
    assert.equal(defaults.show_phone, true);

    assert.equal(shouldShowDirectoryField({}, 'email'), false);
    assert.equal(shouldShowDirectoryField({ show_email: true }, 'email'), true);
    assert.equal(shouldShowDirectoryField({ show_phone: false }, 'phone'), false);
    assert.equal(shouldShowDirectoryField({ show_whatsapp: false }, 'whatsapp'), false);
    assert.equal(shouldShowDirectoryField({ show_location: false }, 'location'), false);
    assert.equal(shouldShowDirectoryField({ show_occupation: false }, 'occupation'), false);
    assert.equal(shouldShowDirectoryField({ show_phone: true, show_whatsapp: false }, 'whatsapp'), false);
    assert.equal(shouldShowDirectoryField({ show_phone: false, show_whatsapp: true }, 'whatsapp'), true);
    assert.equal(shouldShowDirectoryField({}, 'birthday'), false);
    assert.equal(shouldShowDirectoryField({}, 'unknown_pii_field'), false);
  });

  it('enforces Notification Preferences for announcements, chat, payments, reminders, and security alerts', () => {
    const defaults = mergeNotificationPreferences(null);
    assert.equal(defaults.in_app_chat, true);
    assert.equal(defaults.email_announcements, true);

    assert.equal(shouldDeliverNotification({ email_announcements: false }, 'announcement'), false);
    assert.equal(shouldDeliverNotification({ email_announcements: false }, 'event'), false);
    assert.equal(shouldDeliverNotification({ in_app_chat: false }, 'chat'), false);
    assert.equal(shouldDeliverNotification({ in_app_chat: false }, 'direct_message'), false);
    assert.equal(shouldDeliverNotification({ email_payments: false }, 'payment_approved'), false);
    assert.equal(shouldDeliverNotification({ email_payments: false }, 'payment_rejected'), false);
    assert.equal(shouldDeliverNotification({ email_payments: false }, 'payment'), false);
    assert.equal(shouldDeliverNotification({ contribution_reminders: false }, 'contribution_reminder'), false);
    assert.equal(shouldDeliverNotification({ contribution_reminders: false }, 'reminder'), false);
    // Security alerts must always deliver regardless of user preferences
    assert.equal(
      shouldDeliverNotification(
        { email_announcements: false, in_app_chat: false, email_payments: false, contribution_reminders: false },
        'security_alert'
      ),
      true
    );
  });
});

describe('Email Templates & Plain-Text Mailer (src/lib/email-templates.js, mailer.js)', () => {
  it('escapes HTML special characters across all template fields to prevent injection', () => {
    assert.equal(escapeHtml(`<script>"a'&b"</script>`), '&lt;script&gt;&quot;a&#39;&amp;b&quot;&lt;/script&gt;');

    const xss = '<img src=x onerror=alert(1)>';
    const inviteHtml = invitationEmail({
      firstName: xss,
      inviteUrl: 'https://expols.com.ng/register?invite=abc123',
      personalMessage: xss,
      expiresAt: '2026-12-31T00:00:00Z',
    });
    assert.ok(!inviteHtml.includes('<img src=x'));
    assert.ok(inviteHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(inviteHtml.includes('<!DOCTYPE html>'));

    const welcome = welcomeMemberEmail({ firstName: xss });
    assert.ok(!welcome.html.includes('<img src=x'));

    const approved = paymentApprovedEmail({ firstName: xss, amount: 2000, monthsLabel: '<b>Jul</b>' });
    assert.ok(!approved.html.includes('<b>Jul</b>'));

    const rejected = paymentRejectedEmail({ firstName: xss, amount: 1000, reason: xss, requiresResubmission: true });
    assert.ok(!rejected.html.includes('<img src=x'));

    const ann = announcementEmail({ title: xss, content: xss, priority: 'urgent' });
    assert.ok(!ann.html.includes('<img src=x'));

    const setup = accountSetupEmail({ firstName: xss, setupUrl: 'https://expols.com.ng/reset-password' });
    assert.ok(!setup.includes('<img src=x'));
    assert.ok(setup.includes('&lt;img src=x onerror=alert(1)&gt;'));
  });

  it('generates clean plain-text invitations and decodes HTML entities in htmlToPlainText', () => {
    const text = invitationEmailText({
      firstName: 'Sarah',
      inviteUrl: 'https://expols.com.ng/register?invite=xyz',
      personalMessage: 'Welcome home!',
      expiresAt: '2026-12-31T00:00:00Z',
    });
    assert.ok(text.includes('Dear Sarah,'));
    assert.ok(text.includes('Welcome home!'));
    assert.ok(text.includes('https://expols.com.ng/register?invite=xyz'));

    const decoded = htmlToPlainText('<p>Hello &amp; welcome &lt;Alumni&gt; &quot;2014&quot; &#39;Set&#39;</p>');
    assert.equal(decoded, 'Hello & welcome <Alumni> "2014" \'Set\'');
  });
});

describe('Client Image Compression Guards (src/lib/image-compress.js)', () => {
  it('passes through null, non-image, GIF, and already-small files safely in Node/SSR', async () => {
    assert.equal(await compressImageIfNeeded(null), null);

    const pdf = { name: 'receipt.pdf', type: 'application/pdf', size: 400_000 };
    assert.equal(await compressImageIfNeeded(pdf), pdf);

    const gif = { name: 'anim.gif', type: 'image/gif', size: 500_000 };
    assert.equal(await compressImageIfNeeded(gif), gif);

    const smallImg = { name: 'avatar.png', type: 'image/png', size: 120_000 };
    assert.equal(await compressImageIfNeeded(smallImg, 285), smallImg);
  });
});

describe('Security Controls (Formula Injection & Upload Allowlist)', () => {
  it('neutralizes CSV/Excel formula injection triggers while preserving safe numbers and text', () => {
    assert.equal(sanitizeSpreadsheetCell('=HYPERLINK("http://evil.test","click")'), `'=HYPERLINK("http://evil.test","click")`);
    assert.equal(sanitizeSpreadsheetCell("+cmd|' /C calc'!A0"), `'+cmd|' /C calc'!A0`);
    assert.equal(sanitizeSpreadsheetCell('-2+3'), `'-2+3`);
    assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A2)'), `'@SUM(A1:A2)`);
    assert.equal(sanitizeSpreadsheetCell('  =1+1'), `'  =1+1`);
    assert.equal(sanitizeSpreadsheetCell('Sarah Kwatu'), 'Sarah Kwatu');
    assert.equal(sanitizeSpreadsheetCell(1000), 1000);
    assert.equal(sanitizeSpreadsheetCell(null), '');
  });

  it('rejects dangerous SVG and HTML upload types in validateUploadFile', () => {
    assert.equal(validateUploadFile({ name: 'evil.svg', type: 'image/svg+xml', size: 1024 }).valid, false);
    assert.equal(validateUploadFile({ name: 'phish.html', type: 'text/html', size: 1024 }).valid, false);
    assert.equal(validateUploadFile({ name: 'script.js', type: 'application/javascript', size: 1024 }).valid, false);
    assert.equal(validateUploadFile({ name: 'receipt.jpg', type: 'image/jpeg', size: 102_400 }).valid, true);
  });
});
