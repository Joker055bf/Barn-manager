import React, { useMemo, useState, useEffect } from 'react';
import { X, Search, ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
import { Activity } from './symIcons';
import { Sym } from './Sym';
import { Sheep, Pen } from '../types';
import { getAnimalAgeLabel, getPossibleAgeLabels } from '../utils/animalHelpers';
import { db } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { AnimalRegistryProfile } from './AnimalRegistryProfile';

import { tr, isEnglish } from '../constants/i18n';

interface ProductionStatsProps {
    isOpen: boolean;
    onClose: () => void;
    allSheep: Sheep[];
    // Every animal on the farm (any barn, incl. sold/dead) — used to find a mother's offspring
    lineageSheep?: Sheep[];
    pens: Pen[];
    ownerId?: string | null;
    onLogActivity?: (action: string, detail: string) => Promise<void>;
    initialType?: string | null;
}

// Check if child (<= 6 months) - Used to filter mothers
const isChild = (birthDateStr?: string) => {
    if (!birthDateStr) return false;
    const birth = new Date(birthDateStr);
    const now = new Date();
    let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
    if (now.getDate() < birth.getDate()) months--;
    return months <= 6;
};

// Precise Age Helper
const calculateExactAge = (birthDateStr?: string) => {
    if (!birthDateStr) return '-';
    const birth = new Date(birthDateStr);
    const now = new Date();

    let years = now.getFullYear() - birth.getFullYear();
    let months = now.getMonth() - birth.getMonth();
    let days = now.getDate() - birth.getDate();

    if (days < 0) {
        months--;
        days += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    }
    if (months < 0) {
        years--;
        months += 12;
    }

    const parts = [];
    if (years > 0) parts.push(tr("{0} سنة", years));
    if (months > 0) parts.push(tr("{0} شهر", months));
    if (days > 0) parts.push(tr("{0} يوم", days));

    return parts.length > 0 ? parts.join(tr(' و ')) : tr('اليوم');
};


export const ProductionStats: React.FC<ProductionStatsProps> = ({ isOpen, onClose, allSheep, lineageSheep, pens, ownerId, onLogActivity, initialType }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedType, setSelectedType] = useState<string | null>(null);
    const [selectedMotherForDetails, setSelectedMotherForDetails] = useState<any | null>(null);
    const [selectedAgeClassBreakdown, setSelectedAgeClassBreakdown] = useState<{ gender: 'male' | 'female', ageClass: string, animals: Sheep[] } | null>(null);
    const [isMothersOpen, setIsMothersOpen] = useState(false);
    const [viewingRegistryAnimal, setViewingRegistryAnimal] = useState<Sheep | null>(null);

    // Reset state when opening
    useEffect(() => {
        if (isOpen) {
            setSearchTerm('');
            setSelectedType(initialType || null);
            setSelectedMotherForDetails(null);
            setSelectedAgeClassBreakdown(null);
            setIsMothersOpen(false);
            setViewingRegistryAnimal(null);
        }
    }, [isOpen, initialType]);

    // Filter active sheep (exclude mortality/sold)
    const activeSheep = useMemo(() => {
        return allSheep.filter(s => !s.penId?.includes('mortality') && !s.penId?.includes('sold'));
    }, [allSheep]);

    // 1. Calculate General Stats (Counts by Type)
    const statsByType = useMemo(() => {
        const stats: Record<string, number> = {};
        activeSheep.forEach(sheep => {
            stats[sheep.type] = (stats[sheep.type] || 0) + 1;
        });
        return stats;
    }, [activeSheep]);

    // 2. Filter data for Selected Type
    const selectedTypeSheep = useMemo(() => {
        if (!selectedType) return [];
        return activeSheep.filter(s => s.type === selectedType);
    }, [activeSheep, selectedType]);

    // 3. Detailed Breakdown Logic (for Selected Type)
    const detailedStats = useMemo(() => {
        if (!selectedType) return null;

        const males = selectedTypeSheep.filter(s => s.gender === 'male');
        const females = selectedTypeSheep.filter(s => s.gender === 'female');

        const classify = (list: Sheep[], gender: 'male' | 'female') => {
            // Dynamic grouping
            const possibleLabels = getPossibleAgeLabels(selectedType, gender);

            // Initialize with all possible labels
            const counts: Record<string, number> = {};
            const animalsByClass: Record<string, Sheep[]> = {};

            possibleLabels.forEach(label => {
                counts[label] = 0;
                animalsByClass[label] = [];
            });

            // Distribute animals
            list.forEach(s => {
                const cls = getAnimalAgeLabel(s.birthDate, s.type, s.gender);
                // Only count if it matches one of our expected labels (or handle 'Unknown')
                if (counts.hasOwnProperty(cls)) {
                    counts[cls]++;
                    animalsByClass[cls].push(s);
                } else {
                    // Fallback for 'Unknown' or mismatch labels
                    const unknownLabel = 'بدون تاريخ ميلاد';
                    counts[unknownLabel] = (counts[unknownLabel] || 0) + 1;
                    if (!animalsByClass[unknownLabel]) animalsByClass[unknownLabel] = [];
                    animalsByClass[unknownLabel].push(s);
                }
            });

            return { counts, animalsByClass };
        };

        return {
            male: {
                total: males.length,
                data: classify(males, 'male')
            },
            female: {
                total: females.length,
                data: classify(females, 'female')
            }
        };
    }, [selectedTypeSheep, selectedType]);


    // 4. Calculate Mothers Production Logic (for Selected Type)
    const mothersData = useMemo(() => {
        if (!selectedType) return [];

        // Filter potential mothers: Females AND NOT Children (Adults of selected type)
        const females = selectedTypeSheep.filter(s => s.gender === 'female' && !isChild(s.birthDate));

        const data = females.map(female => {
            // Find all children of this female
            // Offspring may live in another barn or have been sold/died since — they still count as births
            const children = (lineageSheep || allSheep).filter(s => s.motherId && s.id !== female.id && (s.motherId === female.id || (s.motherId === female.serialNumber && s.type === female.type)));

            // Collect birth dates from children's DOB
            const birthDates = children
                .map(c => c.birthDate)
                .filter(d => d) // remove empty dates
                .sort((a, b) => new Date(b).getTime() - new Date(a).getTime()); // Descending

            return {
                ...female,
                totalBirths: children.length,
                birthDates: birthDates,
                childrenDetails: children.sort((a, b) => new Date(b.birthDate || 0).getTime() - new Date(a.birthDate || 0).getTime()),
                isProductive: children.length > 0
            };
        });

        // Sort: Productive first, then by max births
        return data.sort((a, b) => b.totalBirths - a.totalBirths);
    }, [selectedTypeSheep, selectedType, lineageSheep, allSheep]);

    const filteredMothers = mothersData.filter(m =>
        m.serialNumber.includes(searchTerm) ||
        (m.nickname && m.nickname.includes(searchTerm))
    );

    const productiveCount = mothersData.filter(m => m.isProductive).length;

    // Helper to get pen name
    const getPenName = (penId: string) => {
        const pen = pens.find(p => p.id === penId);
        return pen ? pen.name : 'غير محدد';
    }

    if (!isOpen) return null;

    const handleBack = () => {
        if (selectedMotherForDetails) {
            setSelectedMotherForDetails(null);
        } else if (selectedAgeClassBreakdown) {
            setSelectedAgeClassBreakdown(null);
        } else if (selectedType) {
            setSelectedType(null);
        }
    };

    return (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div className="bg-paper rounded-sheet w-full max-w-3xl shadow-2xl overflow-hidden max-h-[85vh] supports-[height:100dvh]:max-h-[85dvh] flex flex-col dark:bg-slate-900">

                {/* Header - Compact */}
                <div className="home-hero flex justify-between items-center gap-2 px-4 py-3.5 text-white flex-shrink-0" dir={isEnglish ? 'ltr' : 'rtl'}>
                    <div className="flex items-center gap-2 min-w-0">
                        {(selectedType || selectedMotherForDetails || selectedAgeClassBreakdown) && (
                            <button
                                onClick={handleBack}
                                className="flex items-center gap-1 px-2.5 h-8 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-all shrink-0 me-1.5"
                                title={tr("رجوع")}
                            >
                                <ArrowRight size={10} className="stroke-[3]" />
                                <span>{tr("رجوع")}</span>
                            </button>
                        )}
                        <h2 className="text-[15px] font-bold text-white flex items-center gap-1.5 min-w-0">
                            <Activity size={18} className="text-orange-200 shrink-0" />
                            <span className="truncate">{tr("سجل الإنتاج والإحصائيات")}</span>
                            {selectedType && <span className="shrink-0 text-xs bg-white/15 text-white px-2 py-0.5 rounded-lg font-semibold">{selectedType}</span>}
                        </h2>
                    </div>
                    <button onClick={onClose} className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
                        <X size={18} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5 custom-scrollbar relative">

                    {/* VIEW 1: Overview - Type Selection */}
                    {!selectedType && (
                        <div className="animate-fade-in">
                            <h3 className="text-xs font-black text-gray-500 dark:text-gray-400 mb-2.5 text-start">{tr("اختر النوع للعرض")}</h3>
                            {(() => {
                                const entries = (Object.entries(statsByType) as [string, number][]).sort((x, y) => y[1] - x[1]);
                                const total = entries.reduce((n, [, c]) => n + c, 0) || 1;
                                const TONES = ['text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-400/10', 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-400/10', 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-400/10', 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-400/10', 'text-violet-700 bg-violet-50 dark:text-violet-300 dark:bg-violet-400/10'];
                                if (!entries.length) return <div className="py-12 text-center text-gray-400 text-sm">{tr("لا توجد بيانات")}</div>;
                                return (
                                    <div className="grid grid-cols-2 gap-2.5">
                                        {entries.map(([type, count], i) => {
                                            const males = activeSheep.filter(x => x.type === type && x.gender === 'male').length;
                                            const females = count - males;
                                            return (
                                                <button
                                                    key={type}
                                                    onClick={() => setSelectedType(type)}
                                                    className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm hover:shadow-md hover:border-brand-200 active:scale-[0.98] transition text-start"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className={`text-xs font-black px-2 py-1 rounded-lg ${TONES[i % TONES.length]}`}>{type}</span>
                                                        <span className="text-[11px] font-bold text-gray-400 tabular-nums">{Math.round((count / total) * 100)}%</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1 mt-2.5">
                                                        <span className="text-3xl font-black text-gray-900 dark:text-white tabular-nums leading-none">{count}</span>
                                                        <span className="text-xs font-bold text-gray-400">{tr("رأس")}</span>
                                                    </div>
                                                    <div className="flex h-1.5 rounded-full overflow-hidden bg-gray-100 dark:bg-slate-800 mt-3">
                                                        <span className="bg-sky-500" style={{ width: `${(males / (count || 1)) * 100}%` }} />
                                                        <span className="bg-pink-500" style={{ width: `${(females / (count || 1)) * 100}%` }} />
                                                    </div>
                                                    <div className="flex justify-between mt-1.5 text-[11px] font-bold tabular-nums">
                                                        <span className="text-sky-600 dark:text-sky-300">♂ {males}</span>
                                                        <span className="text-pink-600 dark:text-pink-300">♀ {females}</span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                        </div>
                    )}

                    {/* VIEW 2: Detailed Stats for Selected Type */}
                    {selectedType && !selectedMotherForDetails && !selectedAgeClassBreakdown && detailedStats && (
                        <div className="animate-slide-in-right space-y-5">


                            {/* ages: one small column chart, males and females stacked */}
                            {(() => {
                                const m = detailedStats.male, f = detailedStats.female;
                                const classes = Object.keys(m.data.counts);
                                const max = Math.max(1, ...classes.map(c => Math.max(m.data.counts[c] || 0, f.data.counts[c] || 0)));
                                const open = (g: 'male' | 'female', cls: string) => {
                                    const st = g === 'male' ? m : f;
                                    if ((st.data.counts[cls] || 0) > 0) setSelectedAgeClassBreakdown({ gender: g, ageClass: cls, animals: st.data.animalsByClass[cls] });
                                };
                                return (
                                    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm px-4 pt-3 pb-2.5">
                                        <div className="flex items-center justify-between mb-2">
                                            <h4 className="font-black text-sm text-gray-800 dark:text-gray-100">{tr("الأعمار")}</h4>
                                            <div className="flex items-center gap-3 text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />♂ {tr("ذكور")} <b className="text-gray-900 dark:text-white tabular-nums">{m.total}</b></span>
                                                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-pink-500" />♀ {tr("إناث")} <b className="text-gray-900 dark:text-white tabular-nums">{f.total}</b></span>
                                            </div>
                                        </div>
                                        <div className="flex items-end gap-1 h-28">
                                            {classes.map(cls => {
                                                const mc = m.data.counts[cls] || 0, fc = f.data.counts[cls] || 0;
                                                const bar = (g: 'male' | 'female', c: number) => (
                                                    <div className="w-3 sm:w-3.5 h-full flex flex-col items-center justify-end">
                                                        <span className={`text-[10.5px] font-black tabular-nums mb-0.5 ${c ? (g === 'male' ? 'text-sky-600 dark:text-sky-300' : 'text-pink-600 dark:text-pink-300') : 'text-gray-300 dark:text-slate-600'}`}>{c}</span>
                                                        <button
                                                            type="button"
                                                            disabled={!c}
                                                            onClick={() => open(g, cls)}
                                                            title={`${g === 'male' ? tr("ذكور") : tr("إناث")} · ${cls}: ${c}`}
                                                            className={`w-full rounded-t-[4px] transition enabled:hover:brightness-110 ${c ? (g === 'male' ? 'bg-sky-500' : 'bg-pink-500') : 'bg-gray-100 dark:bg-slate-800'}`}
                                                            style={{ height: `${c ? Math.max(6, (c / max) * 80) : 3}px` }}
                                                        />
                                                    </div>
                                                );
                                                return (
                                                    <div key={cls} className="flex-1 min-w-0 h-full flex items-end justify-center gap-[3px]">
                                                        {bar('male', mc)}
                                                        {bar('female', fc)}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <div className="flex gap-1 mt-1 border-t border-gray-100 dark:border-slate-800 pt-1">
                                            {classes.map(cls => (
                                                <span key={cls} className="flex-1 text-center text-[10.5px] font-bold text-gray-500 dark:text-gray-400">{cls}</span>
                                            ))}
                                        </div>
                                    </section>
                                );
                            })()}

                            {/* mothers' production */}
                            {(() => {
                                const statusChip = (st?: string) =>
                                    st === 'pregnant' ? { label: tr("مضرع"), cls: 'bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300' }
                                    : st === 'mother' ? { label: tr("ام مرضعه"), cls: 'bg-pink-50 text-pink-700 dark:bg-pink-400/10 dark:text-pink-300' }
                                    : { label: tr("غير مضرع"), cls: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300' };
                                const pregnant = filteredMothers.filter((m: any) => m.reproductionStatus === 'pregnant').length;
                                return (
                                    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm overflow-hidden">
                                        <button
                                            onClick={() => setIsMothersOpen(!isMothersOpen)}
                                            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-start"
                                            aria-expanded={isMothersOpen}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="w-8 h-8 rounded-lg bg-pink-50 text-pink-600 flex items-center justify-center shrink-0 dark:bg-pink-400/10 dark:text-pink-300">
                                                    <Sym name="weaning" size={18} />
                                                </span>
                                                <div className="min-w-0">
                                                    <h3 className="font-black text-sm text-gray-800 dark:text-gray-100">{tr("إنتاج الأمهات")}</h3>
                                                    <p className="text-[11px] font-bold text-gray-400 mt-0.5 tabular-nums">
                                                        {tr("{0} منتجة", productiveCount)} · {tr("{0} مضرع", pregnant)} · {tr("{0} أم", filteredMothers.length)}
                                                    </p>
                                                </div>
                                            </div>
                                            <ChevronDown size={20} className={`text-gray-400 shrink-0 transition-transform duration-300 ${isMothersOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {isMothersOpen && (
                                            <div className="border-t border-gray-100 dark:border-slate-800 animate-fade-in">
                                                <div className="px-3 py-2">
                                                    <div className="relative">
                                                        <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                                        <input
                                                            type="text"
                                                            placeholder={tr("ابحث برقم الأم أو كنيتها")}
                                                            value={searchTerm}
                                                            onChange={e => setSearchTerm(e.target.value)}
                                                            className="w-full ps-9 pe-3 h-9 bg-gray-50 border border-gray-100 rounded-xl text-sm outline-none focus:border-brand-400 focus:bg-white transition dark:bg-slate-800 dark:border-slate-700 dark:text-gray-100"
                                                        />
                                                    </div>
                                                </div>
                                                <ul className="max-h-[320px] overflow-y-auto no-scrollbar divide-y divide-gray-50 dark:divide-slate-800">
                                                    {filteredMothers.map((mother: any) => {
                                                        const chip = statusChip(mother.reproductionStatus);
                                                        const has = mother.birthDates.length > 0;
                                                        return (
                                                            <li key={mother.id} className="flex items-center gap-2.5 px-4 py-1.5">
                                                                <span
                                                                    className={`w-2.5 h-2.5 rounded-full shrink-0 border ${mother.tagColor ? 'border-black/10' : 'border-dashed border-gray-300'}`}
                                                                    style={{ backgroundColor: mother.tagColor || 'transparent' }}
                                                                />
                                                                <button onClick={() => setViewingRegistryAnimal(mother)} className="min-w-0 flex-1 text-start">
                                                                    <span className="flex items-baseline gap-1.5 min-w-0">
                                                                        <span className="font-black text-[13px] text-gray-900 dark:text-white tabular-nums">{mother.serialNumber}</span>
                                                                        <span className="text-[11px] font-semibold text-gray-400 truncate">{tr(getAnimalAgeLabel(mother.birthDate, mother.type, mother.gender))}{mother.nickname ? ` · ${mother.nickname}` : ''}</span>
                                                                    </span>
                                                                </button>
                                                                <span className={`w-[68px] shrink-0 text-center text-[11px] font-bold py-1 rounded-md whitespace-nowrap ${chip.cls}`}>{chip.label}</span>
                                                                <button
                                                                    disabled={!has}
                                                                    onClick={() => setSelectedMotherForDetails(mother)}
                                                                    className={`h-7 w-[64px] shrink-0 rounded-md text-[11px] font-black flex items-center justify-center gap-1 tabular-nums transition ${has ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-300' : 'bg-gray-50 text-gray-300 dark:bg-slate-800 dark:text-slate-600'}`}
                                                                    title={tr("سجل الولادات")}
                                                                >
                                                                    {tr("{0} ولادة", mother.totalBirths)}
                                                                    {has && <ChevronRight size={12} className="rtl:rotate-180" />}
                                                                </button>
                                                            </li>
                                                        );
                                                    })}
                                                    {filteredMothers.length === 0 && (
                                                        <li className="px-4 py-8 text-center text-gray-400 text-xs font-bold">{tr("لا نتائج")}</li>
                                                    )}
                                                </ul>
                                            </div>
                                        )}
                                    </section>
                                );
                            })()}
                        </div>
                    )}

                    {/* VIEW 3: Detailed Age Class Breakdown (New) */}
                    {selectedAgeClassBreakdown && (
                        <div className="animate-slide-in-right space-y-5">


                            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                                <div className="p-4 border-b border-gray-100 bg-paper/50 flex justify-between items-center">
                                    <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                        {selectedAgeClassBreakdown.gender === 'male' ? tr("ذكور") : tr("إناث")} - {selectedAgeClassBreakdown.ageClass}
                                    </h3>
                                    <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded-lg text-xs font-bold">{selectedAgeClassBreakdown.animals.length} {tr("رأس")}</span>
                                </div>

                                <div className="max-h-[500px] overflow-y-auto">
                                    <table className="w-full text-start">
                                        <thead className="bg-paper text-gray-400 text-xs font-medium sticky top-0">
                                            <tr>
                                                <th className="px-4 py-3 font-normal">{tr("الرقم")}</th>
                                                <th className="px-4 py-3 font-normal">{tr("اللون")}</th>
                                                <th className="px-4 py-3 font-normal">{tr("العمر")}</th>
                                                <th className="px-4 py-3 font-normal">{tr("المكان")}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50 text-xs">
                                            {selectedAgeClassBreakdown.animals.map((s) => (
                                                <tr key={s.id} onClick={() => setViewingRegistryAnimal(s)} className="hover:bg-paper transition-colors cursor-pointer">
                                                    <td className="px-4 py-3 font-bold text-gray-800">{s.serialNumber}</td>
                                                    <td className="px-4 py-3">
                                                        {s.tagColor ? (
                                                            <div className="flex items-center gap-1">
                                                                <div className="w-4 h-4 rounded-full border border-gray-200 shadow-sm" style={{ backgroundColor: s.tagColor }}></div>
                                                                {/* <span className="text-gray-500 text-xs">{s.tagColor}</span> */}
                                                            </div>
                                                        ) : (
                                                            <span className="text-gray-300">-</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-600 font-medium text-[12.5px]">{calculateExactAge(s.birthDate)}</td>
                                                    <td className="px-4 py-3 text-gray-600 font-medium">{getPenName(s.penId)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}


                    {/* VIEW 4: Detailed Birth Record for Selected Mother */}
                    {selectedMotherForDetails && (
                        <div className="animate-slide-in-right space-y-5">


                            {(() => {
                                const mom = selectedMotherForDetails;
                                const kids: Sheep[] = mom.childrenDetails || [];
                                const males = kids.filter(k => k.gender === 'male').length;
                                return (
                                    <div className="space-y-3">
                                        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm p-4">
                                            <div className="flex items-center gap-3">
                                                <span className="w-11 h-11 rounded-xl bg-pink-50 text-pink-600 dark:bg-pink-400/10 dark:text-pink-300 flex items-center justify-center shrink-0">
                                                    <Sym name="weaning" size={24} />
                                                </span>
                                                <button onClick={() => setViewingRegistryAnimal(mom)} className="flex-1 min-w-0 text-start">
                                                    <span className="flex items-center gap-1.5">
                                                        {mom.tagColor && <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: mom.tagColor }} />}
                                                        <span className="font-black text-lg text-gray-900 dark:text-white tabular-nums leading-none">#{mom.serialNumber}</span>
                                                    </span>
                                                    <span className="block text-xs font-semibold text-gray-400 mt-1">{tr("الأم")} · {tr(getAnimalAgeLabel(mom.birthDate, mom.type, mom.gender))}</span>
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 mt-3">
                                                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-400/10 py-2 text-center">
                                                    <div className="text-lg font-black text-emerald-700 dark:text-emerald-300 tabular-nums leading-none">{mom.totalBirths}</div>
                                                    <div className="text-[10.5px] font-bold text-emerald-700/70 dark:text-emerald-300/70 mt-1">{tr("المواليد")}</div>
                                                </div>
                                                <div className="rounded-xl bg-sky-50 dark:bg-sky-400/10 py-2 text-center">
                                                    <div className="text-lg font-black text-sky-700 dark:text-sky-300 tabular-nums leading-none">{males}</div>
                                                    <div className="text-[10.5px] font-bold text-sky-700/70 dark:text-sky-300/70 mt-1">♂ {tr("ذكور")}</div>
                                                </div>
                                                <div className="rounded-xl bg-pink-50 dark:bg-pink-400/10 py-2 text-center">
                                                    <div className="text-lg font-black text-pink-700 dark:text-pink-300 tabular-nums leading-none">{kids.length - males}</div>
                                                    <div className="text-[10.5px] font-bold text-pink-700/70 dark:text-pink-300/70 mt-1">♀ {tr("إناث")}</div>
                                                </div>
                                            </div>
                                        </section>

                                        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm overflow-hidden">
                                            <h4 className="px-4 pt-3 pb-2 text-xs font-black text-gray-500 dark:text-gray-400 text-start">{tr("مواليدها")}</h4>
                                            <ul className="divide-y divide-gray-50 dark:divide-slate-800 max-h-[380px] overflow-y-auto no-scrollbar">
                                                {kids.map(child => {
                                                    const male = child.gender === 'male';
                                                    return (
                                                        <li key={child.id}>
                                                            <button onClick={() => setViewingRegistryAnimal(child)} className="w-full flex items-center gap-3 px-4 py-2.5 text-start hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-colors">
                                                                <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black shrink-0 ${male ? 'bg-sky-50 text-sky-600 dark:bg-sky-400/10 dark:text-sky-300' : 'bg-pink-50 text-pink-600 dark:bg-pink-400/10 dark:text-pink-300'}`}>{male ? '♂' : '♀'}</span>
                                                                <span className="flex-1 min-w-0">
                                                                    <span className="flex items-center gap-1.5">
                                                                        {child.tagColor && <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: child.tagColor }} />}
                                                                        <span className="font-black text-sm text-gray-900 dark:text-white tabular-nums">#{child.serialNumber}</span>
                                                                        <span className="text-[11px] font-bold text-gray-400">{tr(getAnimalAgeLabel(child.birthDate, child.type, child.gender))}</span>
                                                                    </span>
                                                                    <span className="block text-[11px] font-semibold text-gray-400 mt-0.5">{tr("وُلد")} <span className="tabular-nums" dir="ltr">{child.birthDate ? new Date(child.birthDate).toLocaleDateString('en-GB') : '-'}</span></span>
                                                                </span>
                                                                <ChevronRight size={16} className="text-gray-300 shrink-0 rtl:rotate-180" />
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                                {kids.length === 0 && <li className="px-4 py-8 text-center text-xs font-bold text-gray-400">{tr("لا نتائج")}</li>}
                                            </ul>
                                        </section>
                                    </div>
                                );
                            })()}
                        </div>
                    )}

                </div>
            </div>

            {/* Comprehensive Animal Registry Profile Modal */}
            {viewingRegistryAnimal && (
              <AnimalRegistryProfile
                isOpen={!!viewingRegistryAnimal}
                onClose={() => setViewingRegistryAnimal(null)}
                sheep={viewingRegistryAnimal}
                allSheep={lineageSheep || allSheep}
                pens={pens}
                onUpdateReproduction={async (sheepId, updates) => {
                  if (!ownerId) return;
                  try {
                    await updateDoc(doc(db, 'farms', ownerId, 'sheep', sheepId), updates);
                    if (onLogActivity) {
                      const s = allSheep.find(x => x.id === sheepId);
                      const statusAr = updates.reproductionStatus === 'pregnant' ? 'مضرع' : (updates.reproductionStatus === 'mother' ? 'أم مرضعة' : 'غير مضرع');
                      await onLogActivity('تحديث حالة الإنجاب', `تم تغيير حالة التكاثر للحيوان #${s?.serialNumber || sheepId} إلى (${statusAr})`);
                    }
                    // Keep localized state up to date so active tabs refresh
                    setViewingRegistryAnimal(prev => prev ? { ...prev, ...updates } : null);
                  } catch (e) {
                    console.error("Error toggling breeding status in registry profile:", e);
                  }
                }}
                onLogActivity={onLogActivity}
              />
            )}
        </div>
    );
};
