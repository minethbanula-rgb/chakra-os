import * as React from 'react';
import { Camera, X } from 'lucide-react';
import type { Project } from '@/data/types';
import { updateRecord } from '@/data/store';
import { STAGE_COLORS } from './widgets';
import { cx, toast } from './ui';

/** Crops a picture or icon to a square and shrinks it to a small PNG (transparency kept). */
export async function readThumbFile(file: File, px = 128): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Use a PNG, JPG, WebP or SVG image');
  if (file.size > 15_000_000) throw new Error('That image is too large');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || px;
    const h = img.naturalHeight || px;
    const side = Math.min(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, px, px);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The project's picture, or its first letter on a tile in its stage colour. */
export function ProjectThumb({ project, size = 36, className }: { project: Pick<Project, 'name' | 'stage' | 'thumb'>; size?: number; className?: string }) {
  const radius = Math.round(size * 0.26);
  if (project.thumb) return <img src={project.thumb} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: radius }} className={cx('shrink-0 bg-subtle object-cover ring-1 ring-line', className)} />;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: radius, fontSize: size * 0.42, background: `color-mix(in srgb, ${STAGE_COLORS[project.stage]} 30%, var(--c-panel))` }}
      className={cx('grid shrink-0 place-items-center font-semibold text-ink/80 ring-1 ring-line', className)}>
      {project.name.trim().charAt(0).toUpperCase() || '·'}
    </span>
  );
}

/** Thumbnail that can be changed: click to upload a picture or icon, × to remove it. */
export function EditableProjectThumb({ project, size = 48 }: { project: Project; size?: number }) {
  const input = React.useRef<HTMLInputElement>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      updateRecord('projects', project.id, { thumb: await readThumbFile(file) }, 'Change picture');
      toast('Picture updated', { undo: true });
    } catch (e) { toast(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <span className="group relative shrink-0">
      <button type="button" onClick={() => input.current?.click()} aria-label={project.thumb ? 'Change project picture' : 'Add project picture'} title={project.thumb ? 'Change picture' : 'Add a picture or icon'} className="relative block rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20">
        <ProjectThumb project={project} size={size} />
        <span className="absolute inset-0 grid place-items-center rounded-[inherit] bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100" style={{ borderRadius: Math.round(size * 0.26) }}><Camera size={Math.max(14, size * 0.34)} /></span>
      </button>
      {project.thumb && (
        <button type="button" aria-label="Remove project picture" onClick={() => { updateRecord('projects', project.id, { thumb: null }, 'Remove picture'); toast('Picture removed', { undo: true }); }}
          className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 place-items-center rounded-full border border-line bg-panel text-muted shadow-card hover:text-bad group-hover:grid"><X size={12} /></button>
      )}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
    </span>
  );
}
