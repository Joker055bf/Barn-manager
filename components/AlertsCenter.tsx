import React, { useMemo, useState } from 'react';
import { AlertOctagon, AlertTriangle, Info, Wheat, Syringe, Baby, HeartPulse, Milk, BellOff, ShieldAlert, Heart, Sparkles, Banknote, ClipboardList, Stethoscope, Archive, ArchiveRestore } from 'lucide-react';
import { CenterAlert, AlertLevel, ALERT_LEVELS, CenterAlertKind, AlertArchive, splitArchived } from '../utils/alertCenter';
import { tr } from '../constants/i18n';

interface AlertsCenterProps {
  alerts: CenterAlert[];
  archive: AlertArchive;
  canArchive: boolean;
  onArchive: (alert: CenterAlert) => void;
  onRestore: (alert: CenterAlert) => void;
  onOpenAnimal?: (animalId: string, alert: CenterAlert) => void;
}

const LEVELS: Record<AlertLevel, { label: string; hint: string; icon: React.ElementType; tone: string; chip: string; bar: string }> = {
  urgent: {
    label: 'عاجل', hint: 'يحتاج تصرف اليوم', icon: AlertOctagon,
    tone: 'text-red-600 dark:text-red-400',
    chip: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30',
    bar: 'bg-red-500',
  },
  important: {
    label: 'مهم', hint: 'خلال الأيام الجاية', icon: AlertTriangle,
    tone: 'text-amber-600 dark:text-amber-400',
    chip: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30',
    bar: 'bg-amber-500',
  },
  info: {
    label: 'للعلم', hint: 'قادم، بدون استعجال', icon: Info,
    tone: 'text-sky-600 dark:text-sky-400',
    chip: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/30',
    bar: 'bg-sky-500',
  },
};

const KIND_ICON: Record<CenterAlertKind, React.ElementType> = {
  feed: Wheat, vaccine: Syringe, birth: Baby, sick: HeartPulse, weaning: Milk,
  isolation: ShieldAlert, breeding: Heart, newborn: Sparkles, sale: Banknote, data: ClipboardList, treatment: Stethoscope,
};

/** 45 -> "45 يوم", 200 -> "7 شهر", 1500 -> "4.1 سنة" */
const span = (days: number) =>
  days < 60 ? tr('{0} يوم', days)
  : days < 365 ? tr('{0} شهر', Math.round(days / 30))
  : tr('{0} سنة', Math.round(days / 36.5) / 10);

const whenText = (a: CenterAlert) => {
  if (a.days === null) return '';
  if (a.kind === 'feed') return a.days === 0 ? tr('الكمية صفر') : tr('يكفي {0} يوم', a.days);
  if (a.days < 0) return tr('متأخر {0}', span(-a.days));
  if (a.days === 0) return tr('اليوم');
  if (a.days === 1) return tr('بكرة');
  return tr('بعد {0}', span(a.days));
};

const AlertCard: React.FC<{ alert: CenterAlert; onOpenAnimal?: (id: string, alert: CenterAlert) => void; action?: { label: string; icon: React.ElementType; onClick: () => void }; muted?: boolean }> = ({ alert, onOpenAnimal, action, muted }) => {
  const lv = LEVELS[alert.level];
  const Icon = KIND_ICON[alert.kind];
  const [open, setOpen] = useState(false);
  const shown = open ? alert.animals : alert.animals.slice(0, 8);
  return (
    <div className={`relative overflow-hidden ${muted ? 'opacity-70' : ''} bg-white/90 dark:bg-slate-900/80 border border-gray-100 dark:border-slate-800 rounded-2xl p-3.5 ps-4 shadow-sm transition-transform duration-200 hover:-translate-y-0.5`}>
      <span className={`absolute inset-y-0 start-0 w-1 ${lv.bar}`} aria-hidden />
      <div className="flex items-start gap-3">
        <div className={`shrink-0 w-10 h-10 rounded-xl border flex items-center justify-center ${lv.chip}`}>
          <Icon size={18} />
        </div>
        <div className="flex-1 min-w-0 text-start">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-black text-sm text-gray-900 dark:text-white truncate">{tr(alert.title)}</h4>
            <span className="shrink-0 flex items-center gap-1.5">
              <span className={`text-[11px] font-bold ${lv.tone}`}>{whenText(alert)}</span>
              {action && (
                <button
                  type="button"
                  onClick={action.onClick}
                  title={action.label}
                  aria-label={action.label}
                  className="w-8 h-8 -my-1 rounded-lg flex items-center justify-center text-gray-400 hover:text-brand-500 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <action.icon size={16} />
                </button>
              )}
            </span>
          </div>
          {alert.subject && <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mt-0.5 truncate">{tr(alert.subject)}</p>}
          {alert.animals.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {shown.map(an => (
                <button
                  key={an.id}
                  type="button"
                  onClick={() => onOpenAnimal?.(an.id, alert)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-[11px] font-black text-gray-700 dark:text-gray-200 hover:border-brand-500 transition-colors"
                >
                  <span className="w-2 h-2 rounded-full ring-1 ring-black/10" style={{ backgroundColor: an.tagColor || '#d1d5db' }} />
                  #{an.serial}
                </button>
              ))}
              {alert.animals.length > 8 && (
                <button type="button" onClick={() => setOpen(o => !o)} className="px-2 py-0.5 rounded-lg text-[11px] font-black text-brand-500 hover:underline">
                  {open ? tr('أقل') : tr('+{0} أخرى', alert.animals.length - 8)}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

type View = AlertLevel | 'archive';

export const AlertsCenter: React.FC<AlertsCenterProps> = ({ alerts: all, archive, canArchive, onArchive, onRestore, onOpenAnimal }) => {
  const { active: alerts, archived } = useMemo(() => splitArchived(all, archive), [all, archive]);
  const byLevel = useMemo(() => {
    const m: Record<AlertLevel, CenterAlert[]> = { urgent: [], important: [], info: [] };
    alerts.forEach(a => m[a.level].push(a));
    return m;
  }, [alerts]);

  // Which box is open: the most serious level that has something, until the user picks one.
  const [picked, setPicked] = useState<View | null>(null);
  const view: View = picked ?? (ALERT_LEVELS.find(l => byLevel[l].length > 0) || 'urgent');
  const list = view === 'archive' ? archived : byLevel[view];

  const archiveAction = (a: CenterAlert) =>
    view === 'archive'
      ? (canArchive ? { label: tr('إرجاع'), icon: ArchiveRestore, onClick: () => onRestore(a) } : undefined)
      : (canArchive ? { label: tr('أرشفة'), icon: Archive, onClick: () => onArchive(a) } : undefined);

  return (
    <div className="space-y-4">
      {/* Level boxes */}
      <div className="grid grid-cols-3 gap-2 stagger" role="tablist">
        {ALERT_LEVELS.map(level => {
          const lv = LEVELS[level];
          const Icon = lv.icon;
          const on = view === level;
          return (
            <button
              key={level}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPicked(level)}
              className={`rounded-2xl border p-3 text-center transition-all duration-300 ${lv.chip} ${on ? 'ring-2 ring-offset-2 ring-current dark:ring-offset-slate-950 scale-[1.03] shadow-md' : 'opacity-80 hover:opacity-100 hover:-translate-y-0.5'}`}
            >
              <Icon size={18} className="mx-auto mb-1" />
              <div className="text-2xl font-black leading-none">{byLevel[level].length}</div>
              <div className="text-[11px] font-bold mt-1">{tr(lv.label)}</div>
            </button>
          );
        })}
      </div>

      {/* Archive bar */}
      <button
        type="button"
        role="tab"
        aria-selected={view === 'archive'}
        onClick={() => setPicked('archive')}
        className={`w-full flex items-center justify-between rounded-2xl border px-4 py-3.5 transition-all duration-300 bg-gray-50 text-gray-600 border-gray-200 dark:bg-slate-800/60 dark:text-gray-300 dark:border-slate-700 ${view === 'archive' ? 'ring-2 ring-offset-2 ring-gray-400 dark:ring-offset-slate-950 shadow-md' : 'opacity-80 hover:opacity-100'}`}
      >
        <span className="flex items-center gap-2 font-black text-sm">
          <Archive size={18} />
          {tr('الأرشفة')}
        </span>
        <span className="text-xl font-black">{archived.length}</span>
      </button>

      {/* The open box's alerts */}
      <div key={view} className="space-y-2.5 animate-slide-up">
        <p className={`px-1 text-xs font-bold ${view === 'archive' ? 'text-gray-400' : LEVELS[view].tone}`}>
          {view === 'archive' ? tr('ترجع لحالها إذا ساءت، وتنحذف إذا انحلت') : tr(LEVELS[view].hint)}
        </p>
        {list.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600">
              {view === 'archive' ? <Archive size={24} /> : <BellOff size={24} />}
            </div>
            <p className="font-black text-gray-800 dark:text-white">{view === 'archive' ? tr('ما فيه شي مؤرشف') : tr('كل شي تمام')}</p>
          </div>
        ) : (
          <div className="space-y-2 stagger">
            {list.map(a => (
              <AlertCard
                key={`${view}:${a.level}:${a.id}`}
                alert={a}
                muted={view === 'archive'}
                onOpenAnimal={onOpenAnimal}
                action={archiveAction(a)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AlertsCenter;
