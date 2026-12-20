import crypto from 'crypto';

export function htmlToPlainText(html = '') {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h1|h2|h3|h4|li)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&bull;/gi, '•')
    .replace(/&mdash;/gi, '—')
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&copy;/gi, '©')
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Lightweight transactional email helper using Resend HTTP API when configured.
 * Sends multipart HTML + plain-text with clean headers for strong inbox placement.
 */
export async function sendTransactionalEmail({ to, subject, html, text, replyTo }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'PSSMx Expols <secretariat@expols.com.ng>';
  const resolvedReplyTo = replyTo || process.env.EMAIL_REPLY_TO || 'secretariat@expols.com.ng';

  if (!apiKey) {
    return { sent: false, reason: 'RESEND_API_KEY is not configured' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: resolvedReplyTo,
        subject,
        html,
        text: text || htmlToPlainText(html),
        headers: {
          'X-Entity-Ref-ID': crypto.randomUUID(),
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { sent: false, reason: errData.message || `Email API error (${res.status})` };
    }

    const data = await res.json().catch(() => ({}));
    return { sent: true, id: data.id || null };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { sent: false, reason: 'Email provider timed out after 6 seconds' };
    }
    return { sent: false, reason: err.message || 'Failed to reach email provider' };
  } finally {
    clearTimeout(timeout);
  }
}
