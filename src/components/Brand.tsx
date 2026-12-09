import { useWorkspace } from '@/data/hooks';
import { cx } from './ui';

/** Default mark: a soft gradient tile in the studio's accent with the first letter of its name. */
export function AppMark({ size = 28, letter, className }: { size?: number; letter?: string; className?: string }) {
  const ws = useWorkspace();
  const ch = (letter ?? ws.name ?? 'S').trim().charAt(0).toUpperCase() || 'S';
  return (
    <span aria-hidden="true" className={cx('inline-grid shrink-0 place-items-center font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_1px_2px_rgb(0_0_0/0.15)]', className)}
      style={{ width: size, height: size, borderRadius: size * 0.3, fontSize: size * 0.46, background: 'radial-gradient(120% 120% at 20% 15%, color-mix(in srgb, var(--c-accent) 55%, #fff), var(--c-accent) 55%, var(--c-accent-2))' }}>
      {ch}
    </span>
  );
}

/** The studio's uploaded logo, or the default mark when none is set. */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  const logo = useWorkspace().logo;
  if (logo) return <img src={logo} alt="" style={{ width: size, height: size }} className={cx('rounded-lg object-contain', className)} />;
  return <AppMark size={size} className={className} />;
}
