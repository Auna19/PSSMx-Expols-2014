function wrapEmailLayout({ heading, bodyHtml }) {
  return `
  <div style="background-color:#F8FAFC;padding:32px 16px;font-family:'Inter',Arial,sans-serif;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
      <div style="background:#0F2342;padding:24px 28px;text-align:center;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#E5B249;">
          PSSMx Expols • PSS Minna 2014 Set
        </p>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;color:#FFFFFF;">${heading}</h1>
      </div>
      <div style="padding:28px;font-size:14px;line-height:1.6;color:#334155;">
        ${bodyHtml}
      </div>
      <div style="background:#F1F5F9;padding:16px 28px;text-align:center;font-size:11px;color:#64748B;">
        One School. One Set. A Lifetime of Brotherhood. • © 2026 PSSMx Expols
      </div>
    </div>
  </div>`;
}

export function welcomeMemberEmail({ firstName }) {
  return {
    subject: 'Welcome to PSSMx Expols (PSS Minna 2014 Set)',
    html: wrapEmailLayout({
      heading: 'Welcome to the Alumni Portal',
      bodyHtml: `
        <p>Hello <strong>${firstName || 'Expol'}</strong>,</p>
        <p>Your PSSMx Expols alumni account is now active. You can now view your monthly dues tracker, check the transparent association ledger, connect in the Alumni Directory, and join the community chat.</p>
      `,
    }),
  };
}

export function paymentApprovedEmail({ firstName, amount, monthsLabel }) {
  return {
    subject: 'Contribution Approved — PSSMx Expols',
    html: wrapEmailLayout({
      heading: 'Payment Approved',
      bodyHtml: `
        <p>Hello <strong>${firstName || 'Expol'}</strong>,</p>
        <p>Your contribution of <strong>₦${Number(amount || 0).toLocaleString('en-NG')}</strong> covering <strong>${monthsLabel}</strong> has been verified and approved.</p>
        <p>Your monthly contribution tracker and the association's financial ledger have been updated accordingly.</p>
      `,
    }),
  };
}

export function paymentRejectedEmail({ firstName, amount, reason, requiresResubmission }) {
  return {
    subject: requiresResubmission
      ? 'Action Required: Resubmit Payment Evidence — PSSMx Expols'
      : 'Payment Submission Rejected — PSSMx Expols',
    html: wrapEmailLayout({
      heading: requiresResubmission ? 'Resubmission Requested' : 'Payment Rejected',
      bodyHtml: `
        <p>Hello <strong>${firstName || 'Expol'}</strong>,</p>
        <p>Your payment submission of <strong>₦${Number(amount || 0).toLocaleString('en-NG')}</strong> could not be approved.</p>
        <p><strong>Reason:</strong> ${reason || 'No reason provided.'}</p>
        <p>Please sign in to your Member Dashboard to review and submit updated evidence if needed.</p>
      `,
    }),
  };
}

export function announcementEmail({ title, content, priority = 'normal' }) {
  return {
    subject: `[PSSMx Expols] ${priority === 'urgent' ? 'URGENT: ' : ''}${title}`,
    html: wrapEmailLayout({
      heading: title,
      bodyHtml: `<p style="white-space:pre-line;">${content}</p>`,
    }),
  };
}
