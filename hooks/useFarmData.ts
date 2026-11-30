import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, orderBy, limit, where, Query } from 'firebase/firestore';
import { db } from '../firebase';
import { ActivityEntry, Death, Expense, FeedItem, Pen, Sale, Sheep, User, DEFAULT_WORKER_PERMISSIONS } from '../types';

const logSyncError = (what: string) => (err: unknown) => console.error(`${what} sync error:`, err);

/**
 * What a signed-in account may load. The Firestore rules enforce the same thing: a worker's
 * queries must ask only for their own barns (barnId) or the whole query is refused.
 */
export interface FarmScope {
  isOwner: boolean;
  barns: string[];         // barns the worker was granted
  financeBarns: string[];  // of those, where the worker may view sales/expenses
  canViewActivity: boolean;
}

export const farmScopeFor = (user: User | null | undefined): FarmScope | null => {
  if (!user) return null;
  if (user.role === 'owner') return { isOwner: true, barns: [], financeBarns: [], canViewActivity: true };
  const barns = Array.from(new Set(user.accessiblePens || [])).sort();
  const perm = (key: 'canViewFinance' | 'canViewActivity', barn?: string) =>
    (barn ? user.permissionsPerBarn?.[barn]?.[key] : undefined) ?? user.permissions?.[key] ?? DEFAULT_WORKER_PERMISSIONS[key];
  return {
    isOwner: false,
    barns,
    financeBarns: barns.filter(b => perm('canViewFinance', b)),
    canViewActivity: !!(user.permissions?.canViewActivity ?? DEFAULT_WORKER_PERMISSIONS.canViewActivity),
  };
};

/**
 * One live list built from several queries (one per barn for workers). Results are merged by id.
 */
function subscribeMerged<T extends { id: string }>(queries: Query[], set: (rows: T[]) => void, what: string) {
  if (queries.length === 0) { set([]); return []; }
  const parts = new Map<number, T[]>();
  const publish = () => {
    const byId = new Map<string, T>();
    parts.forEach(rows => rows.forEach(r => byId.set(r.id, r)));
    set(Array.from(byId.values()));
  };
  return queries.map((q, i) => onSnapshot(q, s => {
    parts.set(i, s.docs.map(d => ({ id: d.id, ...d.data() } as T)));
    publish();
  }, logSyncError(what)));
}

/** Live copies of one farm's collections (farms/{ownerId}/...). Empty until ownerId is known. */
export function useFarmData(ownerId: string | null | undefined, scope: FarmScope | null) {
  const [pens, setPens] = useState<Pen[]>([]);
  const [rawSheep, setRawSheep] = useState<Sheep[]>([]);
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [deaths, setDeaths] = useState<Death[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([]);

  // A stable key, so the listeners are rebuilt only when the access really changes.
  const scopeKey = scope ? JSON.stringify(scope) : '';

  useEffect(() => {
    if (!ownerId || !scope) return;
    const col = (name: string) => collection(db, 'farms', ownerId, name);
    // Owners read whole collections; workers one query per granted barn.
    const scoped = (name: string, barns: string[]) => scope.isOwner
      ? [col(name) as Query]
      : barns.map(b => query(col(name), where('barnId', '==', b)));

    const unsubscribes = [
      onSnapshot(col('pens'), s => setPens(s.docs.map(d => ({ id: d.id, ...d.data() } as Pen))), logSyncError('Pens')),
      ...subscribeMerged<Sheep>(scoped('sheep', scope.barns), setRawSheep, 'Sheep'),
      onSnapshot(col('feed'), s => setFeedItems(s.docs.map(d => ({ id: d.id, ...d.data() } as FeedItem))), logSyncError('Feed')),
      ...subscribeMerged<Expense>(scoped('expenses', scope.financeBarns), setExpenses, 'Expenses'),
      ...subscribeMerged<Sale>(scoped('sales', scope.financeBarns), setSales, 'Sales'),
      onSnapshot(col('deaths'), s => setDeaths(s.docs.map(d => ({ id: d.id, ...d.data() } as Death))), logSyncError('Deaths')),
    ];
    if (scope.canViewActivity) {
      unsubscribes.push(onSnapshot(query(col('activity'), orderBy('timestamp', 'desc'), limit(200)), s => {
        const logs = s.docs.map(d => ({ id: d.id, ...d.data() } as ActivityEntry));
        setActivityLog(logs.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')));
      }, logSyncError('Activity')));
    } else {
      setActivityLog([]);
    }
    return () => unsubscribes.forEach(unsub => unsub());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, scopeKey]);

  return { pens, setPens, rawSheep, setRawSheep, feedItems, expenses, sales, deaths, activityLog };
}
