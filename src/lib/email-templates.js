export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailLayout({ heading, bodyHtml }) {
  const safeHeading = escapeHtml(heading);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#F8FAFC" style="background-color:#F8FAFC;padding:32px 12px;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" border="0" cellspacing="0" cellpadding="0" bgcolor="#FFFFFF" style="width:100%;max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
          <tr>
            <td align="center" bgcolor="#0F2342" style="background-color:#0F2342;padding:24px 28px;">
              <p style="margin:0;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#E5B249;">
                PSSMx Expols &bull; PSS Minna 2014 Set
              </p>
              <h1 style="margin:6px 0 0;font-size:20px;font-weight:bold;color:#FFFFFF;">${safeHeading}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:22px;color:#334155;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td align="center" bgcolor="#F1F5F9" style="background-color:#F1F5F9;padding:16px 28px;font-size:11px;line-height:17px;color:#64748B;">
              <p style="margin:0 0 4px;">Sent by the PSSMx Expols (Police Secondary School, Minna &mdash; 2014 Set) Alumni Secretariat.</p>
              <p style="margin:0;">One School. One Set. A Lifetime of Brotherhood. &bull; <a href="https://expols.com.ng" style="color:#1E4278;text-decoration:none;">expols.com.ng</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function welcomeMemberEmail({ firstName }) {
  const safeName = escapeHtml(firstName || 'Expol');
  return {
    subject: 'Welcome to PSSMx Expols (PSS Minna 2014 Set)',
    html: wrapEmailLayout({
      heading: 'Welcome to the Alumni Portal',
      bodyHtml: `
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your PSSMx Expols alumni account is now active. You can now view your monthly dues tracker, check the transparent association ledger, connect in the Alumni Directory, and join the community chat.</p>
      `,
    }),
  };
}

export function paymentApprovedEmail({ firstName, amount, monthsLabel }) {
  const safeName = escapeHtml(firstName || 'Expol');
  const safeMonths = escapeHtml(monthsLabel || '');
  return {
    subject: 'Contribution Approved — PSSMx Expols',
    html: wrapEmailLayout({
      heading: 'Payment Approved',
      bodyHtml: `
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your contribution of <strong>₦${Number(amount || 0).toLocaleString('en-NG')}</strong> covering <strong>${safeMonths}</strong> has been verified and approved.</p>
        <p>Your monthly contribution tracker and the association's financial ledger have been updated accordingly.</p>
      `,
    }),
  };
}

export function paymentRejectedEmail({ firstName, amount, reason, requiresResubmission }) {
  const safeName = escapeHtml(firstName || 'Expol');
  const safeReason = escapeHtml(reason || 'No reason provided.');
  return {
    subject: requiresResubmission
      ? 'Action Required: Resubmit Payment Evidence — PSSMx Expols'
      : 'Payment Submission Rejected — PSSMx Expols',
    html: wrapEmailLayout({
      heading: requiresResubmission ? 'Resubmission Requested' : 'Payment Rejected',
      bodyHtml: `
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your payment submission of <strong>₦${Number(amount || 0).toLocaleString('en-NG')}</strong> could not be approved.</p>
        <p><strong>Reason:</strong> ${safeReason}</p>
        <p>Please sign in to your Member Dashboard to review and submit updated evidence if needed.</p>
      `,
    }),
  };
}

export function announcementEmail({ title, content, priority = 'normal' }) {
  const safeContent = escapeHtml(content || '');
  return {
    subject: `[PSSMx Expols] ${priority === 'urgent' ? 'URGENT: ' : ''}${String(title || '')}`,
    html: wrapEmailLayout({
      heading: title || 'Alumni Announcement',
      bodyHtml: `<p style="white-space:pre-line;">${safeContent}</p>`,
    }),
  };
}

export function invitationEmail({ firstName, inviteUrl, personalMessage, expiresAt }) {
  const greeting = firstName ? `Dear ${escapeHtml(firstName)},` : 'Dear Classmate,';
  const expiryText = escapeHtml(
    expiresAt
      ? new Date(expiresAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })
      : 'in 7 days'
  );
  const safeMessage = personalMessage ? escapeHtml(personalMessage) : '';
  const safeUrl = escapeHtml(inviteUrl || '');
  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;color:#0F2342;">${greeting}</p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:22px;color:#475569;">
      You have been invited by the association leadership to join the official
      <strong>PSSMx Expols (Police Secondary School Minna &mdash; 2014 Set)</strong> alumni platform.
    </p>
    ${
      safeMessage
        ? `<div style="margin:14px 0;padding:14px 16px;background:#F8FAFC;border-left:3px solid #D49B28;font-size:13px;line-height:21px;color:#334155;white-space:pre-line;">${safeMessage}</div>`
        : ''
    }
    <p style="margin:0 0 18px 0;font-size:14px;line-height:22px;color:#475569;">
      Click the button below to complete your registration. This secure invitation link is valid for one-time use and expires on <strong>${expiryText}</strong>.
    </p>
    <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin:24px auto;">
      <tr>
        <td align="center" bgcolor="#0F2342" style="background-color:#0F2342;border-radius:8px;">
          <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;color:#FFFFFF;text-decoration:none;">
            Accept Invitation &amp; Register
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:16px 0 6px;font-size:12px;line-height:18px;color:#64748B;">
      If the button above does not work, copy and paste this link into your browser:
    </p>
    <p style="margin:0;font-size:12px;line-height:18px;word-break:break-all;color:#1E4278;">
      ${safeUrl}
    </p>
  `;
  return wrapEmailLayout({
    heading: 'You Are Invited to PSSMx Expols',
    bodyHtml,
  });
}

export function invitationEmailText({ firstName, inviteUrl, personalMessage, expiresAt }) {
  const greeting = firstName ? `Dear ${firstName},` : 'Dear Classmate,';
  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'in 7 days';
  const lines = [
    greeting,
    '',
    'You have been invited by the association leadership to join the official PSSMx Expols (Police Secondary School, Minna - 2014 Set) alumni platform.',
    '',
  ];
  if (personalMessage) {
    lines.push(personalMessage, '');
  }
  lines.push(
    `Complete your registration using this one-time link (expires ${expiryText}):`,
    inviteUrl,
    '',
    'PSSMx Expols Secretariat (Police Secondary School, Minna - 2014 Set)',
    'https://expols.com.ng'
  );
  return lines.join('\n');
}

export function accountSetupEmail({ firstName, setupUrl }) {
  const greeting = firstName ? `Dear ${escapeHtml(firstName)},` : 'Dear Member,';
  const safeUrl = escapeHtml(setupUrl || '');
  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;color:#0F2342;">${greeting}</p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:22px;color:#475569;">
      An administrator has created your member account on the <strong>PSSMx Expols (2014 Set)</strong> alumni platform.
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:22px;color:#475569;">
      To protect your privacy, please use the secure button below to set your own password and sign in.
    </p>
    <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin:24px auto;">
      <tr>
        <td align="center" bgcolor="#0F2342" style="background-color:#0F2342;border-radius:8px;">
          <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;color:#FFFFFF;text-decoration:none;">
            Set Your Password
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:16px 0 6px;font-size:12px;line-height:18px;color:#64748B;">
      If the button above does not work, copy and paste this link into your browser:
    </p>
    <p style="margin:0;font-size:12px;line-height:18px;word-break:break-all;color:#1E4278;">
      ${safeUrl}
    </p>
  `;
  return wrapEmailLayout({
    heading: 'Set Up Your PSSMx Expols Password',
    bodyHtml,
  });
}
