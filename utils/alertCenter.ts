// Alerts for one barn: the "التنبيهات" tab, and the daily push (api/dailyAlerts.ts), so a
// notification always matches the screen. No React or browser APIs: this also runs on Vercel.
// Everything that needs attention now, sorted into three levels:
//   urgent    (عاجل)  — act today: long-overdue vaccines, births/weaning past term, feed run out
//   important (مهم)   — soon: vaccines due or a little late, sick animals, low feed
//   info      (للعلم) — coming up: due within two weeks, breeding, missing data
import type { FeedItem, Pen, Sheep } from '../types.js';
import { feedDaysLeft, projectedFeedQuantity, repeatIntervalDays, riyadhDay } from './alertRules.js';
import type { PushKind } from './alertRules.js';
import { vaccinesForType, parseVaccineAgeToDays } from '../constants/vaccines.js';

export type AlertLevel = 'urgent' | 'important' | 'info';
export type CenterAlertKind = 'feed' | 'vaccine' | 'birth' | 'weaning' | 'sick' | 'isolation' | 'breeding' | 'newborn' | 'sale' | 'data' | 'treatment';

export interface CenterAlert {
  id: string;
  level: AlertLevel;
  kind: CenterAlertKind;
  title: string;        // Arabic source text; translate with tr() when shown
  subject: string;      // feed name, vaccine name, animal number
  days: number | null;  // days until due (negative = overdue); feed: days of stock left
  animals: { id: string; serial: string; tagColor?: string; type?: string }[];
}

export const ALERT_LEVELS: AlertLevel[] = ['urgent', 'important', 'info'];

const DAY = 86_400_000;
const daysFromToday = (now: number, target: number) => riyadhDay(target) - riyadhDay(now);
// Sheep & goats: the breeding / selling rules below use their ages (not birds or camels).
const SMALL_RUMINANTS = new Set(['حري', 'نعيمي', 'نجدي', 'سواكني', 'ماعز', 'أخرى']);
const ageDays = (now: number, iso?: string) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return isNaN(t) ? null : riyadhDay(now) - riyadhDay(t);
};
const isIsolationPen = (p: Pen) => p.name.includes('عزل');

const feedInUse = (item: FeedItem) =>
  Number(item.dailyConsumption || 0) > 0 || Object.values(item.variedDailyConsumption || {}).some(v => Number(v) > 0);

export function buildAlertCenter(
  barn: { barnId: string | null; pens: Pen[]; sheep: Sheep[]; feed: FeedItem[] },
  now = Date.now(),
): CenterAlert[] {
  const { barnId, pens } = barn;
  const pensById = new Map(pens.map(p => [p.id, p]));
  const inBarn = (penId?: string | null) => {
    if (!barnId) return true;
    let p = penId ? pensById.get(penId) : undefined;
    for (let i = 0; p && i < 10; i++) {
      if (p.id === barnId) return true;
      p = p.parentId ? pensById.get(p.parentId) : undefined;
    }
    return false;
  };
  const alerts: CenterAlert[] = [];

  // ---- feed (barn items and farm-wide items without a barn)
  for (const item of barn.feed) {
    if (item.penId && !inBarn(item.penId)) continue;
    const qty = projectedFeedQuantity(item, now);
    const left = feedDaysLeft(item, qty);
    const unit = item.unit || '';
    let level: AlertLevel | null = null;
    let title = '';
    // Same thresholds as the red dot on the stock tab (isAnyFeedLowOrEmpty in App.tsx).
    if (qty <= 0) { level = 'urgent'; title = 'نفد المخزون'; }
    else if (left !== null && left <= 3) { level = 'urgent'; title = 'المخزون يخلص خلال أيام'; }
    else if (left !== null && left <= 7) { level = 'important'; title = 'المخزون على وشك النفاد'; }
    else if (left !== null && left <= 15) { level = 'info'; title = 'المخزون قرب يخلص'; }
    else if (left === null && ((item.category === 'grain' && qty < 50) || (item.category === 'fodder' && qty < 5))) {
      level = 'important'; title = 'الكمية قليلة';
    }
    if (level) {
      alerts.push({ id: `feed:${item.id}`, level, kind: 'feed', title, subject: `${item.name} · باقي ${Math.round(qty * 10) / 10} ${unit}`.trim(), days: qty <= 0 ? 0 : left, animals: [] });
    } else if (!feedInUse(item)) {
      alerts.push({ id: `feed-rate:${item.id}`, level: 'info', kind: 'feed', title: 'العلف بدون استهلاك يومي', subject: item.name, days: null, animals: [] });
    }
  }

  // ---- animals (active, in this barn)
  const grouped = new Map<string, CenterAlert>();
  const addAnimal = (key: string, base: Omit<CenterAlert, 'id' | 'animals'>, s: Sheep) => {
    let a = grouped.get(key);
    if (!a) { a = { ...base, id: key, animals: [] }; grouped.set(key, a); }
    if (!a.animals.some(x => x.id === s.id)) a.animals.push({ id: s.id, serial: s.serialNumber, tagColor: s.tagColor, type: s.type });
  };
  const lateVaccines: Record<AlertLevel, Set<string>> = { urgent: new Set(), important: new Set(), info: new Set() };


  for (const s of barn.sheep) {
    if (!s.penId || s.penId.startsWith('mortality') || s.exclusionDate) continue;
    const pen = pensById.get(s.penId);
    if (!pen || pen.isExclusion || !inBarn(s.penId)) continue;

    const records = s.medicalRecords || [];
    const lastOf = (type: string) => Math.max(-Infinity, ...records.filter(r => r.type === type).map(r => new Date(r.date).getTime()).filter(t => !isNaN(t)));
    const lastTreatment = lastOf('treatment');
    const treatedDaysAgo = isFinite(lastTreatment) ? riyadhDay(now) - riyadhDay(lastTreatment) : null;
    const sick = s.status === 'sick' || s.healthStatus === 'sick';
    const age = ageDays(now, s.birthDate);
    const smallRuminant = SMALL_RUMINANTS.has(s.type);

    // health
    if (sick && (treatedDaysAgo === null || treatedDaysAgo > 7)) {
      addAnimal('sick-untreated', { level: 'urgent', kind: 'sick', title: 'مريض بدون علاج مسجل', subject: 'آخر أسبوع', days: null }, s);
    } else if (sick) {
      addAnimal('sick', { level: 'important', kind: 'sick', title: 'حيوانات مريضة', subject: 'تحت العلاج', days: null }, s);
    } else if (treatedDaysAgo !== null && treatedDaysAgo <= 3) {
      addAnimal('treatment-followup', { level: 'info', kind: 'treatment', title: 'متابعة علاج', subject: 'تعالج خلال آخر ٣ أيام', days: null }, s);
    }

    // isolation
    if (isIsolationPen(pen)) {
      const moved = [...(s.movementHistory || [])].reverse().find(m => m.toPenId === s.penId)?.date || s.createdAt;
      const inside = ageDays(now, moved);
      if (inside !== null && inside > 14) addAnimal('isolation-long', { level: 'important', kind: 'isolation', title: 'في العزل أكثر من أسبوعين', subject: pen.name, days: null }, s);
      else if (!sick) addAnimal('isolation-healthy', { level: 'info', kind: 'isolation', title: 'سليم وهو في العزل', subject: 'ممكن يرجع لزربته', days: null }, s);
    }

    // breeding (sheep & goats)
    if (s.gender === 'female' && smallRuminant) {
      const mated = ageDays(now, s.lastMatingDate);
      const status = s.reproductionStatus || 'empty';
      if (status === 'pregnant' && !s.expectedBirthDate && !s.pregnancyDate) {
        addAnimal('pregnant-nodate', { level: 'important', kind: 'birth', title: 'حامل بدون تاريخ ولادة متوقع', subject: 'سجّل تاريخ التلقيح', days: null }, s);
      } else if (status === 'empty' && mated !== null && mated >= 35 && mated <= 150) {
        addAnimal('pregnancy-check', { level: 'important', kind: 'breeding', title: 'افحص الحمل', subject: 'ملقحة من أكثر من ٣٥ يوم', days: null }, s);
      } else if (status === 'empty' && age !== null && age >= 300) {
        const sinceBirth = ageDays(now, s.lastBirthDate);
        const recentlyMated = mated !== null && mated < 35;
        if (!recentlyMated && (sinceBirth === null || sinceBirth >= 60)) {
          addAnimal('ready-breeding', { level: 'info', kind: 'breeding', title: 'جاهزة للتلقيح', subject: 'فاضية وعمرها مناسب', days: null }, s);
        }
      }
    }

    // newborns and selling age
    if (age !== null && age >= 0 && age <= 7) {
      addAnimal('newborn', { level: 'info', kind: 'newborn', title: 'مواليد جدد', subject: 'آخر أسبوع، تابع الرضاعة', days: null }, s);
    }
    if (s.gender === 'male' && smallRuminant && age !== null && age >= 180 && age <= 210) {
      addAnimal('sale-age', { level: 'info', kind: 'sale', title: 'وصل عمر البيع', subject: '٦ أشهر', days: null }, s);
    }

    // missing data
    const missing = [!s.birthDate && 'تاريخ الميلاد', !s.tagColor && 'الشارة'].filter(Boolean) as string[];
    if (missing.length) addAnimal(`data:${missing.join('+')}`, { level: 'info', kind: 'data', title: 'بيانات ناقصة', subject: missing.join(' و '), days: null }, s);

    // vaccines: first dose by age, then boosters from the last dose
    const birth = s.birthDate ? new Date(s.birthDate).getTime() : NaN;
    if (!isNaN(birth)) {
      for (const v of vaccinesForType(s.type)) {
        if (s.gender === 'male' && v.notes?.includes('إناث فقط')) continue;
        const doses = records.filter(r => r.type === 'vaccine' && r.name?.toLowerCase().includes(v.name.toLowerCase()));
        let days: number | null = null;
        let subject = v.name;
        let period = 0; // the vaccine's own span: its due age (first dose) or booster interval
        if (doses.length) {
          const every = repeatIntervalDays(v.frequency);
          const last = Math.max(...doses.map(r => new Date(r.date).getTime()).filter(t => !isNaN(t)));
          if (!every || !isFinite(last)) continue;
          days = daysFromToday(now, last + every * DAY);
          period = every;
          subject = `${v.name} — جرعة منشطة`;
        } else {
          period = parseVaccineAgeToDays(v.age);
          days = daysFromToday(now, birth + period * DAY);
        }
        // Late: important up to half the vaccine's span (at least a month), urgent beyond that.
        // e.g. due at 2 years, still not given at 3 -> important; at 4 -> urgent.
        if (days < 0) {
          const late = -days;
          const level: AlertLevel = late <= Math.max(30, period / 2) ? 'important' : 'urgent';
          // one card per level, listing the late vaccines
          const key = `vaccine-late:${level}`;
          lateVaccines[level].add(subject);
          addAnimal(key, { level, kind: 'vaccine', title: level === 'urgent' ? 'تحصينات متأخرة كثير' : 'تحصينات متأخرة', subject: '', days }, s);
          const card = grouped.get(key)!;
          card.days = Math.min(card.days ?? 0, days); // show the latest one
          continue;
        }
        const level: AlertLevel | null = days <= 3 ? 'important' : days <= 14 ? 'info' : null;
        if (!level) continue;
        addAnimal(`vaccine:${subject}:${days}`, { level, kind: 'vaccine', title: days === 0 ? 'تحصين اليوم' : 'تحصين قادم', subject, days }, s);
      }
    }

    // births: pregnant (مضرع) — due soon, due today, or the term has run out without a birth
    if (s.gender === 'female' && s.reproductionStatus === 'pregnant' && (s.expectedBirthDate || s.pregnancyDate)) {
      const expected = s.expectedBirthDate
        ? new Date(s.expectedBirthDate).getTime()
        : new Date(s.pregnancyDate!).getTime() + 150 * DAY;
      if (!isNaN(expected)) {
        const days = daysFromToday(now, expected);
        if (days < 0) {
          addAnimal('birth-overdue', { level: 'urgent', kind: 'birth', title: 'انتهت مدة الحمل وما ولدت', subject: 'ولدت؟ سجّل الولادة، أو رجّعها غير مضرع', days: null }, s);
        } else {
          const level: AlertLevel | null = days <= 3 ? 'urgent' : days <= 14 ? 'important' : days <= 30 ? 'info' : null;
          if (level) addAnimal(`birth:${days}`, { level, kind: 'birth', title: days === 0 ? 'ولادة متوقعة اليوم' : 'ولادة قريبة', subject: '', days }, s);
        }
      }
    }

    // nursing mother (أم حضانة): 90 days, then wean
    if (s.gender === 'female' && s.reproductionStatus === 'mother') {
      const nursing = ageDays(now, s.lactationStartDate);
      if (nursing === null) {
        addAnimal('mother-nodate', { level: 'info', kind: 'weaning', title: 'أم حضانة بدون تاريخ ولادة', subject: 'سجّل تاريخ الولادة', days: null }, s);
      } else {
        const days = 90 - nursing;
        if (days < 0) addAnimal('weaning-overdue', { level: 'urgent', kind: 'weaning', title: 'انتهت مدة الحضانة', subject: 'افطم المواليد وحوّلها غير مضرع', days: null }, s);
        else if (days <= 7) addAnimal(`weaning:${days}`, { level: 'important', kind: 'weaning', title: days === 0 ? 'الفطام اليوم' : 'موعد الفطام قريب', subject: '', days }, s);
      }
    }
  }

  for (const level of ALERT_LEVELS) {
    const card = grouped.get(`vaccine-late:${level}`);
    if (card) card.subject = [...lateVaccines[level]].join('، ');
  }
  alerts.push(...grouped.values());
  const rank: Record<AlertLevel, number> = { urgent: 0, important: 1, info: 2 };
  return alerts.sort((a, b) => rank[a.level] - rank[b.level] || (a.days ?? 99) - (b.days ?? 99));
}

// ---------- archive ----------
// farms/{farm}/alertArchive/{barnId} = { entries: { [archiveKey]: ArchiveEntry } }
export interface ArchiveEntry { animals: string[]; at: string; by: string }
export type AlertArchive = Record<string, ArchiveEntry>;

/** The level is part of the key, so an alert that gets worse (low stock -> out) shows again. */
export const archiveKey = (a: CenterAlert) => `${a.level}|${a.id}`;

/**
 * Split alerts into what still shows and what is archived. A card's animals that were archived
 * stay archived; animals that join the alert later make it show again with just those.
 */
export function splitArchived(alerts: CenterAlert[], archive: AlertArchive) {
  const active: CenterAlert[] = [];
  const archived: CenterAlert[] = [];
  for (const a of alerts) {
    const entry = archive[archiveKey(a)];
    if (!entry) { active.push(a); continue; }
    if (a.animals.length === 0) { archived.push(a); continue; }
    const hidden = new Set(entry.animals);
    const fresh = a.animals.filter(x => !hidden.has(x.id));
    const old = a.animals.filter(x => hidden.has(x.id));
    if (fresh.length) active.push({ ...a, animals: fresh });
    if (old.length) archived.push({ ...a, animals: old });
  }
  return { active, archived };
}

/**
 * Archive entries whose alert has ended (or animals that left it) — removed so the archive
 * ends with the problem, and a new occurrence later shows again.
 * Returns keys to delete and keys whose animal list shrank.
 */
export function staleArchive(alerts: CenterAlert[], archive: AlertArchive) {
  const byKey = new Map(alerts.map(a => [archiveKey(a), a]));
  const remove: string[] = [];
  const shrink: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(archive)) {
    const a = byKey.get(key);
    if (!a) { remove.push(key); continue; }
    if (a.animals.length === 0) continue;
    const still = new Set(a.animals.map(x => x.id));
    const kept = entry.animals.filter(id => still.has(id));
    if (kept.length === 0) remove.push(key);
    else if (kept.length < entry.animals.length) shrink[key] = kept;
  }
  return { remove, shrink };
}

// ---------- push notifications ----------

/** Which Settings switch silences an alert kind; null = always sent. */
export const pushPrefFor = (kind: CenterAlertKind): PushKind | null =>
  kind === 'feed' ? 'feed'
  : kind === 'vaccine' || kind === 'sick' || kind === 'treatment' ? 'vaccines'
  : kind === 'birth' || kind === 'weaning' || kind === 'breeding' || kind === 'newborn' ? 'births'
  : null;

const LEVEL_HEAD: Record<AlertLevel, (n: number) => string> = {
  urgent: n => `🔴 ${n === 1 ? 'تنبيه عاجل' : `${n} تنبيهات عاجلة`}`,
  important: n => `🟠 ${n === 1 ? 'تنبيه مهم' : `${n} تنبيهات مهمة`}`,
  info: n => `🔵 ${n === 1 ? 'تنبيه للعلم' : `${n} تنبيهات للعلم`}`,
};

const daysText = (d: number) => d < 60 ? `${d} يوم` : d < 365 ? `${Math.round(d / 30)} شهر` : `${Math.round(d / 36.5) / 10} سنة`;
const pushWhen = (a: CenterAlert) => {
  if (a.days === null) return '';
  if (a.kind === 'feed') return a.days === 0 ? '' : `يكفي ${daysText(a.days)}`;
  if (a.days < 0) return `متأخر ${daysText(-a.days)}`;
  return a.days === 0 ? 'اليوم' : a.days === 1 ? 'بكرة' : `بعد ${daysText(a.days)}`;
};
// Tag colours offered when adding an animal (SheepModal / FinanceManager).
const TAG_COLOR_NAMES: Record<string, string> = {
  '#EF4444': 'أحمر', '#F59E0B': 'برتقالي', '#10B981': 'أخضر', '#3B82F6': 'أزرق', '#6366F1': 'نيلي',
  '#8B5CF6': 'بنفسجي', '#EC4899': 'وردي', '#FACC15': 'أصفر', '#000000': 'أسود', '#FFFFFF': 'أبيض',
};
/** "حري أخضر 004": the way a farmer tells two animals with the same number apart. */
const animalLabel = (x: { serial: string; tagColor?: string; type?: string }) =>
  [x.type, x.tagColor ? TAG_COLOR_NAMES[x.tagColor.toUpperCase()] : '', x.serial].filter(Boolean).join(' ');
const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/**
 * One notification for one level of one barn, e.g.
 *   🔴 2 تنبيهات عاجلة · حلال أبو علي
 *   • انتهت مدة الحمل وما ولدت: حري أخضر 004، حري أزرق 005، نعيمي أصفر 008 و6 غيرها
 *   • نفد المخزون — شعير · باقي 0 كجم
 */
export function alertPushMessage(level: AlertLevel, barnName: string, alerts: CenterAlert[]): { title: string; body: string } {
  const lines = alerts.slice(0, 4).map(a => {
    const when = pushWhen(a);
    // Only the subjects that name something (feed item, vaccines, missing fields), not the screen's hints.
    const subject = a.subject && (a.kind === 'feed' || a.kind === 'vaccine' || a.kind === 'data') ? ` — ${clip(a.subject, 30)}` : '';
    const animals = a.animals.length
      ? `: ${a.animals.slice(0, 3).map(animalLabel).join('، ')}${a.animals.length > 3 ? ` و${a.animals.length - 3} غيرها` : ''}`
      : '';
    return `• ${a.title}${subject}${animals}${when ? ` (${when})` : ''}`;
  });
  if (alerts.length > 4) lines.push(`و${alerts.length - 4} تنبيهات ثانية، افتح التطبيق`);
  return { title: `${LEVEL_HEAD[level](alerts.length)}${barnName ? ` · ${barnName}` : ''}`, body: lines.join('\n') };
}
