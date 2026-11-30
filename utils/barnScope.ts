// Which barn a record belongs to. Workers are granted whole barns (users.accessiblePens), and the
// Firestore rules can only filter a worker's queries on a field stored on the document itself, so
// sheep, sales and expenses carry a denormalised `barnId` kept in sync with their penId.
import type { Pen } from '../types.js';

/** Barn id of a pen/section id ('' when unknown, e.g. a sold animal). */
export const barnIdForPen = (penId: string | undefined | null, pens: Pick<Pen, 'id' | 'parentId'>[]): string => {
  if (!penId) return '';
  if (penId.startsWith('mortality:')) return penId.slice('mortality:'.length).trim();
  let pen = pens.find(p => p.id === penId);
  if (!pen) return '';
  const seen = new Set<string>();
  while (pen.parentId && !seen.has(pen.id)) {
    seen.add(pen.id);
    const parent = pens.find(p => p.id === pen!.parentId);
    if (!parent) return pen.parentId;
    pen = parent;
  }
  return pen.id;
};

/**
 * barnId a stored record should have. A record whose pen no longer says which barn it is in
 * (sold animals sit in the bare 'mortality' pen) keeps the barnId it already had.
 */
export const expectedBarnId = (rec: { penId?: string; barnId?: string }, pens: Pick<Pen, 'id' | 'parentId'>[]): string =>
  barnIdForPen(rec.penId, pens) || rec.barnId || '';
