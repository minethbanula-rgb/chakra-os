import { describe, expect, it } from 'vitest';
import { changedFields } from '@/lib/diff';

describe('changedFields', () => {
  it('returns only what changed', () => {
    const before = { id: 't1', title: 'A', status: 'Todo', tags: ['x'], updatedAt: '1' };
    const after = { ...before, status: 'Done', updatedAt: '2' };
    expect(changedFields(before, after)).toEqual({ set: { status: 'Done', updatedAt: '2' }, removed: [] });
  });
  it('compares nested values by content', () => {
    const before = { id: 't1', tags: ['x'], meta: { a: 1 } };
    expect(changedFields(before, { ...before, tags: ['x'], meta: { a: 1 } }).set).toEqual({});
    expect(changedFields(before, { ...before, tags: ['x', 'y'] }).set).toEqual({ tags: ['x', 'y'] });
  });
  it('reports removed fields', () => {
    expect(changedFields({ id: 't1', due: '2026-01-01' }, { id: 't1' }).removed).toEqual(['due']);
  });
});
