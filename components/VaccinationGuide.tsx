import React, { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { Sym } from './Sym';
import { Sheep } from '../types';
import { getAnimalMetadata } from '../utils/animalHelpers';
import { translations } from '../constants/translations';

import { tr, appLocale } from '../constants/i18n';

interface VaccinationGuideProps {
  sheepList?: Sheep[];
  animalType?: string;
  language?: 'ar' | 'en';
}

export const VaccinationGuide: React.FC<VaccinationGuideProps> = ({ sheepList = [], animalType = 'sheep', language = 'ar' }) => {
  const t = translations[language];

  const [activeTab, setActiveTab] = useState<'log' | 'guide'>('log');
  const [searchTerm, setSearchTerm] = useState('');
  const metadata = getAnimalMetadata(animalType);
  const vaccines = metadata.vaccines;

  // Flatten and filter medical records
  const medicalHistory = useMemo(() => {
    return sheepList.flatMap(s =>
      (s.medicalRecords || [])
        // Exclude miscarriage/abortion/false pregnancy records from logs
        .filter(r => r.name !== 'سقط الحمل (إجهاض)' && !r.name.includes('إجهاض') && !r.name.includes('حمل كاذب') && !r.name.includes('سقط'))
        .map(r => ({
          recordId: r.id,
          sheepId: s.id,
          serialNumber: s.serialNumber,
          sheepType: s.type,
          tagColor: s.tagColor, // Map the tag color
          type: r.type, // vaccine, treatment, checkup
          name: r.name,
          date: r.date,
          notes: r.notes
        }))
    ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [sheepList]);

  const [kind, setKind] = useState<'all' | 'vaccine' | 'treatment' | 'checkup'>('all');
  const KIND = {
    vaccine: { label: tr("تحصين"), sym: 'vaccine', tile: 'bg-violet-50 text-violet-600 dark:bg-violet-400/10 dark:text-violet-300', chip: 'bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-300' },
    treatment: { label: tr("علاج"), sym: 'treatment', tile: 'bg-sky-50 text-sky-600 dark:bg-sky-400/10 dark:text-sky-300', chip: 'bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300' },
    checkup: { label: tr("فحص"), sym: 'data', tile: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-300', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300' },
  } as const;
  const kOf = (t: string) => KIND[t as keyof typeof KIND] || KIND.checkup;
  const q = searchTerm.trim();
  const filteredHistory = medicalHistory.filter(item =>
    (kind === 'all' || item.type === kind) &&
    (!q || item.serialNumber.includes(q) || item.name.includes(q) || (item.notes || '').includes(q))
  );
  const count = (k: string) => k === 'all' ? medicalHistory.length : medicalHistory.filter(r => r.type === k).length;
  const toDate = (d?: string) => { const x = new Date(d && !d.includes('T') ? `${d}T00:00:00` : d || 0); return isNaN(x.getTime()) ? null : x; };
  const groups = useMemo(() => {
    const out: { key: string; label: string; items: typeof filteredHistory }[] = [];
    filteredHistory.forEach(r => {
      const d = toDate(r.date);
      const key = d ? `${d.getFullYear()}-${d.getMonth()}` : '?';
      let g = out.find(x => x.key === key);
      if (!g) { g = { key, label: d ? d.toLocaleDateString(`${appLocale}-u-nu-latn`, { month: 'long', year: 'numeric' }) : '-', items: [] }; out.push(g); }
      g.items.push(r);
    });
    return out;
  }, [filteredHistory]);

  return (
    <div className="max-w-2xl mx-auto space-y-3 animate-fade-in pb-4">
      {/* Tab Switcher */}
      <div className="flex gap-1 bg-gray-100/80 dark:bg-slate-800 rounded-2xl p-1">
        {([
          { id: 'log', label: language === 'en' ? 'Operation Log' : tr("سجل العمليات"), n: medicalHistory.length },
          { id: 'guide', label: language === 'en' ? 'Vaccination Guide' : tr("دليل التحصين"), n: vaccines.length },
        ] as const).map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`flex-1 h-10 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition ${activeTab === t.id ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
            <Sym name={t.id === 'log' ? 'data' : 'vaccine'} size={16} />
            {t.label}
            <span className="min-w-5 h-5 px-1 rounded-full text-[10px] flex items-center justify-center tabular-nums bg-gray-200 text-gray-600 dark:bg-slate-600 dark:text-gray-200">{t.n}</span>
          </button>
        ))}
      </div>

      {activeTab === 'guide' && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold text-gray-400 px-1 text-start">{tr("الجدول الاسترشادي للتحصينات الدورية للأغنام والماعز")}</p>
          {vaccines.map((v, idx) => (
            <div key={idx} className="bg-white rounded-2xl border border-gray-100 p-3 flex items-start gap-3 dark:bg-slate-800 dark:border-slate-700">
              <span className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-400/10 dark:text-violet-300 flex items-center justify-center shrink-0"><Sym name="vaccine" size={20} /></span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-black text-gray-900 dark:text-white leading-snug text-start">{tr(v.name)}</p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 dark:bg-slate-900 dark:text-gray-300">{tr("من عمر")} {tr(v.age)}</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-300">{tr(v.frequency) || tr("مرة واحدة")}</span>
                </div>
                {v.notes && <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mt-1.5 text-start leading-relaxed">{tr(v.notes)}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'log' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
            <input
              type="text"
              placeholder={tr("ابحث برقم الرأس أو اسم الدواء")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-11 ps-10 pe-4 bg-white border border-gray-200 rounded-2xl text-sm font-bold focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition dark:bg-slate-800 dark:border-slate-700 dark:text-white placeholder:text-gray-300 placeholder:font-semibold"
            />
          </div>
          <div className="flex gap-1.5">
            {(['all', 'vaccine', 'treatment', 'checkup'] as const).map(k => (
              <button key={k} onClick={() => setKind(k)}
                className={`flex-1 h-9 rounded-full text-xs font-black border transition flex items-center justify-center gap-1 ${kind === k ? 'bg-brand-600 border-brand-600 text-white dark:bg-orange-500 dark:border-orange-500 dark:text-slate-950' : 'bg-white border-gray-200 text-gray-600 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300'}`}>
                {k === 'all' ? tr("الكل") : KIND[k].label}
                <span className={`text-[10px] tabular-nums ${kind === k ? 'opacity-70' : 'text-gray-400'}`}>{count(k)}</span>
              </button>
            ))}
          </div>

          {medicalHistory.length === 0 ? (
            <div className="text-center py-14 rounded-2xl border border-dashed border-gray-200 dark:border-slate-700">
              <p className="text-sm font-black text-gray-500 dark:text-gray-300">{tr("لا يوجد سجلات حتى الآن")}</p>
              <p className="text-xs text-gray-400 mt-1 font-bold">{tr("ابدأ بإضافة تحصين أو علاج من بطاقة الحيوان")}</p>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="text-center py-10 text-sm font-bold text-gray-400">{tr("عذراً، لم نجد نتائج تطابق بحثك...")}</div>
          ) : (
            groups.map(g => (
              <section key={g.key} className="space-y-1.5">
                <h4 className="text-xs font-black text-gray-500 dark:text-gray-400 px-1 text-start">{g.label} <span className="text-gray-300">· {g.items.length}</span></h4>
                <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                  {g.items.map(r => {
                    const k = kOf(r.type);
                    const d = toDate(r.date);
                    return (
                      <div key={`${r.sheepId}-${r.recordId}`} className="flex items-start gap-3 px-3 py-2.5">
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${k.tile}`}><Sym name={k.sym} size={18} /></span>
                        <div className="flex-1 min-w-0 text-start">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-black text-gray-900 dark:text-white leading-snug">{r.name}</p>
                            <span className="text-[11px] font-bold text-gray-400 tabular-nums shrink-0">{d ? d.toLocaleDateString('en-GB') : ''}</span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="inline-flex items-center gap-1 text-[11px] font-black text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-slate-900 px-1.5 py-0.5 rounded-md tabular-nums">
                              <span className="w-2 h-2 rounded-full border border-black/10" style={{ backgroundColor: r.tagColor || '#9CA3AF' }} />#{r.serialNumber}
                            </span>
                            <span className="text-[11px] font-bold text-gray-400">{tr(r.sheepType)}</span>
                            <span className={`text-[10.5px] font-black px-1.5 py-0.5 rounded-md ${k.chip}`}>{k.label}</span>
                          </div>
                          {r.notes && r.notes !== 'تسجيل سريع' && <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mt-1">{r.notes}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
};
