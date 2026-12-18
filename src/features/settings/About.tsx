import * as React from 'react';
import { ExternalLink, Info } from 'lucide-react';
import { useStore } from '@/data/store';
import { cloudConfigured } from '@/data/cloudConfig';
import { AppMark } from '@/components/Brand';
import { Badge, Button, Modal } from '@/components/ui';
import { APP_VERSION, FEEDBACK_URL, RELEASE_CHANNEL, displayVersion } from '@/lib/version';

const CHANNEL_TONE = { 'Developer Preview': 'warn', Alpha: 'warn', Beta: 'info', Stable: 'good' } as const;

/** Settings → About StudioOS: product, version, channel, maker, feedback and where data lives. */
export function AboutButton() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Info size={15} />About StudioOS</Button>
      <AboutDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function AboutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const kind = useStore((s) => s.backend?.kind);
  const [account, setAccount] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!open || kind !== 'cloud') return;
    void import('@/data/cloud').then((m) => setAccount(m.auth?.currentUser?.email ?? null));
  }, [open, kind]);

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="About StudioOS">
      <div className="grid gap-5 text-[13.5px]">
        <div className="flex items-center gap-4">
          <AppMark size={56} />
          <div className="min-w-0">
            <div className="text-[20px] font-semibold tracking-[-0.03em]">StudioOS</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-muted">
              <span className="tabular" title={APP_VERSION}>Version {displayVersion(APP_VERSION)}</span>
              <Badge tone={CHANNEL_TONE[RELEASE_CHANNEL]}>{RELEASE_CHANNEL}</Badge>
            </div>
          </div>
        </div>

        <p className="leading-relaxed text-muted">
          Studio management for creative agencies, design studios, freelancers and production teams: projects, tasks,
          clients, money and client portals in one calm workspace.
        </p>

        <dl className="grid gap-2.5 rounded-xl border border-line bg-subtle p-4">
          <Row label="Made by">Mineth Banula</Row>
          <Row label="Build"><span className="tabular">{APP_VERSION}</span></Row>
          <Row label="Data">
            {kind === 'cloud'
              ? <>Stored in the cloud (Firebase) and shared live with your team. A copy is cached on this device so the app opens offline; changes made offline sync when you reconnect.</>
              : <>Stored in this browser only. Nothing is sent to a server. Use Settings → Data & sync → Download backup to keep a copy.</>}
          </Row>
          {kind === 'cloud' && account && <Row label="Signed in">{account}</Row>}
          {kind !== 'cloud' && cloudConfigured && <Row label="Cloud">Available for this build. Reload to sign in.</Row>}
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            <Button size="sm"><ExternalLink size={14} />Send feedback or report an issue</Button>
          </a>
        </div>
        <p className="text-[12px] text-faint">© {new Date().getFullYear()} Mineth Banula. Part of the same design family as Planet.</p>
      </div>
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:gap-3">
      <dt className="text-faint">{label}</dt>
      <dd className="leading-relaxed text-ink">{children}</dd>
    </div>
  );
}
