import { useWorkspace } from '@/data/hooks';
import { cx } from './ui';

/** StudioOS product mark: four interlocking geometric corners, in theme-aware monochrome. */
export function AppMark({ size = 28, className }: { size?: number; letter?: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cx('inline-grid shrink-0 place-items-center border border-line-strong bg-panel text-ink', className)}
      style={{ width: size, height: size, borderRadius: size * 0.235 }}>
      <svg viewBox="0 0 64 64" width="100%" height="100%" fill="currentColor" aria-hidden="true">
        <path d="M14 14H37L29 22H22V29L14 37Z" />
        <path d="M14 14H37L29 22H22V29L14 37Z" transform="rotate(90 32 32)" />
        <path d="M14 14H37L29 22H22V29L14 37Z" transform="rotate(180 32 32)" />
        <path d="M14 14H37L29 22H22V29L14 37Z" transform="rotate(270 32 32)" />
      </svg>
    </span>
  );
}

/** The studio's uploaded logo, or the product mark when none is set. */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  const logo = useWorkspace().logo;
  if (logo) return <img src={logo} alt="" style={{ width: size, height: size }} className={cx('rounded-lg object-contain', className)} />;
  return <AppMark size={size} className={className} />;
}
