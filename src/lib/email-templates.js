function wrapEmailLayout({ heading, bodyHtml }) {
  return `
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#F8FAFC" style="background-color:#F8FAFC;padding:32px 12px;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" border="0" cellspacing="0" cellpadding="0" bgcolor="#FFFFFF" style="width:100%;max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;">
          <tr>
            <td align="center" bgcolor="#0F2342" style="background-color:#0F2342;padding:24px 28px;">
              <p style="margin:0;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#E5B249;">
                PSSMx Expols &bull; PSS Minna 2014 Set
              </p>
              <h1 style="margin:6px 0 0;font-size:20px;font-weight:bold;color:#FFFFFF;">${heading}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:22px;color:#334155;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td align="center" bgcolor="#F1F5F9" style="background-color:#F1F5F9;padding:16px 28px;font-size:11px;color:#64748B;">
              One School. One Set. A Lifetime of Brotherhood. &bull; &copy; 2026 PSSMx Expols
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;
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


export function invitationEmail({ firstName, inviteUrl, personalMessage, expiresAt }) {
  const greeting = firstName ? `Dear ${firstName},` : 'Dear Classmate,';
  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'in 7 days';
  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;color:#0F2342;">${greeting}</p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;">
      You have been invited by the association leadership to join the official
      <strong>PSSMx Expols (Police Secondary School Minna — 2014 Set)</strong> alumni platform.
    </p>
    ${
      personalMessage
        ? `<div style="margin:14px 0;padding:12px 14px;background:#F8FAFC;border-left:3px solid #D49B28;border-radius:6px;font-size:13px;color:#334155;">
             "${personalMessage}"
           </div>`
        : ''
    }
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;">
      Click the button below to complete your registration. This secure invitation link is valid for one-time use and expires on <strong>${expiryText}</strong>.
    </p>
  `;
  return wrapEmailLayout({
    title: 'You Are Invited to PSSMx Expols',
    preheader: 'Complete your PSSMx Expols 2014 Set alumni registration.',
    bodyHtml,
    ctaLabel: 'Accept Invitation & Register',
    ctaUrl: inviteUrl,
  });
}

export function accountSetupEmail({ firstName, setupUrl }) {
  const greeting = firstName ? `Dear ${firstName},` : 'Dear Member,';
  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;color:#0F2342;">${greeting}</p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;">
      An administrator has created your member account on the <strong>PSSMx Expols (2014 Set)</strong> alumni platform.
    </p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;">
      To protect your privacy, please use the secure link below to set your own password and sign in.
    </p>
  `;
  return wrapEmailLayout({
    title: 'Set Up Your PSSMx Expols Password',
    preheader: 'Set your password to access your PSSMx Expols alumni account.',
    bodyHtml,
    ctaLabel: 'Set Your Password',
    ctaUrl: setupUrl,
  });
}
