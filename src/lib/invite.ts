/** The message that tells someone they've been invited. Joining itself is matched on the email address. */
export function inviteMessage(o: { name: string; email: string; studio: string; from: string; app: string; url: string; days: number }) {
  const subject = `Join ${o.studio} on ${o.app}`;
  const body = [
    `Hi ${o.name.trim().split(' ')[0] || 'there'},`,
    '',
    `You've been invited to join ${o.studio} on ${o.app}.`,
    '',
    `1. Open ${o.url}`,
    `2. Choose "Continue with Google", or "Create account", using this email address: ${o.email}`,
    '3. If you create an account with a password, open the confirmation link we email you, then press "I\'ve confirmed".',
    '',
    `The invitation works for ${o.days} days.`,
    ...(o.from ? ['', o.from] : []),
  ].join('\n');
  return { to: o.email, subject, body, href: `mailto:${encodeURIComponent(o.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}
