/* The client-safe portal view: projects, milestones and progress. Never invoices, notes, tasks or contacts. */
import type { ID, Tables, Workspace } from '@/data/types';
import { live, milestonesOf, tasksOf } from './domain';

export interface PortalData {
  studio: { name: string; logo: string | null; email: string; website: string };
  client: { name: string };
  projects: { name: string; stage: string; onHold: boolean; startOn: string | null; dueOn: string | null; driveUrl: string | null; milestones: { title: string; dueOn: string | null; status: string }[]; tasksDone: number; tasksTotal: number }[];
}

export function buildPortal(t: Tables, ws: Workspace, clientId: ID): PortalData | null {
  const client = t.clients[clientId];
  if (!client || client.deletedAt) return null;
  return {
    studio: { name: ws.name, logo: ws.logo, email: ws.email, website: ws.website },
    client: { name: client.name },
    projects: live(t.projects)
      .filter((p) => p.clientId === client.id && ['Planning', 'In progress', 'Review', 'Delivered'].includes(p.stage))
      .sort((a, b) => (a.dueOn ?? '9').localeCompare(b.dueOn ?? '9'))
      .map((p) => {
        const tasks = tasksOf(t, p.id);
        return {
          name: p.name, stage: p.stage, onHold: p.onHold, startOn: p.startOn, dueOn: p.dueOn, driveUrl: p.driveUrl || null,
          milestones: milestonesOf(t, p.id).filter((m) => m.clientVisible).map((m) => ({ title: m.title, dueOn: m.dueOn, status: m.status })),
          tasksDone: tasks.filter((x) => x.status === 'Done').length, tasksTotal: tasks.length,
        };
      }),
  };
}

export async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
