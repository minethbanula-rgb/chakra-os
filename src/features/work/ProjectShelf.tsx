import { Hourglass, PauseCircle } from 'lucide-react';
import type { Project } from '@/data/types';
import { usePrefs, useMemberName, useTables } from '@/data/hooks';
import { holdDays, idleDays, msToDays, shelfDays, shelfState, shortDays, stageDurations, stageHistory } from '@/lib/shelf';
import { stageLabel } from '@/lib/prefs';
import { formatDate } from '@/lib/dates';
import { isOpenProject } from '@/lib/domain';
import { Panel, cx } from '@/components/ui';
import { STAGE_COLORS } from '@/components/widgets';

/** Shelf time for one project: time in the current stage against its limit, and the full stage history. */
export function ProjectShelf({ project: p }: { project: Project }) {
  const prefs = usePrefs();
  const tables = useTables();
  const memberName = useMemberName();
  const days = shelfDays(p);
  const limit = prefs.shelfLimits[p.stage] ?? 0;
  const state = shelfState(p, prefs);
  const durations = stageDurations(p);
  const total = Object.values(durations).reduce((a, b) => a + (b ?? 0), 0) || 1;
  const history = stageHistory(p);
  const idle = idleDays(tables, p.id);
  const open = isOpenProject(p);
  return (
    <Panel icon={<Hourglass />} title="Shelf time" sub={open ? `${stageLabel(prefs, p.stage)} since ${formatDate(history.at(-1)!.at.slice(0, 10))}` : `Closed as ${stageLabel(prefs, p.stage)}`}>
      <div className="grid gap-4 p-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className={cx('tabular text-[22px] font-semibold leading-none', state === 'over' && 'text-bad', state === 'warn' && 'text-warn')}>{days}d</div>
            <div className="mt-1.5 text-xs text-muted">in {stageLabel(prefs, p.stage)}{open && limit ? ` · limit ${limit}d` : ''}</div>
          </div>
          <div>
            <div className={cx('tabular text-[22px] font-semibold leading-none', idle >= 14 && 'text-warn')}>{idle}d</div>
            <div className="mt-1.5 text-xs text-muted">since anything changed</div>
          </div>
          <div>
            <div className="tabular text-[22px] font-semibold leading-none">{Math.round(msToDays(total))}d</div>
            <div className="mt-1.5 text-xs text-muted">tracked in total</div>
          </div>
        </div>
        {open && limit > 0 && (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-subtle">
              <div className={cx('h-full rounded-full', state === 'over' ? 'bg-bad' : state === 'warn' ? 'bg-warn' : 'progress-glow')} style={{ width: `${Math.min(100, (days / limit) * 100)}%` }} />
            </div>
            <div className="mt-1 text-[11.5px] text-faint">{state === 'over' ? `${days - limit} day${days - limit === 1 ? '' : 's'} past the ${stageLabel(prefs, p.stage)} limit` : `${limit - days} day${limit - days === 1 ? '' : 's'} left before it's flagged`}</div>
          </div>
        )}
        {p.onHold && <div className="flex items-center gap-2 rounded-lg bg-warn-soft px-3 py-2 text-[12.5px] text-warn"><PauseCircle size={14} />On hold{p.holdSince ? ` for ${holdDays(p)} day${holdDays(p) === 1 ? '' : 's'}` : ''}</div>}
        <div>
          <div className="mb-1.5 text-[12px] font-medium text-muted">Where the time went</div>
          <div className="flex h-7 overflow-hidden rounded-lg">
            {Object.entries(durations).filter(([, ms]) => (ms ?? 0) > 0).map(([s, ms]) => (
              <div key={s} title={`${stageLabel(prefs, s as Project['stage'])}: ${shortDays(msToDays(ms!))}`} className="flex min-w-0 items-center justify-center border-r border-white/40 text-[11px] font-medium text-black/70 last:border-r-0"
                style={{ width: `${(ms! / total) * 100}%`, background: STAGE_COLORS[s as Project['stage']] }}>
                <span className="truncate px-1">{(ms! / total) > 0.12 ? shortDays(msToDays(ms!)) : ''}</span>
              </div>
            ))}
          </div>
        </div>
        <ol className="grid gap-1.5 text-[12.5px]">
          {[...history].reverse().map((e, i) => (
            <li key={`${e.stage}-${e.at}`} className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STAGE_COLORS[e.stage] }} />
              <span className={cx('min-w-0 flex-1 truncate', i === 0 ? 'font-medium' : 'text-muted')}>{stageLabel(prefs, e.stage)}</span>
              {e.by && <span className="truncate text-faint">{memberName(e.by)}</span>}
              <span className="tabular shrink-0 text-faint">{formatDate(e.at.slice(0, 10))}</span>
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
