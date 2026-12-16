import React, { useState } from 'react';
import { Tag, PlusCircle, ChevronDown, X, TrendingUp, TrendingDown, Target, ShoppingBag, Check } from 'lucide-react';
import { Wallet, Trash2, Receipt, Users, Calendar } from './symIcons';
import { Expense, Sale, Sheep, SheepType } from '../types';
import { Sym } from './Sym';
import { generateId } from '../utils/animalHelpers';

import { tr, isEnglish, appLocale } from '../constants/i18n';

interface FinanceManagerProps {
    penId: string;
    expenses: Expense[];
    sales: Sale[];
    animals: Sheep[];
    animalType?: string;
    onSaveExpense: (expense: Expense) => Promise<void>;
    onSaveSale: (sale: Sale) => Promise<void>;
    onDeleteExpense: (id: string) => Promise<void>;
    onDeleteSale: (id: string) => Promise<void>;
    onSellAnimal?: (animalId: string, saleData: Partial<Sale>) => Promise<void>;
    canAdd: boolean;
    /** إضافة مبيعات; defaults to canAdd. */
    canAddSale?: boolean;
    /** عرض المالية: totals and records. Without it the worker can still add (canAdd). */
    canView?: boolean;
    canDelete: boolean;
    onShowAlert: (type: any, title: string, message: string) => void;
    onShowConfirm: (title: string, message: string, onConfirm: () => void) => void;
}

const colorNames: { [key: string]: string } = {
    '#EF4444': tr('أحمر'),
    '#F59E0B': tr('برتقالي'),
    '#10B981': tr('أخضر'),
    '#3B82F6': tr('أزرق'),
    '#6366F1': tr('نيلي'),
    '#8B5CF6': tr('بنفسجي'),
    '#EC4899': tr('وردي'),
    '#FACC15': tr('أصفر'),
    '#000000': tr('أسود'),
    '#FFFFFF': tr('أبيض')
};

export const FinanceManager: React.FC<FinanceManagerProps> = ({
    penId, expenses, sales, animals, animalType, onSaveExpense, onSaveSale, onDeleteExpense, onDeleteSale, canAdd, canAddSale = canAdd, canView = true, canDelete,
    onShowAlert, onShowConfirm
}) => {
    const [activeTab, setActiveTab] = useState<'expenses' | 'sales'>('expenses');
    const [isFormOpen, setIsFormOpen] = useState(false);

    // Form States
    const [title, setTitle] = useState('');
    const [amount, setAmount] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [category, setCategory] = useState<any>('other');
    const [notes, setNotes] = useState('');
    const [relatedAnimalId, setRelatedAnimalId] = useState('');
    const [quantity, setQuantity] = useState('');
    const [buyer, setBuyer] = useState('');

    // Title Composition States
    const [includeType, setIncludeType] = useState(true);
    const [includeColor, setIncludeColor] = useState(true);
    const [includeSerial, setIncludeSerial] = useState(true);

    const currentExpenses = expenses.filter(e => e.penId === penId);
    const currentSales = sales.filter(s => s.penId === penId);

    const totalExpenses = currentExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalSales = currentSales.reduce((sum, s) => sum + s.amount, 0);
    const profit = totalSales - totalExpenses;

    const [isSaving, setIsSaving] = useState(false);

    const updateTitleFromSelection = (animalId: string, iType: boolean, iColor: boolean, iSerial: boolean) => {
        if (!animalId) return;
        const animal = animals.find(a => a.id === animalId);
        if (animal) {
            const parts = [];
            if (iType) parts.push(animal.type);
            if (iColor) {
                const colorLabel = colorNames[animal.tagColor || ''] || animal.tagColor || '';
                if (colorLabel) parts.push(colorLabel);
            }
            if (iSerial) parts.push(animal.serialNumber);

            setTitle(parts.join(' - '));
        }
    };

    const handleAnimalSelect = (animalId: string) => {
        setRelatedAnimalId(animalId);
        if (animalId) {
            updateTitleFromSelection(animalId, includeType, includeColor, includeSerial);
        } else {
            setTitle('');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) {
            if (onShowAlert) onShowAlert('warning', tr("تنبيه"), tr("يرجى إدخال العنوان / البيان"));
            return;
        }
        if (!amount || Number(amount) <= 0) {
            if (onShowAlert) onShowAlert('warning', tr("تنبيه"), tr("يرجى إدخال مبلغ صحيح"));
            return;
        }

        setIsSaving(true);
        try {
            if (activeTab === 'expenses') {
                const expense: Expense = {
                    id: generateId(),
                    penId,
                    title: title.trim(),
                    amount: Number(amount),
                    date,
                    category: category as any,
                    notes: notes || '', // Ensure no undefined
                    relatedAnimalId: relatedAnimalId || null, // Use null for Firestore
                    createdAt: new Date().toISOString()
                };

                // Final sanitize to strip any stray undefined if they exist
                const cleanExpense = JSON.parse(JSON.stringify(expense));
                await onSaveExpense(cleanExpense);
            } else {
                const sale: Sale = {
                    id: generateId(),
                    penId,
                    title: title.trim(),
                    amount: Number(amount),
                    date,
                    category: category as any,
                    notes: notes || '', // Ensure no undefined
                    relatedAnimalId: relatedAnimalId || null, // Use null for Firestore
                    quantity: quantity ? Number(quantity) : null, // Use null for Firestore
                    buyer: buyer || '', // Default string
                    createdAt: new Date().toISOString()
                };

                const cleanSale = JSON.parse(JSON.stringify(sale));
                await onSaveSale(cleanSale);
            }

            // Success Reset
            setIsFormOpen(false);
            setTitle('');
            setAmount('');
            setNotes('');
            setRelatedAnimalId('');
            setQuantity('');
            setBuyer('');
        } catch (error: any) {
            console.error('Submit Error:', error);
            const msg = 'عذراً، فشل الحفظ: ' + (error.message || 'خطأ غير معروف');
            if (onShowAlert) onShowAlert('error', tr("خطأ"), msg);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-6 animate-fade-in pb-24">
            {/* Header / Summary (Shrunk) */}
            <div className="bg-white rounded-card p-4 shadow-sm border border-gray-100 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                    <div className="flex items-center gap-3">
                        <div className="bg-brand-500 p-2 rounded-xl text-white">
                            <Wallet size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-gray-800 dark:text-gray-100">{tr("الإدارة المالية")}</h2>
                            <p className="text-gray-400 text-xs">{tr("تتبع الأرباح، المبيعات والمصاريف")}</p>
                        </div>
                    </div>

                    {canView && <div className="flex items-center gap-6 text-center bg-gray-50/50 dark:bg-slate-800 p-3 rounded-2xl border border-gray-100 dark:border-slate-700">
                        <div>
                            <span className="text-[11px] font-bold text-red-400 block">{tr("المصاريف")}</span>
                            <span className="text-base font-black text-red-600" dir="ltr">{totalExpenses} <small className="text-[10px]">{tr("ريال")}</small></span>
                        </div>
                        <div className="w-px h-6 bg-gray-200 dark:bg-slate-700"></div>
                        <div>
                            <span className="text-[11px] font-bold text-emerald-400 block">{tr("المبيعات")}</span>
                            <span className="text-base font-black text-emerald-600" dir="ltr">{totalSales} <small className="text-[10px]">{tr("ريال")}</small></span>
                        </div>
                        <div className="w-px h-6 bg-gray-200 dark:bg-slate-700"></div>
                        <div>
                            <span className="text-[11px] font-bold text-brand-500 block">{tr("صافي الربح")}</span>
                            <span className={`text-lg font-black ${profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`} dir="ltr">{profit} <small className="text-[10px]">{tr("ريال")}</small></span>
                        </div>
                    </div>}
                </div>
            </div>

            {/* Tabs & View */}
            <div className="space-y-4">
                <div className="flex bg-white dark:bg-slate-900 p-1 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm overflow-hidden">
                    <button
                        onClick={() => setActiveTab('expenses')}
                        className={`flex-1 py-3 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2 ${activeTab === 'expenses' ? 'bg-red-50 text-red-600 dark:bg-red-900/20' : 'text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800'}`}
                    >
                        <TrendingDown size={18} />
                        {tr("المصاريف")}
                    </button>
                    <button
                        onClick={() => setActiveTab('sales')}
                        className={`flex-1 py-3 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2 ${activeTab === 'sales' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20' : 'text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800'}`}
                    >
                        <TrendingUp size={18} />
                        {tr("المبيعات")}
                    </button>
                </div>

                {/* List Content */}
                <div className="space-y-3">
                    {(() => {
                        const isExp = activeTab === 'expenses';
                        const list = !canView ? [] : [...(isExp ? currentExpenses : currentSales)].sort((x: any, y: any) => String(y.date || '').localeCompare(String(x.date || '')));
                        const fmtAmt = (n: number) => Number(n || 0).toLocaleString('en-US');
                        const isFeed = (t: string) => /مخزون|أعلاف|علف|شعير|برسيم|تبن|حبوب|ذرة|قصب/.test(t || '');
                        const groups: { key: string; label: string; total: number; items: any[] }[] = [];
                        list.forEach((it: any) => {
                            const d = it.date ? new Date(it.date) : null;
                            const key = d && !isNaN(d.getTime()) ? `${d.getFullYear()}-${d.getMonth()}` : 'none';
                            let g = groups.find(x => x.key === key);
                            if (!g) {
                                g = { key, label: d && !isNaN(d.getTime()) ? d.toLocaleDateString(appLocale, { month: 'long', year: 'numeric', numberingSystem: 'latn' }) : tr("بدون تاريخ"), total: 0, items: [] };
                                groups.push(g);
                            }
                            g.total += Number(it.amount) || 0;
                            g.items.push(it);
                        });
                        const accent = isExp ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400';
                        return (<>
                            <div className="flex items-center justify-between gap-2 px-1">
                                <h3 className="font-black text-gray-800 dark:text-gray-200 flex items-center gap-2">
                                    {isExp ? <Receipt size={20} className="text-red-500" /> : <ShoppingBag size={18} className="text-emerald-500" />}
                                    {tr("سجل")} {isExp ? tr("المصاريف") : tr("المبيعات")}
                                    <span className="text-xs font-bold text-gray-400 tabular-nums">({list.length})</span>
                                </h3>
                                {(isExp ? canAdd : canAddSale) && <button
                                    onClick={() => {
                                        setCategory(isExp ? 'feed' : 'sheep');
                                        setIsFormOpen(true);
                                    }}
                                    className={`flex items-center gap-1.5 h-9 px-3.5 rounded-xl font-black text-xs text-white shadow-sm transition active:scale-95 ${isExp ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
                                >
                                    <PlusCircle size={15} />
                                    {tr("إضافة")} {isExp ? tr("مصروف") : tr("بيع")}
                                </button>}
                            </div>

                            {list.length === 0 ? (
                                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 p-12 text-center text-gray-400">
                                    <Wallet size={44} className="mx-auto mb-3 opacity-20" />
                                    <p className="text-sm font-bold">{canView ? <>{tr("لا توجد سجلات")} {isExp ? tr("مصاريف") : tr("مبيعات")} {tr("حالياً")}</> : tr("تقدر تضيف، بس عرض السجل يحتاج صلاحية عرض المالية")}</p>
                                </div>
                            ) : groups.map(g => (
                                <section key={g.key} className="space-y-2">
                                    <div className="flex items-center justify-between px-1">
                                        <span className="text-xs font-black text-gray-500 dark:text-gray-400">{g.label}</span>
                                        <span className={`text-xs font-black tabular-nums ${accent}`} dir="ltr">{fmtAmt(g.total)} <span className="font-bold">{tr("ريال")}</span></span>
                                    </div>
                                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm divide-y divide-gray-50 dark:divide-slate-800 overflow-hidden">
                                        {g.items.map((item: any) => {
                                            const feed = isFeed(item.title);
                                            const d = item.date ? new Date(item.date) : null;
                                            return (
                                                <div key={item.id} className="flex items-center gap-3 px-3.5 py-3">
                                                    <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isExp ? (feed ? 'bg-amber-50 text-amber-600 dark:bg-amber-400/10' : 'bg-red-50 text-red-600 dark:bg-red-400/10') : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10'}`}>
                                                        {isExp ? <Sym name={feed ? 'hay' : 'expense'} size={20} /> : <Sym name="sell" size={20} />}
                                                    </span>
                                                    <div className="flex-1 min-w-0 text-start">
                                                        <h4 className="font-bold text-sm text-gray-800 dark:text-gray-100 truncate">{item.title}</h4>
                                                        <p className="text-[11px] font-semibold text-gray-400 mt-0.5 truncate">
                                                            <span className="tabular-nums" dir="ltr">{d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB') : '-'}</span>
                                                            {item.buyer && <> · {tr("المشتري:")} {item.buyer}</>}
                                                        </p>
                                                    </div>
                                                    <span className={`text-[15px] font-black tabular-nums shrink-0 ${accent}`} dir="ltr">{fmtAmt(item.amount)} <span className="text-[11px] font-bold">{tr("ريال")}</span></span>
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => isExp ? onDeleteExpense(item.id) : onDeleteSale(item.id)}
                                                            className="w-8 h-8 -me-1 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center shrink-0 transition"
                                                            aria-label={tr("حذف")}
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            ))}
                        </>);
                    })()}
                </div>
            </div>

            {/* Form Modal */}
            {isFormOpen && (() => {
                const isExp = activeTab === 'expenses';
                const field = "w-full h-12 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 text-sm font-bold outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 bg-white dark:bg-slate-800 dark:text-white transition";
                const label = "text-xs font-black text-gray-600 dark:text-gray-300 block mb-2 text-start";
                return (
                <div className="modal-backdrop fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
                    <div className="bg-paper dark:bg-slate-900 w-full max-w-sm rounded-sheet shadow-2xl overflow-hidden flex flex-col relative max-h-[92vh]">
                        <div className="home-hero flex justify-between items-center px-5 py-4 text-white shrink-0">
                            <div className="flex items-center gap-3">
                                <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${isExp ? 'bg-red-400/20 text-red-200' : 'bg-emerald-400/20 text-emerald-200'}`}>
                                    {isExp ? <Receipt size={22} /> : <Wallet size={22} />}
                                </span>
                                <div className="leading-tight text-start">
                                    <h3 className="text-base font-bold">{isExp ? tr("إضافة مصروف") : tr("إضافة مبيعات")}</h3>
                                    <p className="text-white/60 text-[11px] font-semibold mt-0.5">{isExp ? tr("فلوس طالعة من المزرعة") : tr("فلوس داخلة للمزرعة")}</p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setIsFormOpen(false)} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition" aria-label={tr("إغلاق")}>
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
                            {/* amount, the main field */}
                            <div className={`rounded-2xl p-4 text-center border ${isExp ? 'bg-red-50/60 border-red-100 dark:bg-red-400/5 dark:border-red-400/20' : 'bg-emerald-50/60 border-emerald-100 dark:bg-emerald-400/5 dark:border-emerald-400/20'}`}>
                                <label htmlFor="fin-amount" className="text-[11px] font-black text-gray-500 dark:text-gray-400 block mb-1">{tr("المبلغ")}</label>
                                <div className="flex items-baseline justify-center gap-2">
                                    <input
                                        id="fin-amount"
                                        type="number" inputMode="decimal" required min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)}
                                        placeholder="0"
                                        className={`[field-sizing:content] min-w-[2ch] max-w-[9ch] bg-transparent text-center text-4xl font-black outline-none tabular-nums placeholder:text-gray-300 ${isExp ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}`}
                                    />
                                    <span className="text-sm font-black text-gray-400">{tr("ريال")}</span>
                                </div>
                            </div>

                            {activeTab === 'sales' && (
                                <div>
                                    <label className={label}>{tr("رأس محدد (اختياري)")}</label>
                                    <select
                                        value={relatedAnimalId}
                                        onChange={e => handleAnimalSelect(e.target.value)}
                                        className={`${field} appearance-none`}
                                    >
                                        <option value="">{tr("-- اختر من الحظيرة --")}</option>
                                        {animals.filter(a => !a.penId.includes('mortality')).map(a => (
                                            <option key={a.id} value={a.id}>
                                                {tr(a.type)} | {colorNames[a.tagColor || ''] || a.tagColor || tr("بدون لون")} | {a.serialNumber}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className={label}>{tr("العنوان / البيان")}</label>
                                <input
                                    type="text" required value={title} onChange={e => setTitle(e.target.value)}
                                    placeholder={isExp ? tr("شراء أعلاف، صيانة...") : tr("بيع أغنام، مبيع إنتاج...")}
                                    className={field}
                                />
                            </div>

                            <div>
                                <label className={label}>{tr("التاريخ")}</label>
                                <input type="date" required value={date} onChange={e => setDate(e.target.value)} className={field} />
                            </div>

                            {activeTab === 'sales' && (
                                <div>
                                    <label className={label}>{tr("المشتري (اختياري)")}</label>
                                    <input type="text" value={buyer} onChange={e => setBuyer(e.target.value)} placeholder={tr("اسم العميل")} className={field} />
                                </div>
                            )}

                            <div>
                                <label className={label}>{tr("ملاحظات إضافية")} <span className="font-semibold text-gray-400">{tr("(اختياري)")}</span></label>
                                <textarea
                                    value={notes} onChange={e => setNotes(e.target.value)}
                                    className={`${field} h-20 py-3 resize-none`}
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={isSaving}
                                className={`w-full h-14 rounded-2xl font-black text-sm text-white transition active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${isExp ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
                            >
                                <Check size={20} strokeWidth={3} />
                                {isSaving ? tr("جاري الحفظ...") : isExp ? tr("حفظ المصروف") : tr("حفظ البيع")}
                            </button>
                        </form>
                    </div>
                </div>
                );
            })()}
        </div>
    );
};
