import * as React from 'react';
import { Copy, Mail, Send } from 'lucide-react';
import type { Member } from '@/data/types';
import { useMeId, usePrefs, useRecord, useWorkspace } from '@/data/hooks';
import { INVITE_DAYS } from '@/data/invites';
import { inviteMessage } from '@/lib/invite';
import { mailAvailable, sendMail } from '@/lib/mail';
import { Button, Modal, toast } from '@/components/ui';

/** After someone is added: tell them. The app can only email by itself when the mail Worker is set up. */
export function InviteDialog({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const ws = useWorkspace();
  const prefs = usePrefs();
  const me = useRecord('members', useMeId());
  const [busy, setBusy] = React.useState(false);
  if (!member) return null;
  const m = inviteMessage({ name: member.name, email: member.email, studio: ws.name, from: me?.name || ws.ownerName, app: prefs.appName, url: location.href.split('#')[0], days: INVITE_DAYS });
  const send = async () => {
    setBusy(true);
    try {
      const r = await sendMail({ to: [m.to], subject: m.subject, text: m.body });
      toast(r.testMode ? 'Test mode: the invitation went to the test inbox.' : `Invitation emailed to ${m.to}`);
      onClose();
    } catch (e) { toast((e as Error).message, { tone: 'danger' }); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(m.body); toast('Invitation copied. Paste it into WhatsApp, Slack or email.'); }
    catch { toast('Could not copy. Select the text and copy it instead.', { tone: 'danger' }); }
  };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Invite ${member.name}`}
      footer={<>
        <Button onClick={copy}><Copy size={14} />Copy message</Button>
        {mailAvailable()
          ? <Button variant="primary" disabled={busy} onClick={send}><Send size={14} />{busy ? 'Sending…' : 'Send email'}</Button>
          : <Button variant="primary" onClick={() => window.open(m.href, '_self')}><Mail size={14} />Open in email app</Button>}
      </>}>
      <div className="grid gap-3 text-[13px]">
        <p className="text-muted">{mailAvailable() ? `Send ${member.name} this message.` : `${member.name} hasn't been told yet. Send this message from your own email or chat.`} They must sign in as <b className="text-ink">{member.email}</b>.</p>
        <pre className="scroll-thin max-h-60 select-text overflow-y-auto whitespace-pre-wrap rounded-lg bg-subtle p-3 font-sans">{m.body}</pre>
      </div>
    </Modal>
  );
}
