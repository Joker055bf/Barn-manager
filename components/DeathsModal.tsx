import React from 'react';
import { X } from 'lucide-react';
import { Sym } from './Sym';
import { Skull, Trash2 } from './symIcons';
import { Sheep, Pen } from '../types';

import { tr, isEnglish } from '../constants/i18n';

interface DeathsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onBack?: () => void;
    deaths: (Sheep & { _count?: number })[];
    allSheep: Sheep[];
    pens: Pen[];
    onDelete: (id: string) => void;
    barnName?: string;
    isOwner: boolean;
}

export const DeathsModal: React.FC<DeathsModalProps> = ({
    isOpen, onClose, onBack, deaths, allSheep, pens, onDelete, barnName = 'المزرعة', isOwner
}) => {
    if (!isOpen) return null;

    const [typeFilter, setTypeFilter] = React.useState<'all' | 'ذبح' | 'ميت' | 'بيع' | 'other'>('all');
    const [dateFilter, setDateFilter] = React.useState<'all' | 'day' | 'week' | 'month' | 'year'>('all');

    const calculateAgeDisplay = (dateStr: string) => {
        if (!dateStr) return '-';
        const birth = new Date(dateStr);
        const now = new Date();
        let years = now.getFullYear() - birth.getFullYear();
        let months = now.getMonth() - birth.getMonth();
        if (months < 0) { years--; months += 12; }
        if (years > 0) return tr("{0} سنة", years);
        return months === 1 ? tr('شهر') : tr("{0} أشهر", months);
    };

    const getParentSerial = (id: string | undefined) => {
        if (!id) return '-';
        const parent = allSheep.find(s => s.id === id || s.serialNumber === id);
        return parent ? parent.serialNumber : id;
    };

    const sortedDeaths = [...deaths].sort((a, b) => {
        const dateA = a.exclusionDate ? new Date(a.exclusionDate).getTime() : 0;
        const dateB = b.exclusionDate ? new Date(b.exclusionDate).getTime() : 0;
        return dateB - dateA;
    });

    const filteredDeaths = sortedDeaths.filter(sheep => {
        // 1. Filter by Type
        if (typeFilter !== 'all') {
            const notesVal = (sheep.notes || '').trim();
            if (typeFilter === 'ذبح') {
                if (!notesVal.startsWith('ذبح')) return false;
            } else if (typeFilter === 'ميت') {
                if (!notesVal.startsWith('ميت')) return false;
            } else if (typeFilter === 'بيع') {
                if (!notesVal.startsWith('بيع')) return false;
            } else if (typeFilter === 'other') {
                if (notesVal.startsWith('ذبح') || notesVal.startsWith('ميت') || notesVal.startsWith('بيع')) return false;
            }
        }

        // 2. Filter by Date
        if (dateFilter !== 'all' && sheep.exclusionDate) {
            const exclTime = new Date(sheep.exclusionDate).getTime();
            const nowTime = new Date().getTime();
            const diffMs = nowTime - exclTime;
            const oneDay = 24 * 60 * 60 * 1000;

            if (dateFilter === 'day') {
                if (diffMs > oneDay) return false;
            } else if (dateFilter === 'week') {
                if (diffMs > 7 * oneDay) return false;
            } else if (dateFilter === 'month') {
                if (diffMs > 30 * oneDay) return false;
            } else if (dateFilter === 'year') {
                if (diffMs > 365 * oneDay) return false;
            }
        }

        return true;
    });

    const kindOf = (notes?: string) => {
        const n = (notes || '').trim();
        if (n.startsWith('ذبح')) return { label: tr("ذبح"), sym: 'slaughter', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300', tile: 'bg-amber-50 text-amber-600 dark:bg-amber-400/10' };
        if (n.startsWith('ميت')) return { label: tr("ميت"), sym: 'dead', chip: 'bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300', tile: 'bg-red-50 text-red-600 dark:bg-red-400/10' };
        if (n.startsWith('بيع')) return { label: tr("بيع"), sym: 'sell', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300', tile: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10' };
        return { label: tr("آخر"), sym: 'exclude', chip: 'bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-gray-300', tile: 'bg-gray-100 text-gray-500 dark:bg-slate-700' };
    };
    const countOf = (k: string) => deaths.filter(d => {
        const n = (d.notes || '').trim();
        if (k === 'all') return true;
        if (k === 'other') return !n.startsWith('ذبح') && !n.startsWith('ميت') && !n.startsWith('بيع');
        return n.startsWith(k);
    }).length;
    const chip = (active: boolean) => `h-9 px-2 flex-1 justify-center rounded-full text-xs font-black transition border shrink-0 flex items-center gap-1 ${active
        ? 'bg-red-700 border-red-700 text-white shadow-sm'
        : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300'}`;
    const reasonText = (notes?: string) => {
        const n = (notes || '').trim();
        const rest = n.replace(/^(ذبح|ميت|بيع)\s*[:\-–،]?\s*/, '').trim();
        return rest;
    };

    return (
        <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
            <div className="bg-paper rounded-sheet w-full max-w-lg h-[85vh] supports-[height:100dvh]:h-[85dvh] shadow-2xl overflow-hidden flex flex-col animate-scale-in dark:bg-slate-900 dark:border dark:border-slate-800">

                {/* Header */}
                <div className="home-hero px-5 py-4 text-white shrink-0">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200 shrink-0">
                                <Sym name="exclude" size={22} />
                            </span>
                            <div className="leading-tight min-w-0 text-start">
                                <h2 className="text-base font-bold">{tr("سجل الاستبعاد")}</h2>
                                <p className="text-[11px] text-white/60 font-semibold mt-0.5 truncate">{barnName} · {tr("{0} حالة", deaths.length)}</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition shrink-0"
                            aria-label={tr("إغلاق")}
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                <div className="px-4 pt-3 pb-2 space-y-2 shrink-0 border-b border-gray-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {[
                            { id: 'all', label: tr("الكل") },
                            { id: 'ذبح', label: tr("ذبح") },
                            { id: 'ميت', label: tr("ميت") },
                            { id: 'بيع', label: tr("بيع") },
                            { id: 'other', label: tr("آخر") }
                        ].map(t => (
                            <button key={t.id} type="button" onClick={() => setTypeFilter(t.id as any)} className={chip(typeFilter === t.id)}>
                                {t.label}
                                <span className={`text-[10px] tabular-nums ${typeFilter === t.id ? 'text-white/70' : 'text-gray-400'}`}>{countOf(t.id)}</span>
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1 bg-gray-100/80 dark:bg-slate-800 rounded-xl p-1">
                        {[
                            { id: 'all', label: tr("الكل") },
                            { id: 'day', label: tr("يوم") },
                            { id: 'week', label: tr("أسبوع") },
                            { id: 'month', label: tr("شهر") },
                            { id: 'year', label: tr("سنة") }
                        ].map(d => (
                            <button
                                key={d.id}
                                type="button"
                                onClick={() => setDateFilter(d.id as any)}
                                className={`flex-1 h-8 rounded-lg text-xs font-black transition ${dateFilter === d.id ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}
                            >
                                {d.label}
                            </button>
                        ))}
                    </div>
                    {filteredDeaths.length !== deaths.length && (
                        <p className="text-[11px] font-bold text-gray-400 text-start">{tr("يظهر {0} من {1}", filteredDeaths.length, deaths.length)}</p>
                    )}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar">
                    {filteredDeaths.length > 0 ? (
                        filteredDeaths.map((sheep) => {
                            const k = kindOf(sheep.notes);
                            const reason = reasonText(sheep.notes);
                            const penName = pens.find(p => p.id === sheep.penId)?.name;
                            const mom = getParentSerial(sheep.motherId);
                            const dad = getParentSerial(sheep.fatherId);
                            return (
                            <div key={sheep.id} className="bg-white border border-gray-100 rounded-2xl p-3.5 dark:bg-slate-800 dark:border-slate-700">
                                <div className="flex items-center gap-3">
                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center relative shrink-0 ${k.tile}`}>
                                        <Sym name={k.sym} size={22} />
                                        {sheep._count && sheep._count > 1 && (
                                            <span className="absolute -top-1.5 -start-1.5 bg-red-600 text-white text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center font-black">
                                                {sheep._count}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            {sheep.tagColor && (
                                                <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: sheep.tagColor }} />
                                            )}
                                            <h4 className="font-black text-gray-900 text-[15px] dark:text-white tabular-nums">#{sheep.serialNumber}</h4>
                                            <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${k.chip}`}>{k.label}</span>
                                        </div>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 font-bold mt-0.5 truncate">
                                            {tr(sheep.type)} · <span className={sheep.gender === 'male' ? 'text-sky-600' : 'text-pink-600'}>{sheep.gender === 'male' ? `♂ ${tr("ذكر")}` : `♀ ${tr("أنثى")}`}</span> · {calculateAgeDisplay(sheep.birthDate)}
                                        </p>
                                    </div>
                                    <div className="text-end shrink-0">
                                        <p className="text-xs font-black text-gray-700 dark:text-gray-200 tabular-nums" dir="ltr">{sheep.exclusionDate ? new Date(sheep.exclusionDate).toLocaleDateString('en-GB') : '-'}</p>
                                        {isOwner && (
                                            <button
                                                onClick={() => onDelete(sheep.id)}
                                                className="mt-1 w-8 h-8 inline-flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition dark:text-slate-500 dark:hover:bg-red-900/20"
                                                aria-label={tr("حذف")}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {reason && (
                                    <p className="mt-2.5 text-[13px] font-semibold text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-slate-900 rounded-xl px-3 py-2 text-start">{reason}</p>
                                )}

                                {(penName || mom !== '-' || dad !== '-') && (
                                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                        {penName && <span className="px-2 py-1 rounded-lg bg-gray-50 dark:bg-slate-900">{tr("القسم")}: {penName}</span>}
                                        {mom !== '-' && <span className="px-2 py-1 rounded-lg bg-pink-50 text-pink-700 dark:bg-pink-400/10 dark:text-pink-300">{tr("الأم")} #{mom}</span>}
                                        {dad !== '-' && <span className="px-2 py-1 rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300">{tr("الأب")} #{dad}</span>}
                                    </div>
                                )}
                            </div>
                            );
                        })
                    ) : deaths.length > 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-gray-400 bg-white border border-gray-100 rounded-2xl dark:bg-slate-800 dark:border-slate-700">
                            <div className="bg-gray-50 p-6 rounded-xl mb-4 dark:bg-slate-900">
                                <Skull size={48} className="text-gray-200 dark:text-slate-700" />
                            </div>
                            <p className="font-black text-sm text-gray-400 dark:text-gray-500">{tr("لا توجد نتائج مطابقة")}</p>
                            <p className="text-[11px] font-bold text-gray-300 dark:text-gray-600 mt-1">{tr("جرب تغيير خيارات الفلترة المحددة")}</p>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-16 text-gray-400 bg-white border border-gray-100 rounded-2xl dark:bg-slate-800 dark:border-slate-700">
                            <div className="bg-gray-50 p-6 rounded-xl mb-4 dark:bg-slate-900">
                                <Skull size={48} className="text-gray-100 dark:text-slate-800" />
                            </div>
                            <p className="font-black text-sm text-gray-400">{tr("السجل نظيف تماماً")}</p>
                            <p className="text-[11px] font-bold text-gray-300 mt-1">{tr("لا توجد حالات استبعاد مسجلة في هذه المزرعة")}</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
