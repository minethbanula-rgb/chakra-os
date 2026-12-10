import { Hourglass } from 'lucide-react';
import type { Project } from '@/data/types';
import { usePrefs, useMemberName } from '@/data/hooks';
import { holdDays, shelfDays, shelfState, stageHistory } from '@/lib/shelf';
import { stageLabel } from '@/lib/prefs';
import { formatDate } from '@/lib/dates';
import { isOpenProject } from '@/lib/domain';
import { Panel, cx } from '@/components/ui';
import { STAGE_COLORS } from '@/components/widgets';

/** How long the project has been in its stage, against the limit, with its stage history tucked away. */
export function ProjectShelf({ project: p }: { project: Project }) {
  const prefs = usePrefs();
  const memberName = useMemberName();
  if (!isOpenProject(p)) return null;
  const days = shelfDays(p);
  const limit = prefs.shelfLimits[p.stage] ?? 0;
  const state = shelfState(p, prefs);
  const history = stageHistory(p);
  return (
    <Panel icon={<Hourglass />} title="Time in stage">
      <div className="grid gap-3 p-4">
        <p className="text-[13.5px]">
          In <strong className="font-semibold">{stageLabel(prefs, p.stage)}</strong> for{' '}
          <strong className={cx('font-semibold', state === 'over' && 'text-bad', state === 'warn' && 'text-warn')}>{days} day{days === 1 ? '' : 's'}</strong>
          {limit > 0 && <span className="text-muted"> · limit {limit}</span>}
          {p.onHold && p.holdSince && <span className="text-warn"> · on hold {holdDays(p)}d</span>}
        </p>
        {limit > 0 && (
          <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
            <div className={cx('h-full rounded-full', state === 'over' ? 'bg-bad' : state === 'warn' ? 'bg-warn' : 'bg-accent')} style={{ width: `${Math.min(100, (days / limit) * 100)}%` }} />
          </div>
        )}
        {history.length > 1 && (
          <details className="text-[12.5px]">
            <summary className="cursor-pointer text-muted hover:text-ink">Stage history</summary>
            <ol className="mt-2 grid gap-1.5">
              {[...history].reverse().map((e) => (
                <li key={`${e.stage}-${e.at}`} className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STAGE_COLORS[e.stage] }} />
                  <span className="min-w-0 flex-1 truncate">{stageLabel(prefs, e.stage)}</span>
                  {e.by && <span className="truncate text-faint">{memberName(e.by)}</span>}
                  <span className="tabular shrink-0 text-faint">{formatDate(e.at.slice(0, 10))}</span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </Panel>
  );
}
