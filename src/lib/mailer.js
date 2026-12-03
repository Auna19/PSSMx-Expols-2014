/**
 * Lightweight transactional email helper using Resend HTTP API when configured.
 * Falls back gracefully so admins always receive a copyable link if SMTP/API is not set.
 */
export async function sendTransactionalEmail({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'PSSMx Expols <noreply@pssmx-expols.org>';

  if (!apiKey) {
    return { sent: false, reason: 'RESEND_API_KEY is not configured' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { sent: false, reason: errData.message || `Email API error (${res.status})` };
    }

    const data = await res.json().catch(() => ({}));
    return { sent: true, id: data.id || null };
  } catch (err) {
    return { sent: false, reason: err.message || 'Failed to reach email provider' };
  }
}
