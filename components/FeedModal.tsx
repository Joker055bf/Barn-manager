import React, { useState, useEffect } from 'react';
import { generateId } from '../utils/animalHelpers';
import { X, Check } from 'lucide-react';
import { Wheat, Layers } from './symIcons';
import { Sym } from './Sym';
import { CustomSelect } from './CustomSelect';
import { FeedItem, FeedLogEntry } from '../types';

import { tr } from '../constants/i18n';

interface FeedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: FeedItem) => void;
  initialData?: FeedItem;
  userName?: string;
}

const DAYS = [
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الإثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' },
  { id: 6, name: 'السبت' }
];

const GRAIN_OPTIONS = ['شعير', 'مكعب', 'ذرة', 'نخالة', 'مشكل'];
const FODDER_OPTIONS = ['برسيم', 'تبن', 'رودس', 'ذرة'];

export const FeedModal: React.FC<FeedModalProps> = ({ isOpen, onClose, onSave, initialData, userName }) => {
  const [category, setCategory] = useState<'grain' | 'fodder'>('grain');
  const [name, setName] = useState('');
  const [isCustomName, setIsCustomName] = useState(false);
  const [quantity, setQuantity] = useState('');

  const [consumptionMethod, setConsumptionMethod] = useState<'uniform' | 'varied'>('uniform');
  const [dailyConsumption, setDailyConsumption] = useState('');

  const [variedConsumption, setVariedConsumption] = useState<Record<number, string>>({});

  useEffect(() => {
    if (initialData) {
      setCategory(initialData.category || 'grain');
      setName(initialData.name);

      const opts = initialData.category === 'grain' ? GRAIN_OPTIONS : FODDER_OPTIONS;
      if (initialData.name && !opts.includes(initialData.name)) {
        setIsCustomName(true);
      } else {
        setIsCustomName(false);
      }

      // Clear quantity in edit mode as we removed the amount input field
      setQuantity('');

      setConsumptionMethod(initialData.consumptionMethod || 'uniform');
      setDailyConsumption(initialData.dailyConsumption ? initialData.dailyConsumption.toString() : '');

      if (initialData.variedDailyConsumption) {
        const converted: Record<number, string> = {};
        Object.entries(initialData.variedDailyConsumption).forEach(([key, val]) => {
          if (val !== undefined && val !== null) {
            converted[Number(key)] = val.toString();
          }
        });
        setVariedConsumption(converted);
      } else {
        setVariedConsumption({});
      }
    } else {
      resetForm();
    }
  }, [initialData, isOpen]);

  const resetForm = () => {
    setCategory('grain');
    setName('');
    setIsCustomName(false);
    setQuantity('');
    setConsumptionMethod('uniform');
    setDailyConsumption('');
    setVariedConsumption({});
  };

  const handleVariedChange = (dayId: number, val: string) => {
    setVariedConsumption(prev => ({ ...prev, [dayId]: val }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    let rawQtyInput = Number(quantity) || 0;
    let actualQtyToAdd = rawQtyInput;
    let unitLabel = '';

    if (category === 'grain') {
      actualQtyToAdd = rawQtyInput * 50; // Convert Bags to Kg
      unitLabel = 'كجم';
    } else {
      unitLabel = 'حزمة';
    }

    const dailyRate = Number(dailyConsumption) || 0;

    // Parse varied
    const parsedVaried: Record<number, number> = {};
    Object.entries(variedConsumption).forEach(([key, val]) => {
       const num = Number(val);
       if (!isNaN(num) && num > 0) {
         parsedVaried[Number(key)] = num;
       }
    });

    const isUpdate = !!initialData;
    const finalQuantity = isUpdate ? initialData.quantity + actualQtyToAdd : actualQtyToAdd;

    const logEntry: FeedLogEntry = {
      id: generateId(),
      date: new Date().toISOString(),
      amount: actualQtyToAdd,
      type: 'add',
      addedBy: userName || 'غير معروف'
    };

    const finalLogs = isUpdate ? [...(initialData.logs || [])] : [];
    if (actualQtyToAdd > 0) {
      finalLogs.unshift(logEntry);
    }

    const finalItem: FeedItem = {
      id: initialData?.id || generateId(),
      name: name.trim(),
      category: category,
      unit: unitLabel,
      quantity: finalQuantity,
      consumptionMethod: consumptionMethod,
      dailyConsumption: dailyRate,
      variedDailyConsumption: consumptionMethod === 'varied' ? parsedVaried : undefined,
      lastUpdated: new Date().toISOString(),
      lastAutoDeduction: initialData?.lastAutoDeduction,
      logs: finalLogs.slice(0, 50)
    };

    onSave(finalItem);
    onClose();
  };

  const calculatedDaysLeft = () => {
    if (consumptionMethod === 'uniform') {
      const rate = Number(dailyConsumption) || 0;
      if (rate > 0) {
        // Compute total kg first based on category to give accurate preview
        const totalKg = category === 'grain' ? (Number(quantity) * 50) : Number(quantity);
        const stock = initialData ? (initialData.quantity + totalKg) : totalKg;
        return Math.floor(stock / rate);
      }
    }
    return '-';
  };

  if (!isOpen) return null;

  const isGrain = category === 'grain';
  const unit = isGrain ? tr("كيس") : tr("حزمة");
  const fieldCls = "w-full h-12 px-4 bg-white text-gray-800 border border-gray-200 rounded-2xl focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none text-sm font-bold text-start transition dark:bg-slate-800 dark:border-slate-700 dark:text-gray-100";
  const labelCls = "block text-xs font-black text-gray-600 dark:text-gray-300 mb-2 text-start";

  return (
    <div className="modal-backdrop fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-paper dark:bg-slate-900 rounded-sheet w-full max-w-md shadow-2xl border border-paper-edge/50 dark:border-slate-800 animate-scale-in my-auto overflow-hidden">
        {/* Header */}
        <div className="home-hero flex justify-between items-center px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200">
              <Sym name={isGrain ? 'feed' : 'hay'} size={22} />
            </span>
            <div className="leading-tight text-start">
              <h2 className="text-base font-bold text-white">{initialData ? tr("تحديث مخزون") : tr("إضافة مخزون")}</h2>
              <p className="text-[11px] text-white/60 font-semibold mt-0.5">{initialData ? name : tr("اختر النوع والصنف والكمية")}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition" aria-label={tr("إغلاق")}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Category */}
          <div className="grid grid-cols-2 gap-2.5">
            {([
              { id: 'grain', label: tr("حبوب"), sym: 'feed', on: 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300', tile: 'bg-amber-100 text-amber-600 dark:bg-amber-400/20' },
              { id: 'fodder', label: tr("أعلاف"), sym: 'hay', on: 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300', tile: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/20' },
            ] as const).map(c => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={!!initialData}
                  onClick={() => setCategory(c.id)}
                  className={`relative flex items-center gap-3 p-3 rounded-2xl border-2 text-start transition ${active ? c.on : 'border-gray-100 bg-white text-gray-500 hover:border-gray-200 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-400'} ${initialData && !active ? 'opacity-40' : ''} disabled:cursor-not-allowed`}
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? c.tile : 'bg-gray-50 text-gray-400 dark:bg-slate-900'}`}>
                    <Sym name={c.sym} size={22} />
                  </span>
                  <span className="text-sm font-black">{c.label}</span>
                  {active && <Check size={16} strokeWidth={3} className="absolute top-2 end-2" />}
                </button>
              );
            })}
          </div>

          {/* Item name */}
          <div>
            <label className={labelCls}>{tr("اسم الصنف")}</label>
            {initialData ? (
              <div className={`${fieldCls} flex items-center bg-gray-50 text-gray-500 cursor-not-allowed`}>{name}</div>
            ) : (
              <>
                <CustomSelect
                  required
                  placeholder={tr("اختر الصنف")}
                  value={isCustomName ? 'other' : name}
                  onChange={(val) => {
                    if (val === 'other') { setIsCustomName(true); setName(''); }
                    else { setIsCustomName(false); setName(val); }
                  }}
                  options={[
                    ...(isGrain ? GRAIN_OPTIONS : FODDER_OPTIONS).map(opt => ({ value: opt, label: opt })),
                    { value: 'other', label: tr("أخرى (كتابة يدوية)") }
                  ]}
                />
                {isCustomName && (
                  <input required type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("اكتب اسم الصنف هنا...")} className={`${fieldCls} mt-2.5 animate-fade-in`} />
                )}
              </>
            )}
          </div>

          {/* Quantity */}
          {!initialData && (
            <div>
              <label className={labelCls}>{tr("الكمية المراد إضافتها")}</label>
              <div className="relative">
                <input type="number" inputMode="decimal" min="0" step="0.1" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0" className={`${fieldCls} pe-16 text-lg tabular-nums`} />
                <span className="absolute end-3 top-1/2 -translate-y-1/2 text-xs font-black text-gray-400 bg-gray-50 dark:bg-slate-900 px-2 py-1 rounded-lg">{unit}</span>
              </div>
            </div>
          )}

          {/* Daily use */}
          <div className="rounded-2xl border border-gray-100 bg-white p-4 space-y-3 dark:bg-slate-800/50 dark:border-slate-800">
            <label className="block text-xs font-black text-gray-600 dark:text-gray-300 text-start">{tr("الاستهلاك اليومي")}</label>
            <div className="flex p-1 bg-gray-100 rounded-xl dark:bg-slate-900">
              {([
                { id: 'uniform', label: tr("ثابت كل يوم") },
                { id: 'varied', label: tr("يختلف حسب اليوم") },
              ] as const).map(m => (
                <button key={m.id} type="button" onClick={() => setConsumptionMethod(m.id)}
                  className={`flex-1 h-9 rounded-lg text-xs font-black transition ${consumptionMethod === m.id ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-700 dark:text-orange-300' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'}`}>
                  {m.label}
                </button>
              ))}
            </div>

            {consumptionMethod === 'uniform' ? (
              <div className="flex items-stretch gap-2.5">
                <div className="flex-1 relative">
                  <input type="number" inputMode="decimal" min="0" step="0.1" value={dailyConsumption} onChange={(e) => setDailyConsumption(e.target.value)} placeholder="0"
                    className={`${fieldCls} pe-20 tabular-nums`} aria-label={tr("كم يتم استهلاكه في اليوم")} />
                  <span className="absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">{isGrain ? tr("كجم / يوم") : tr("حزمة / يوم")}</span>
                </div>
                <div className="w-24 shrink-0 rounded-2xl bg-brand-50 text-brand-700 flex flex-col items-center justify-center dark:bg-orange-400/10 dark:text-orange-300">
                  <span className="text-lg font-black leading-none tabular-nums">{calculatedDaysLeft()}</span>
                  <span className="text-[10px] font-bold mt-1 opacity-70">{tr("يكفي (يوم)")}</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto custom-scrollbar">
                {DAYS.map(day => (
                  <label key={day.id} className="flex items-center gap-2 h-11 ps-3 pe-2 rounded-xl border border-gray-200 bg-white focus-within:border-brand-500 dark:bg-slate-800 dark:border-slate-700">
                    <span className="text-xs font-bold text-gray-500 w-12 shrink-0">{day.name}</span>
                    <input type="number" inputMode="decimal" min="0" step="0.1" value={variedConsumption[day.id] || ''} onChange={(e) => handleVariedChange(day.id, e.target.value)} placeholder="0"
                      className="flex-1 min-w-0 bg-transparent outline-none text-sm font-black text-gray-800 dark:text-gray-100 tabular-nums" />
                    <span className="text-[10px] text-gray-400 font-bold">{isGrain ? tr("كجم") : tr("حزمة")}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <button type="submit" className="w-full h-14 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-black text-sm rounded-2xl transition shadow-brand dark:bg-orange-500 dark:text-slate-950">
            <Check size={20} strokeWidth={3} />
            <span>{initialData ? tr("حفظ التعديلات") : tr("إضافة للمخزون")}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
