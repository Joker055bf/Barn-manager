import React, { useMemo, useState, useEffect } from 'react';
import { X, Activity, Search, ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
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


// Helper Component for Collapsible Section (Compact Layout)
const StatSection = ({ title, total, theme, children }: { title: string, total: number, theme: 'blue' | 'pink', children: React.ReactNode }) => {
    const [isOpen, setIsOpen] = useState(false); // Default collapsed

    const styles = theme === 'blue' ? {
        container: `border-blue-100 ${isOpen ? 'bg-blue-50/50' : 'bg-white'}`,
        text: 'text-blue-800',
        badge: 'bg-blue-100 text-blue-700'
    } : {
        container: `border-pink-100 ${isOpen ? 'bg-pink-50/50' : 'bg-white'}`,
        text: 'text-pink-800',
        badge: 'bg-pink-100 text-pink-700'
    };

    return (
        <div className={`border rounded-xl overflow-hidden transition-all ${styles.container}`}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex justify-between items-center p-3 hover:bg-opacity-80 transition"
            >
                <div className="flex items-center gap-2">
                    <div className={`p-1 rounded-full transition-transform duration-300 ${isOpen ? 'rotate-0' : '-rotate-90'}`}>
                        <ChevronDown size={18} className={styles.text} />
                    </div>
                    <h4 className={`font-bold text-sm ${styles.text}`}>{title} <span className="opacity-70 text-xs font-normal">({total})</span></h4>
                </div>
            </button>

            <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
                <div className="p-3 pt-0">
                    {children}
                </div>
            </div>
        </div>
    );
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
                    const unknownLabel = 'غير معروف';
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
            <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col dark:bg-slate-900 dark:border dark:border-slate-800">

                {/* Header - Compact */}
                <div className="flex justify-between items-center px-4 py-3 border-b border-gray-100 bg-paper flex-shrink-0 dark:bg-slate-950 dark:border-slate-800" dir={isEnglish ? 'ltr' : 'rtl'}>
                    <div className="flex items-center gap-2">
                        {(selectedType || selectedMotherForDetails || selectedAgeClassBreakdown) && (
                            <button
                                onClick={handleBack}
                                className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-emerald-50 hover:text-emerald-700 text-gray-500 rounded-lg text-[9px] font-black transition-all dark:bg-slate-800 dark:text-gray-300 shadow-sm border border-gray-200/50 dark:border-slate-700 shrink-0 me-1.5"
                                title={tr("رجوع")}
                            >
                                <ArrowRight size={10} className="stroke-[3]" />
                                <span>{tr("رجوع")}</span>
                            </button>
                        )}
                        <h2 className="text-sm font-black text-gray-800 flex items-center gap-1.5 dark:text-gray-100">
                            <Activity className="text-emerald-600" size={16} />
                            <span>{tr("سجل الإنتاج والإحصائيات")}</span>
                            {selectedType && <span className="text-[9px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded-lg dark:bg-emerald-950/20 dark:text-emerald-400 font-black">({selectedType})</span>}
                        </h2>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-red-500 hover:bg-red-50 p-1.5 rounded-full transition dark:hover:bg-red-900/20">
                        <X size={16} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6 custom-scrollbar relative bg-paper/30">

                    {/* VIEW 1: Overview - Type Selection */}
                    {!selectedType && (
                        <div className="animate-fade-in">
                            <h3 className="text-sm font-bold text-gray-500 mb-3 flex items-center gap-2">
                                {tr("اختر النوع للعرض")}
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                {Object.entries(statsByType).map(([type, count]) => (
                                    <button
                                        key={type}
                                        onClick={() => setSelectedType(type)}
                                        className="bg-white border border-gray-100 p-3 rounded-xl shadow-sm hover:shadow-md hover:border-emerald-200 hover:bg-brand-700/20 transition flex flex-col items-center justify-center group h-24"
                                    >
                                        <span className="text-gray-600 font-bold text-sm mb-0.5 group-hover:text-emerald-700">{type}</span>
                                        <div className="text-xl font-black text-gray-800 tracking-tight">{count}</div>
                                        <span className="text-[9px] text-gray-400 mt-0.5">{tr("رأس")}</span>
                                    </button>
                                ))}
                                {Object.keys(statsByType).length === 0 && (
                                    <div className="col-span-full py-12 text-center text-gray-400 text-sm">
                                        {tr("لا توجد بيانات")}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* VIEW 2: Detailed Stats for Selected Type */}
                    {selectedType && !selectedMotherForDetails && !selectedAgeClassBreakdown && detailedStats && (
                        <div className="animate-slide-in-right space-y-5">


                            {/* Detailed Breakdown Grid - Compact */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {/* Males Stats */}
                                <StatSection title={tr("الذكور")} total={detailedStats.male.total} theme="blue">
                                    <div className="grid grid-cols-4 gap-2">
                                        {Object.entries(detailedStats.male.data.counts).map(([cls, count]: [string, number]) => (
                                            <button
                                                key={cls}
                                                onClick={() => {
                                                    if (count > 0) {
                                                        setSelectedAgeClassBreakdown({
                                                            gender: 'male',
                                                            ageClass: cls,
                                                            animals: detailedStats.male.data.animalsByClass[cls]
                                                        });
                                                    }
                                                }}
                                                disabled={count === 0}
                                                className={`p-1.5 rounded-lg text-center shadow-sm border transition ${count > 0 ? 'bg-white border-blue-50 hover:bg-blue-50 cursor-pointer' : 'bg-gray-50 border-gray-100 cursor-default opacity-60'}`}
                                            >
                                                <span className="block text-[9px] text-gray-400 mb-0.5">{cls}</span>
                                                <span className="block font-bold text-blue-900 text-sm">{count}</span>
                                            </button>
                                        ))}
                                    </div>
                                </StatSection>

                                {/* Females Stats */}
                                <StatSection title={tr("الإناث")} total={detailedStats.female.total} theme="pink">
                                    <div className="grid grid-cols-4 gap-2">
                                        {Object.entries(detailedStats.female.data.counts).map(([cls, count]: [string, number]) => (
                                            <button
                                                key={cls}
                                                onClick={() => {
                                                    if (count > 0) {
                                                        setSelectedAgeClassBreakdown({
                                                            gender: 'female',
                                                            ageClass: cls,
                                                            animals: detailedStats.female.data.animalsByClass[cls]
                                                        });
                                                    }
                                                }}
                                                disabled={count === 0}
                                                className={`p-1.5 rounded-lg text-center shadow-sm border transition ${count > 0 ? 'bg-white border-pink-50 hover:bg-pink-50 cursor-pointer' : 'bg-gray-50 border-gray-100 cursor-default opacity-60'}`}
                                            >
                                                <span className="block text-[9px] text-gray-400 mb-0.5">{cls}</span>
                                                <span className="block font-bold text-pink-900 text-sm">{count}</span>
                                            </button>
                                        ))}
                                    </div>
                                </StatSection>
                            </div>

                            {/* Mothers Production Record - Collapsible */}
                            <div className={`rounded-xl border border-gray-100 shadow-sm overflow-hidden mt-2 transition-all ${isMothersOpen ? 'bg-white' : 'bg-white'}`}>
                                <button
                                    onClick={() => setIsMothersOpen(!isMothersOpen)}
                                    className="w-full p-3 border-b border-gray-100 flex items-center justify-between gap-2 bg-paper/50 hover:bg-paper transition"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`p-1 rounded-full transition-transform duration-300 ${isMothersOpen ? 'rotate-0' : '-rotate-90'}`}>
                                            <ChevronDown size={18} className="text-gray-500" />
                                        </div>
                                        <div className="w-1 h-6 bg-pink-500 rounded-full"></div>
                                        <div>
                                            <h3 className="font-bold text-sm text-gray-700 text-start">{tr("إنتاج الأمهات")}</h3>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <div className="flex flex-col items-center justify-center w-10 h-10 rounded-full border-2 border-emerald-100 bg-emerald-50 text-emerald-700 shadow-sm">
                                            <span className="text-sm font-black leading-none">{productiveCount}</span>
                                            <span className="text-[7px] font-bold leading-none mt-0.5">{tr("منتجة")}</span>
                                        </div>
                                    </div>
                                </button>

                                <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isMothersOpen ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
                                    <div className="p-2">
                                        <div className="relative w-full mb-2">
                                            <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={10} />
                                            <input
                                                type="text"
                                                placeholder={tr("بحث...")}
                                                value={searchTerm}
                                                onChange={e => setSearchTerm(e.target.value)}
                                                onClick={e => e.stopPropagation()}
                                                className="w-full ps-7 pe-2 py-1 bg-white border border-gray-200 rounded-lg text-[10px] outline-none focus:border-emerald-400 transition"
                                            />
                                        </div>

                                        <div className="max-h-[300px] overflow-y-auto">
                                            <table className="w-full text-start">
                                                <thead className="bg-paper text-gray-400 text-[9px] font-bold sticky top-0 z-10">
                                                    <tr>
                                                        <th className="px-1.5 py-1 font-bold">{tr("الأم")}</th>
                                                        <th className="px-1 py-1 font-bold">{tr("العمر")}</th>
                                                        <th className="px-1 py-1 text-center font-bold">{tr("حالة الاخصاب")}</th>
                                                        <th className="px-1 py-1 text-center font-bold">{tr("ولادات")}</th>
                                                        <th className="px-1.5 py-1 font-bold">{tr("سجل الولادات")}</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50 text-[10px]">
                                                    {filteredMothers.map((mother) => (
                                                        <tr key={mother.id} className="hover:bg-paper transition-colors group">
                                                            <td className="px-1.5 py-1 font-bold text-gray-700">
                                                                <div className="flex items-center gap-1.5">
                                                                    <div
                                                                        className={`w-2 h-2 rounded-full border shrink-0 ${mother.tagColor ? 'border-gray-200' : 'border-dashed border-gray-300'}`}
                                                                        style={{ backgroundColor: mother.tagColor || 'transparent' }}
                                                                    />
                                                                    <div className="flex flex-col text-start">
                                                                        <button onClick={() => setViewingRegistryAnimal(mother)} className="hover:underline text-start font-black text-[10px]">
                                                                            {mother.serialNumber}
                                                                        </button>
                                                                        {mother.nickname && <span className="text-[8px] text-gray-400 font-normal leading-none mt-0.5">{mother.nickname}</span>}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="px-1 py-1 text-gray-500 text-[9px]">
                                                                {tr(getAnimalAgeLabel(mother.birthDate, mother.type, mother.gender))}
                                                            </td>
                                                            <td className="px-1 py-1 text-center align-middle">
                                                                {(() => {
                                                                    const status = mother.reproductionStatus;
                                                                    if (!status || status === 'empty') {
                                                                        return (
                                                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg text-[8px] font-black bg-amber-500 text-white shadow-sm whitespace-nowrap">
                                                                                {tr("غير مضرع")}
                                                                            </span>
                                                                        );
                                                                    } else if (status === 'pregnant') {
                                                                        return (
                                                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg text-[8px] font-black bg-rose-500 text-white shadow-sm animate-pulse whitespace-nowrap">
                                                                                {tr("مضرع")}
                                                                            </span>
                                                                        );
                                                                    } else if (status === 'mother') {
                                                                        return (
                                                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg text-[8px] font-black bg-pink-500 text-white shadow-sm whitespace-nowrap">
                                                                                {tr("ام مرضعه")}
                                                                            </span>
                                                                        );
                                                                    }
                                                                    return '-';
                                                                })()}
                                                            </td>
                                                            <td className="px-1 py-1 text-center">
                                                                <span className={`inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-bold ${mother.totalBirths > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-400'}`}>
                                                                    {mother.totalBirths}
                                                                </span>
                                                            </td>
                                                            <td className="px-1.5 py-1">
                                                                <div className="flex gap-1 overflow-x-auto no-scrollbar max-w-[120px]">
                                                                    {mother.birthDates.length > 0 ? (
                                                                        <button
                                                                            onClick={() => setSelectedMotherForDetails(mother)}
                                                                            className="flex-shrink-0 text-[8px] bg-blue-50 text-brand-500 px-1.5 py-0.5 rounded border border-blue-100 whitespace-nowrap hover:bg-brand-700 hover:text-white transition"
                                                                        >
                                                                            {tr("عرض (")}{mother.birthDates.length})
                                                                        </button>
                                                                    ) : (
                                                                        <span className="text-gray-300 text-[8px]">-</span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                    {filteredMothers.length === 0 && (
                                                        <tr>
                                                            <td colSpan={5} className="px-4 py-8 text-center text-gray-300 text-xs">
                                                                {tr("لا نتائج")}
                                                            </td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            </div>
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
                                        <thead className="bg-paper text-gray-400 text-[10px] font-medium sticky top-0">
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
                                                                {/* <span className="text-gray-500 text-[10px]">{s.tagColor}</span> */}
                                                            </div>
                                                        ) : (
                                                            <span className="text-gray-300">-</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-600 font-medium text-[11px]">{calculateExactAge(s.birthDate)}</td>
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


                            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                                <div className="p-4 border-b border-gray-100 bg-paper/50">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-pink-100 flex items-center justify-center text-pink-600 font-bold text-lg">
                                                {tr("أ")}
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-gray-800 text-lg">{selectedMotherForDetails.serialNumber}</h3>
                                                <p className="text-xs text-gray-500">{tr(getAnimalAgeLabel(selectedMotherForDetails.birthDate, selectedMotherForDetails.type, selectedMotherForDetails.gender))}</p>
                                            </div>
                                        </div>
                                        <div className="text-center">
                                            <span className="block text-2xl font-black text-emerald-600">{selectedMotherForDetails.totalBirths}</span>
                                            <span className="text-[10px] text-gray-400">{tr("عدد المواليد")}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="max-h-[400px] overflow-y-auto">
                                    <table className="w-full text-start">
                                        <thead className="bg-paper text-gray-400 text-[10px] font-medium sticky top-0">
                                            <tr>
                                                <th className="px-4 py-3 font-normal">{tr("رقم الطفل")}</th>
                                                <th className="px-4 py-3 font-normal">{tr("الجنس")}</th>
                                                <th className="px-4 py-3 font-normal">{tr("العمر")}</th>
                                                <th className="px-4 py-3 font-normal">{tr("تاريخ الميلاد")}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50 text-xs">
                                            {selectedMotherForDetails.childrenDetails.map((child: Sheep) => (
                                                <tr key={child.id} onClick={() => setViewingRegistryAnimal(child)} className="hover:bg-paper transition-colors cursor-pointer">
                                                    <td className="px-4 py-3 font-bold text-gray-700">
                                                        <div className="flex items-center gap-2">
                                                            <div
                                                                className={`w-3 h-3 rounded-full border shrink-0 ${child.tagColor ? 'border-gray-200' : 'border-dashed border-gray-300'}`}
                                                                style={{ backgroundColor: child.tagColor || 'transparent' }}
                                                            />
                                                            <span>{child.serialNumber}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] ${child.gender === 'male' ? 'bg-blue-50 text-brand-500' : 'bg-pink-50 text-pink-600'}`}>
                                                            {child.gender === 'male' ? tr("ذكر") : tr("أنثى")}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-600">
                                                        {tr(getAnimalAgeLabel(child.birthDate, child.type, child.gender))}
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-500" dir="ltr">
                                                        {child.birthDate ? new Date(child.birthDate).toLocaleDateString('en-GB') : '-'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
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
