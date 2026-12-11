// Daily push notifications: the barn alerts (utils/alertCenter.ts — the same list as the app's
// "التنبيهات" tab). Urgent and important ones every morning until fixed or archived; the "للعلم"
// ones on Saturdays with the weekly summary.
// Runs from Vercel Cron (vercel.json) every morning; Vercel calls it with
// "Authorization: Bearer $CRON_SECRET". The same secret lets you run it by hand:
//   curl -H "Authorization: Bearer <CRON_SECRET>" "https://<site>/api/dailyAlerts?dry=1"
// dry=1 computes and returns the messages without sending anything; summary=1 adds the
// weekly owner summary on any day (normally Saturdays only).
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirestore } from 'firebase-admin/firestore';
import { expectedBarnId } from '../utils/barnScope.js';
import { adminReady, lastSendErrors, sendToUser, SITE_URL, userTokens } from './_firebaseAdmin.js';
import { DEFAULT_PUSH_HOUR, isSummaryDay, permOf, pushHourOf, pushKindEnabled, riyadhHour, weeklySummary } from '../utils/alertRules.js';
import { ALERT_LEVELS, alertPushMessage, buildAlertCenter, pushPrefFor, splitArchived } from '../utils/alertCenter.js';
import type { AlertArchive, AlertLevel, CenterAlert } from '../utils/alertCenter.js';
import type { Death, Expense, FeedItem, Pen, Sale, Sheep, User } from '../types.js';


// Farms are processed a few at a time instead of one by one, so a growing number of farms
// stays inside the function's time limit.
export const config = { maxDuration: 60 };
const FARM_CONCURRENCY = 5;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(500).json({ error: 'CRON_SECRET is not set on Vercel' });
  if (req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  if (!adminReady()) return res.status(500).json({ error: 'Firebase Admin SDK not initialized' });

  const dryRun = req.query.dry === '1';
  const withSummary = req.query.summary === '1' || isSummaryDay(Date.now());
  // vercel.json runs this once a day per hour (?hour=H, Saudi time); each user gets theirs at the
  // hour they picked in Settings. Without ?hour (a manual run) it uses the current Saudi hour.
  const hour = Number(req.query.hour) || riyadhHour(Date.now());
  const isMainRun = hour === DEFAULT_PUSH_HOUR; // daily housekeeping (barnId tags) runs once
  const db = getFirestore();
  const now = Date.now();
  const report: any[] = [];
  const farmsInfo: any[] = []; // dry-run diagnostics, no personal data
  let sent = 0;

  const onlyFarm = typeof req.query.farm === 'string' ? req.query.farm : '';
  const owners = await db.collection('users').where('role', '==', 'owner').get();
  const processFarm = async (ownerDoc: FirebaseFirestore.QueryDocumentSnapshot) => {
    const farmId = ownerDoc.id;
    if (onlyFarm && !farmId.startsWith(onlyFarm)) return;
    try {
      const members = await db.collection('users').where('ownerId', '==', farmId).get();
      const recipients = members.docs
        .map(d => ({ id: d.id, data: d.data() as User }))
        .filter(m => userTokens(m.data).length > 0);
      if (!members.docs.some(d => d.id === farmId) && userTokens(ownerDoc.data()).length > 0) {
        recipients.push({ id: farmId, data: ownerDoc.data() as User }); // owner doc without ownerId field
      }
      // Only the people who chose this hour.
      const due = recipients.filter(r => pushHourOf(r.data) === hour);
      if (due.length === 0 && !isMainRun && !dryRun) return; // nothing to send and no housekeeping

      const farm = db.collection('farms').doc(farmId);
      const [pens, sheep, feed] = await Promise.all([
        farm.collection('pens').get(), farm.collection('sheep').get(), farm.collection('feed').get(),
      ]);
      const pensList = pens.docs.map(d => ({ id: d.id, ...d.data() } as Pen));
      const sheepList = sheep.docs.map(d => ({ id: d.id, ...d.data() } as Sheep));

      // Workers only load records tagged with one of their barns (barnId); fill in / correct the tag
      // for every farm daily, so a farm whose owner hasn't opened the app since isn't left empty.
      if (!dryRun && isMainRun) {
        const [salesSnap, expensesSnap] = await Promise.all([farm.collection('sales').get(), farm.collection('expenses').get()]);
        let batch = db.batch(), pending = 0, fixedTags = 0;
        for (const d of [...sheep.docs, ...salesSnap.docs, ...expensesSnap.docs]) {
          const data = d.data() as { penId?: string; barnId?: string };
          const want = expectedBarnId(data, pensList);
          if (!want || want === data.barnId) continue;
          batch.update(d.ref, { barnId: want });
          fixedTags++;
          if (++pending === 400) { await batch.commit(); batch = db.batch(); pending = 0; }
        }
        if (pending) await batch.commit();
        if (fixedTags) console.log(`dailyAlerts: tagged ${fixedTags} records with barnId in farm ${farmId.slice(0, 6)}`);
      }
      if (due.length === 0 && !dryRun) return;
      // Alerts per barn, minus what the farm archived.
      const feedList = feed.docs.map(d => ({ id: d.id, ...d.data() } as FeedItem));
      const archiveSnap = await farm.collection('alertArchive').get();
      const archives = new Map(archiveSnap.docs.map(d => [d.id, (d.data().entries || {}) as AlertArchive]));
      const barns = pensList.filter(p => (p.isGroup || !p.parentId) && !p.isExclusion && !p.id.startsWith('mortality'));
      const barnAlerts = barns.map(barn => ({
        barn,
        alerts: splitArchived(buildAlertCenter({ barnId: barn.id, pens: pensList, sheep: sheepList, feed: feedList }, now), archives.get(barn.id) || {}).active,
      }));
      if (dryRun) {
        const counts: Record<string, number> = {};
        barnAlerts.forEach(b => b.alerts.forEach(a => { counts[a.level] = (counts[a.level] || 0) + 1; }));
        farmsInfo.push({ farm: farmId.slice(0, 6), hour, members: members.size, devices: recipients.length, dueThisHour: due.length, animals: sheepList.length, alerts: counts });
      }

      // Weekly summary: owner only, Saturdays.
      const owner = due.find(r => r.id === farmId);
      if (withSummary && owner && pushKindEnabled(owner.data.pushPrefs, 'summary')) {
        const [deaths, sales, expenses] = await Promise.all([
          farm.collection('deaths').get(), farm.collection('sales').get(), farm.collection('expenses').get(),
        ]);
        const summary = weeklySummary({
          pens: pensList, sheep: sheepList,
          deaths: deaths.docs.map(d => d.data() as Death),
          sales: sales.docs.map(d => d.data() as Sale),
          expenses: expenses.docs.map(d => d.data() as Expense),
        }, now);
        if (summary) {
          report.push({ farm: farmId.slice(0, 6), user: owner.data.name, role: 'owner', kind: 'summary', ...summary });
          if (!dryRun) sent += await sendToUser(owner.id, owner.data, { ...summary, tag: `summary-${farmId}`, link: SITE_URL, icon: 'summary' });
        }
      }
      // Urgent + important daily; "للعلم" weekly. One notification per level per barn, replacing
      // the previous day's (same tag).
      const levels: AlertLevel[] = withSummary ? ALERT_LEVELS : ['urgent', 'important'];
      for (const r of due) {
        const isOwner = r.data.role === 'owner' || r.id === farmId;
        const access = new Set(r.data.accessiblePens || []);
        for (const { barn, alerts } of barnAlerts) {
          if (!isOwner && (!access.has(barn.id) || !permOf(r.data, 'canViewAlerts', barn.id))) continue;
          const mine = alerts.filter((a: CenterAlert) => {
            if (!isOwner && a.kind === 'feed' && !permOf(r.data, 'canViewFeed', barn.id)) return false;
            const pref = pushPrefFor(a.kind);
            return !pref || pushKindEnabled(r.data.pushPrefs, pref);
          });
          for (const level of levels) {
            if (!pushKindEnabled(r.data.pushPrefs, level)) continue; // level switched off in Settings
            const list = mine.filter(a => a.level === level);
            if (list.length === 0) continue;
            // picture: the level's colour with the first (most pressing) alert's symbol
            const msg = { ...alertPushMessage(level, barn.name, list), tag: `alerts-${level}-${barn.id}`, icon: `${level}-${list[0].kind}` };
            const entry: any = { farm: farmId.slice(0, 6), user: r.data.name, role: r.data.role, level, ...msg };
            report.push(entry);
            if (!dryRun) {
              const n = await sendToUser(r.id, r.data, { ...msg, link: SITE_URL });
              sent += n;
              if (!n) entry.errors = lastSendErrors.get(r.id);
            }
          }
        }
      }
    } catch (e: any) {
      console.error(`dailyAlerts failed for farm ${farmId}:`, e);
      report.push({ farm: farmId.slice(0, 6), error: e?.message || String(e) });
    }
  };
  const queue = [...owners.docs];
  await Promise.all(Array.from({ length: Math.min(FARM_CONCURRENCY, queue.length) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await processFarm(next);
  }));
  res.status(200).json({ dryRun, farms: owners.size, messages: report.length, delivered: sent, report, ...(dryRun ? { farmsInfo } : {}) });
}
