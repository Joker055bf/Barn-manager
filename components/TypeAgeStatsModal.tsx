import React, { useMemo } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Sym } from './Sym';
import { Sheep } from '../types';
import { getAnimalAgeLabel, getPossibleAgeLabels } from '../utils/animalHelpers';

import { tr, isEnglish } from '../constants/i18n';

interface TypeAgeStatsModalProps {
    isOpen: boolean;
    onClose: () => void;
    sheep: Sheep[];
    onSelectBreed?: (breed: string) => void;
}

export const TypeAgeStatsModal: React.FC<TypeAgeStatsModalProps> = ({ isOpen, onClose, sheep, onSelectBreed }) => {
    const statsByType = useMemo(() => {
        // Group sheep by type/breed
        const grouped: Record<string, { total: number; males: number; ageCounts: Record<string, number>; maleCounts: Record<string, number>; orderedCategories: string[] }> = {};

        sheep.forEach((s) => {
            const typeLabel = s.type;
            const ageLabel = getAnimalAgeLabel(s.birthDate, s.type, s.gender);

            if (!grouped[typeLabel]) {
                // Get all possible age labels for this animal type to ensure proper sorting
                const maleLabels = getPossibleAgeLabels(typeLabel, 'male');
                const femaleLabels = getPossibleAgeLabels(typeLabel, 'female');

                // Merge unique labels in order
                const allLabelsSet = new Set([...maleLabels, ...femaleLabels, 'طفل', 'جذع', 'ثني', 'رباع', 'سداس', 'تام']);
                const orderedCategories = Array.from(allLabelsSet);

                grouped[typeLabel] = {
                    total: 0,
                    males: 0,
                    ageCounts: {},
                    maleCounts: {},
                    orderedCategories
                };
            }

            grouped[typeLabel].total += 1;
            grouped[typeLabel].ageCounts[ageLabel] = (grouped[typeLabel].ageCounts[ageLabel] || 0) + 1;
            if (s.gender === 'male') {
                grouped[typeLabel].males += 1;
                grouped[typeLabel].maleCounts[ageLabel] = (grouped[typeLabel].maleCounts[ageLabel] || 0) + 1;
            }
        });

        return Object.entries(grouped).sort((a, b) => b[1].total - a[1].total);
    }, [sheep]);

    if (!isOpen) return null;

    return (
        <div className="modal-backdrop fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
            <div className="bg-paper rounded-sheet w-full max-w-lg max-h-[85vh] supports-[height:100dvh]:max-h-[85dvh] shadow-2xl flex flex-col overflow-hidden animate-scale-in dark:bg-slate-900 border border-gray-100/10">
                {/* Header */}
                <div className="home-hero px-5 py-4 text-white shrink-0">
                    <div className="flex justify-between items-center gap-3">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 shrink-0 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center">
                                <Sym name="summary" size={20} className="text-orange-200" />
                            </div>
                            <h2 className="text-lg font-bold">{tr("تفاصيل الأعمار")}</h2>
                        </div>
                        <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                    {statsByType.length > 0 ? (
                        statsByType.map(([breed, { total, males, ageCounts, maleCounts, orderedCategories }], i) => {
                            const cats = orderedCategories.filter(cat => ageCounts[cat] > 0);
                            const max = Math.max(1, ...cats.map(c => ageCounts[c]));
                            const tone = ['text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-400/10', 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-400/10', 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-400/10', 'text-violet-700 bg-violet-50 dark:text-violet-300 dark:bg-violet-400/10'][i % 4];
                            return (
                                <button
                                    key={breed}
                                    type="button"
                                    onClick={() => onSelectBreed?.(breed)}
                                    className="w-full text-start bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700/50 shadow-sm p-4 hover:border-brand-200 active:scale-[0.99] transition"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className={`text-sm font-black px-2.5 py-1 rounded-lg ${tone}`}>{breed}</span>
                                        <span className="flex items-baseline gap-1">
                                            <span className="text-2xl font-black text-gray-900 dark:text-white tabular-nums leading-none">{total}</span>
                                            <span className="text-xs font-bold text-gray-400">{tr("رأس")}</span>
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 mt-2 text-[11px] font-bold">
                                        <span className="flex items-center gap-1 text-sky-600 dark:text-sky-300"><span className="w-2 h-2 rounded-sm bg-sky-500" />♂ {tr("ذكور")} <b className="tabular-nums">{males}</b></span>
                                        <span className="flex items-center gap-1 text-pink-600 dark:text-pink-300"><span className="w-2 h-2 rounded-sm bg-pink-500" />♀ {tr("إناث")} <b className="tabular-nums">{total - males}</b></span>
                                    </div>
                                    <div className="mt-3 space-y-1.5">
                                        {cats.map(cat => {
                                            const c = ageCounts[cat], m = maleCounts[cat] || 0;
                                            return (
                                                <div key={cat} className="flex items-center gap-2.5">
                                                    <span className="w-11 shrink-0 text-xs font-bold text-gray-600 dark:text-gray-300">{cat}</span>
                                                    <span className="flex-1 h-2.5 rounded-full bg-gray-100 dark:bg-slate-900 overflow-hidden">
                                                        <span className="flex h-full rounded-full overflow-hidden" style={{ width: `${(c / max) * 100}%` }}>
                                                            <span className="bg-sky-500 h-full" style={{ width: `${(m / c) * 100}%` }} />
                                                            <span className="bg-pink-500 h-full flex-1" />
                                                        </span>
                                                    </span>
                                                    <span className="w-6 shrink-0 text-end text-xs font-black text-gray-900 dark:text-white tabular-nums">{c}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </button>
                            );
                        })
                    ) : (
                        <div className="flex flex-col items-center justify-center py-16 text-center text-gray-400 dark:text-slate-500">
                            <AlertCircle size={40} className="mb-3 opacity-40 shrink-0" />
                            <p className="font-bold text-sm">{tr("لا يتوفر حلال في الوقت الحالي لحساب إحصائيات الأعمار.")}</p>
                        </div>
                    )}
                </div>

                <div className="py-2.5 px-5 text-center text-[11px] font-bold text-gray-400 dark:text-slate-500 border-t border-gray-100 dark:border-slate-800 shrink-0">
                    {tr("اضغط على النوع لسجل الإنتاج المفصّل")}
                </div>
            </div>
        </div>
    );
};
