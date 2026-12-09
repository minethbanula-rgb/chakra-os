import { Inbox, PencilRuler, Zap, ScanEye, CircleCheck, Archive, Folder, type LucideIcon } from 'lucide-react';
import type { Stage, TaskStatus } from '@/data/types';

export const STAGE_ICONS: Record<Stage, LucideIcon> = { Lead: Inbox, Planning: PencilRuler, 'In progress': Zap, Review: ScanEye, Delivered: CircleCheck, Archived: Archive };
export const STATUS_ICONS: Record<TaskStatus, LucideIcon> = { 'To do': Folder, Doing: Zap, Review: ScanEye, Done: CircleCheck };
