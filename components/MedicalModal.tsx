import React, { useState, useEffect } from 'react';
import { X, Plus, Check } from 'lucide-react';
import { Sym } from './Sym';
import { Sheep, MedicalRecord } from '../types';
import { getAnimalMetadata, generateId } from '../utils/animalHelpers';

import { tr, isEnglish } from '../constants/i18n';
import { parseVaccineAgeToDays } from '../constants/vaccines';

interface MedicalModalProps {
  isOpen: boolean;
  onClose: () => void;
  sheep?: Sheep;
  onAddRecord: (record: MedicalRecord) => void;
  onUpdateStatus?: (status: 'healthy' | 'sick') => void;
  defaultStatusOnSave?: 'healthy' | 'sick';
  allowNoName?: boolean;
  defaultRecordType?: 'vaccine' | 'treatment' | 'checkup';
}

const getAnimalAgeInDays = (birthDateStr: string | undefined): number => {
  if (!birthDateStr) return 0;
  const birth = new Date(birthDateStr);
  const now = new Date();
  const diffTime = Math.max(0, now.getTime() - birth.getTime());
  return Math.floor(diffTime / (1000 * 60 * 60 * 24));
};

// parseVaccineAgeToDays lives in constants/vaccines.ts (shared with the daily push job).

export const MedicalModal: React.FC<MedicalModalProps> = ({
  isOpen,
  onClose,
  sheep,
  onAddRecord,
  onUpdateStatus,
  defaultStatusOnSave,
  allowNoName,
  defaultRecordType
}) => {
  const [activeTab, setActiveTab] = useState<'add' | 'history' | 'guide'>('add');
  const [recordType, setRecordType] = useState<'vaccine' | 'treatment' | 'checkup'>('vaccine');
  const [name, setName] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');

  // Calculate lists
  const records = sheep?.medicalRecords || [];
  const metadata = sheep ? getAnimalMetadata(sheep.type) : null;
  const vaccines = metadata?.vaccines || [];

  // Determine which recommended vaccines have been taken vs not taken
  const takenVaccines = vaccines.filter(v =>
    records.some(rec => rec.type === 'vaccine' && rec.name.toLowerCase().includes(v.name.toLowerCase()))
  );

  const animalAgeInDays = sheep ? getAnimalAgeInDays(sheep.birthDate) : 0;

  const untakenVaccines = vaccines.filter(v => {
    const isUntaken = !records.some(rec => rec.type === 'vaccine' && rec.name.toLowerCase().includes(v.name.toLowerCase()));
    if (!isUntaken) return false;

    // Filter by target age
    const targetAgeDays = parseVaccineAgeToDays(v.age);
    return animalAgeInDays >= targetAgeDays;
  });

  useEffect(() => {
    if (isOpen && sheep) {
      const isVaccineMode = !defaultRecordType || defaultRecordType === 'vaccine';
      if (isVaccineMode) {
        if (untakenVaccines.length > 0) {
          setActiveTab('guide');
        } else {
          setActiveTab('history');
        }
        setRecordType('vaccine');
      } else {
        setActiveTab('add');
        setRecordType(defaultRecordType);
      }
    }
  }, [isOpen, sheep, defaultRecordType]);

  if (!isOpen || !sheep) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newRecord: MedicalRecord = {
      id: generateId(),
      type: recordType,
      name: name.trim() || (recordType === 'vaccine' ? 'تطعيم' : (recordType === 'treatment' ? 'علاج' : 'فحص')),
      date,
      notes
    };
    onAddRecord(newRecord);
    // Reset form but keep modal open or switch to history
    setName('');
    setNotes('');
    setActiveTab('history');
  };

  const handleQuickRegister = (vaccineName: string) => {
    const newRecord: MedicalRecord = {
      id: generateId(),
      type: 'vaccine',
      name: vaccineName,
      date: new Date().toISOString().split('T')[0],
      notes: 'تسجيل سريع'
    };
    onAddRecord(newRecord);
    setActiveTab('history');
  };

  const KIND = {
    vaccine: { label: tr("تطعيم"), sym: 'vaccine', tile: 'bg-violet-50 text-violet-600 dark:bg-violet-400/10 dark:text-violet-300', on: 'bg-violet-600 text-white' },
    treatment: { label: tr("علاج"), sym: 'treatment', tile: 'bg-sky-50 text-sky-600 dark:bg-sky-400/10 dark:text-sky-300', on: 'bg-sky-600 text-white' },
    checkup: { label: tr("فحص"), sym: 'data', tile: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-300', on: 'bg-emerald-600 text-white' },
  } as const;
  const fmt = (d?: string) => {
    if (!d) return '';
    const x = new Date(d.includes('T') ? d : `${d}T00:00:00`);
    return isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB');
  };
  const sorted = [...records].sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime());
  const upcomingVaccines = vaccines.filter(v =>
    !records.some(rec => rec.type === 'vaccine' && rec.name.toLowerCase().includes(v.name.toLowerCase())) &&
    animalAgeInDays < parseVaccineAgeToDays(v.age));
  const field = "w-full h-11 px-3.5 bg-white text-gray-900 border border-gray-200 rounded-2xl focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition text-sm font-bold placeholder:text-gray-300 placeholder:font-semibold dark:bg-slate-800 dark:border-slate-700 dark:text-white";
  const label = "block text-xs font-black text-gray-600 dark:text-gray-300 mb-1.5 text-start";
  const tabs: { id: 'history' | 'guide' | 'add'; label: string; count?: number; alert?: boolean }[] = [
    { id: 'history', label: tr("السجل"), count: records.length },
    { id: 'guide', label: tr("التحصينات"), count: untakenVaccines.length, alert: untakenVaccines.length > 0 },
    { id: 'add', label: tr("إضافة") },
  ];

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-paper rounded-sheet w-full max-w-lg shadow-2xl overflow-hidden max-h-[88vh] supports-[height:100dvh]:max-h-[88dvh] flex flex-col dark:bg-slate-900" dir={isEnglish ? 'ltr' : 'rtl'}>
        <div className="home-hero flex justify-between items-center px-4 py-3 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200 shrink-0"><Sym name="vaccine" size={22} /></span>
            <div className="leading-tight min-w-0 text-start">
              <h2 className="text-base font-bold">{tr("السجل الطبي")}</h2>
              <p className="text-[11px] text-white/60 font-semibold mt-0.5 truncate">#{sheep.serialNumber} · {tr(sheep.type)} · {sheep.gender === 'male' ? tr("ذكر") : tr("أنثى")}</p>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition cursor-pointer shrink-0" aria-label={tr("إغلاق")}>
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 shrink-0">
          <div className="flex gap-1 bg-gray-100/80 dark:bg-slate-800 rounded-2xl p-1">
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex-1 h-9 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${activeTab === t.id ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}
              >
                {t.id === 'add' && <Plus size={14} strokeWidth={3} />}
                {t.label}
                {t.count !== undefined && t.count > 0 && (
                  <span className={`min-w-5 h-5 px-1 rounded-full text-[10px] flex items-center justify-center tabular-nums ${t.alert ? 'bg-amber-500 text-white' : 'bg-gray-200 text-gray-600 dark:bg-slate-600 dark:text-gray-200'}`}>{t.count}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 overflow-y-auto custom-scrollbar flex-1">
          {activeTab === 'add' ? (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className={label}>{tr("نوع الإجراء")}</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['vaccine', 'treatment', 'checkup'] as const).map(k => (
                    <button key={k} type="button" onClick={() => setRecordType(k)}
                      className={`h-14 rounded-2xl text-xs font-black border-2 transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${recordType === k ? `${KIND[k].tile} border-current` : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-400'}`}>
                      <Sym name={KIND[k].sym} size={20} />
                      {KIND[k].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={label}>
                  {recordType === 'vaccine' ? tr("اسم اللقاح") : (recordType === 'treatment' ? tr("اسم الدواء") : tr("نتيجة الفحص"))}
                </label>
                <input
                  required={!allowNoName}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={recordType === 'vaccine' ? tr("مثال: معوي، جدري") : recordType === 'treatment' ? tr("مثال: مضاد حيوي") : tr("مثال: سليمة")}
                  className={field}
                />
              </div>

              <div>
                <label className={label}>{tr("التاريخ")}</label>
                <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} text-center tabular-nums`} />
              </div>

              <div>
                <label className={label}>{tr("ملاحظات")} <span className="font-semibold text-gray-400">{tr("(اختياري)")}</span></label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder={tr("مثال: الجرعة، سبب العلاج")}
                  className={`${field} h-auto py-2.5 resize-none font-semibold`}
                ></textarea>
              </div>

              <button
                type="submit"
                className="w-full h-12 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white font-black text-sm rounded-2xl transition shadow-brand cursor-pointer active:scale-[0.98] dark:bg-orange-500 dark:text-slate-950"
              >
                <Check size={20} strokeWidth={3} />
                <span>{tr("حفظ في السجل")}</span>
              </button>
            </form>
          ) : activeTab === 'guide' ? (
            <div className="space-y-4">
              {untakenVaccines.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-black text-amber-700 dark:text-amber-300 px-1 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />{tr("مطلوبة الحين")} · {untakenVaccines.length}
                  </h4>
                  <div className="rounded-2xl bg-white border border-amber-100 divide-y divide-amber-50 overflow-hidden dark:bg-slate-800 dark:border-amber-900/30 dark:divide-slate-700/60">
                    {untakenVaccines.map((v, idx) => (
                      <div key={idx} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-400/10 flex items-center justify-center shrink-0"><Sym name="vaccine" size={18} /></span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-black text-gray-900 dark:text-white leading-snug">{tr(v.name)}</p>
                          <p className="text-[11px] font-semibold text-gray-400 truncate">{tr("من عمر")} {tr(v.age)} · {tr(v.frequency) || tr("مرة واحدة")}</p>
                        </div>
                        <button type="button" onClick={() => handleQuickRegister(v.name)}
                          className="h-8 px-2.5 text-[11px] font-black bg-brand-600 hover:bg-brand-700 text-white rounded-lg transition active:scale-95 whitespace-nowrap cursor-pointer flex items-center gap-1 shrink-0 dark:bg-orange-500 dark:text-slate-950">
                          <Check size={14} strokeWidth={3} />{tr("أخذه اليوم")}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {takenVaccines.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-black text-emerald-700 dark:text-emerald-300 px-1 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />{tr("مأخوذة")} · {takenVaccines.length}
                  </h4>
                  <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                    {takenVaccines.map((v, idx) => (
                      <div key={idx} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 flex items-center justify-center shrink-0"><Check size={18} strokeWidth={3} /></span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-black text-gray-900 dark:text-white leading-snug">{tr(v.name)}</p>
                          <p className="text-[11px] font-semibold text-gray-400 truncate">{tr(v.frequency) || tr("مرة واحدة")}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {upcomingVaccines.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-black text-gray-500 px-1 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-gray-300" />{tr("قادمة")} · {upcomingVaccines.length}
                  </h4>
                  <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                    {upcomingVaccines.map((v, idx) => (
                      <div key={idx} className="flex items-center gap-3 px-3 py-2.5 opacity-80">
                        <span className="w-9 h-9 rounded-xl bg-gray-50 text-gray-400 dark:bg-slate-900 flex items-center justify-center shrink-0"><Sym name="vaccine" size={18} /></span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-gray-700 dark:text-gray-200 truncate">{tr(v.name)}</p>
                          <p className="text-[11px] font-semibold text-gray-400 truncate">{tr("من عمر")} {tr(v.age)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {vaccines.length === 0 && (
                <div className="text-center py-10 rounded-2xl border border-dashed border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-400">{tr("ما في دليل تحصين لهذا النوع")}</div>
              )}
              {vaccines.length > 0 && untakenVaccines.length === 0 && (
                <p className="text-xs font-bold text-emerald-600 text-center">{tr("ما عليه تحصين مطلوب الحين")}</p>
              )}
            </div>
          ) : (
            sorted.length === 0 ? (
              <div className="text-center py-12 rounded-2xl border border-dashed border-gray-200 dark:border-slate-700">
                <p className="text-sm font-bold text-gray-400">{tr("لا توجد سجلات طبية مسجلة")}</p>
                <button onClick={() => setActiveTab('add')} className="mt-3 h-9 px-4 rounded-xl bg-brand-600 text-white text-xs font-black dark:bg-orange-500 dark:text-slate-950">{tr("أضف أول سجل")}</button>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                {sorted.map((rec) => {
                  const k = KIND[rec.type as keyof typeof KIND] || KIND.checkup;
                  return (
                    <div key={rec.id} className="flex items-start gap-3 px-3 py-2.5">
                      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${k.tile}`}><Sym name={k.sym} size={18} /></span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-black text-gray-900 dark:text-white truncate">{rec.name}</p>
                          <span className="text-[11px] font-bold text-gray-400 tabular-nums shrink-0">{fmt(rec.date)}</span>
                        </div>
                        <p className="text-[11px] font-bold text-gray-400">{k.label}</p>
                        {rec.notes && <p className="text-xs font-semibold text-gray-600 dark:text-gray-300 mt-1">{rec.notes}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
