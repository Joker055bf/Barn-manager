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
                <div className="home-hero px-4 py-3 text-white shrink-0">
                    <div className="flex justify-between items-center gap-3">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 shrink-0 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center">
                                <Sym name="summary" size={20} className="text-orange-200" />
                            </div>
                            <h2 className="text-base font-bold">{tr("تفاصيل الأعمار")}</h2>
                        </div>
                        <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                    {statsByType.length > 0 ? (
                        statsByType.map(([breed, { total, males, ageCounts, maleCounts, orderedCategories }], i) => {
                            const cats = orderedCategories.filter(cat => ageCounts[cat] > 0);
                            const tone = ['text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-400/10', 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-400/10', 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-400/10', 'text-violet-700 bg-violet-50 dark:text-violet-300 dark:bg-violet-400/10'][i % 4];
                            return (
                                <button
                                    key={breed}
                                    type="button"
                                    onClick={() => onSelectBreed?.(breed)}
                                    className="w-full text-start bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700/50 shadow-sm p-3 hover:border-brand-200 active:scale-[0.99] transition"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className={`text-xs font-black px-2 py-0.5 rounded-md ${tone}`}>{breed}</span>
                                        <span className="flex items-baseline gap-1">
                                            <span className="text-lg font-black text-gray-900 dark:text-white tabular-nums leading-none">{total}</span>
                                            <span className="text-xs font-bold text-gray-400">{tr("رأس")}</span>
                                        </span>
                                    </div>
                                    <div className="mt-2 rounded-xl border border-gray-100 dark:border-slate-700 overflow-hidden">
                                        <div className="grid grid-cols-[1fr_64px_64px_44px] items-center bg-gray-50 dark:bg-slate-900 px-3 h-7 text-[10.5px] font-black">
                                            <span className="text-gray-400">{tr("العمر")}</span>
                                            <span className="text-center text-sky-600 dark:text-sky-300">♂ {tr("ذكور")}</span>
                                            <span className="text-center text-pink-600 dark:text-pink-300">♀ {tr("إناث")}</span>
                                            <span className="text-end text-gray-400">{tr("الكل")}</span>
                                        </div>
                                        {cats.map(cat => {
                                            const c = ageCounts[cat], m = maleCounts[cat] || 0, f = c - m;
                                            return (
                                                <div key={cat} className="grid grid-cols-[1fr_64px_64px_44px] items-center px-3 h-7 border-t border-gray-50 dark:border-slate-700/60">
                                                    <span className="text-[13px] font-bold text-gray-700 dark:text-gray-200">{cat}</span>
                                                    <span className="flex justify-center">
                                                        <span className={`min-w-7 h-5 px-1.5 rounded-md flex items-center justify-center text-[13px] font-black tabular-nums ${m ? 'bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300' : 'text-gray-300 dark:text-slate-600'}`}>{m || '–'}</span>
                                                    </span>
                                                    <span className="flex justify-center">
                                                        <span className={`min-w-7 h-5 px-1.5 rounded-md flex items-center justify-center text-[13px] font-black tabular-nums ${f ? 'bg-pink-50 text-pink-700 dark:bg-pink-400/10 dark:text-pink-300' : 'text-gray-300 dark:text-slate-600'}`}>{f || '–'}</span>
                                                    </span>
                                                    <span className="text-end text-[13px] font-black text-gray-900 dark:text-white tabular-nums">{c}</span>
                                                </div>
                                            );
                                        })}
                                        <div className="grid grid-cols-[1fr_64px_64px_44px] items-center px-3 h-8 border-t border-gray-100 dark:border-slate-700 bg-gray-50/60 dark:bg-slate-900/60 text-sm font-black">
                                            <span className="text-gray-500 dark:text-gray-400">{tr("المجموع")}</span>
                                            <span className="text-center text-sky-700 dark:text-sky-300 tabular-nums">{males}</span>
                                            <span className="text-center text-pink-700 dark:text-pink-300 tabular-nums">{total - males}</span>
                                            <span className="text-end text-gray-900 dark:text-white tabular-nums">{total}</span>
                                        </div>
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

                <div className="py-2 px-5 text-center text-[11px] font-bold text-gray-400 dark:text-slate-500 border-t border-gray-100 dark:border-slate-800 shrink-0">
                    {tr("اضغط على النوع لسجل الإنتاج المفصّل")}
                </div>
            </div>
        </div>
    );
};
