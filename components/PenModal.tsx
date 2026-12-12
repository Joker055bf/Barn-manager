import React, { useState, useEffect } from 'react';
import { generateId } from '../utils/animalHelpers';
import { X, Check } from 'lucide-react';
import { Sym } from './Sym';
import { CustomSelect } from './CustomSelect';
import { Pen } from '../types';

import { tr, isEnglish } from '../constants/i18n';

interface PenModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (pen: Pen) => void;
  initialData?: Pen;
  isGroupMode?: boolean;
}

export const PenModal: React.FC<PenModalProps> = ({ isOpen, onClose, onSave, initialData, isGroupMode = false }) => {
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState<number>(50);
  const [ownerName, setOwnerName] = useState('');
  const [animalType, setAnimalType] = useState('sheep');

  useEffect(() => {
    if (initialData) {
      setName(initialData.name);
      setCapacity(initialData.capacity || 50);
      setOwnerName(initialData.ownerName || '');
      setAnimalType(initialData.animalType || 'sheep');
    } else {
      resetForm();
    }
  }, [initialData, isOpen]);

  const resetForm = () => {
    setName('');
    setCapacity(50);
    setOwnerName('');
    setAnimalType('sheep');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const penData: Pen = {
      id: initialData ? initialData.id : generateId(),
      name,
      lastCleaned: initialData?.lastCleaned || new Date().toISOString(),
      isGroup: isGroupMode,
      // Only include specific fields if it's NOT a group
      ...(!isGroupMode && {
        capacity: capacity > 0 ? capacity : 50,
        // Preserve existing count if editing, otherwise default to 0
        currentCount: initialData?.currentCount || 0,
      }),
      // Include group-specific fields
      ...(isGroupMode && {
        ownerName: ownerName.trim() || undefined,
        animalType: animalType || 'sheep',
      })
    };
    onSave(penData);
    onClose();
    resetForm();
  };

  if (!isOpen) return null;

  const field = "w-full h-12 px-4 bg-white text-gray-800 border border-gray-200 rounded-2xl focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none text-sm font-bold text-start transition placeholder:text-gray-300 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-100";
  const label = "block text-xs font-black text-gray-600 dark:text-gray-300 mb-2 text-start";
  const title = initialData
    ? (isGroupMode ? tr("تعديل الحظيرة") : tr("تعديل القسم"))
    : (isGroupMode ? tr("حظيرة جديدة") : tr("قسم جديد"));
  const step = (d: number) => setCapacity(c => Math.max(1, (Number(c) || 0) + d));

  return (
    <div className="modal-backdrop fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="bg-paper rounded-sheet w-full max-w-sm shadow-2xl overflow-hidden animate-scale-in dark:bg-slate-900">
        <div className="home-hero flex justify-between items-center px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200">
              <Sym name={isGroupMode ? (initialData ? 'barn' : 'add-barn') : 'barn'} size={22} />
            </span>
            <div className="leading-tight text-start">
              <h2 className="text-base font-bold text-white">{title}</h2>
              <p className="text-[11px] text-white/60 font-semibold mt-0.5">{isGroupMode ? tr("الحظيرة تجمع أقسامك") : tr("الأقسام داخل الحظيرة")}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition" aria-label={tr("إغلاق")}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className={label}>{isGroupMode ? tr("اسم الحظيرة الرئيسية") : tr("مسمى القسم")}</label>
            <input
              required
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isGroupMode ? tr("مثال: الحظيرة الشمالية") : tr("مثال: قسم أ")}
              className={field}
            />
          </div>

          {isGroupMode && (
            <>
              <div>
                <label className={label}>{tr("اسم المالك")} <span className="font-semibold text-gray-400">{tr("(اختياري)")}</span></label>
                <input type="text" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder={tr("أدخل اسم المالك...")} className={field} />
              </div>

              {!initialData && (
                <CustomSelect
                  label={tr("تصنيف الحيوانات")}
                  value={animalType}
                  onChange={(val) => setAnimalType(val)}
                  options={[
                    { value: 'sheep', label: tr("أغنام (ضأن/ماعز)") },
                    { value: 'camels', label: tr("إبل (قريباً)"), disabled: true },
                    { value: 'cows', label: tr("أبقار (قريباً)"), disabled: true },
                    { value: 'chickens', label: tr("دواجن (دجاج) (قريباً)"), disabled: true },
                    { value: 'pigeons', label: tr("حمام (قريباً)"), disabled: true },
                    { value: 'horses', label: tr("خيول (قريباً)"), disabled: true },
                    { value: 'other', label: tr("أخرى (قريباً)"), disabled: true }
                  ]}
                />
              )}
            </>
          )}

          {!isGroupMode && (
            <div>
              <label className={label}>{tr("السعة الاستيعابية القصوى")}</label>
              <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-2xl p-1.5 dark:bg-slate-800 dark:border-slate-700">
                <button type="button" onClick={() => step(-5)} className="w-11 h-11 rounded-xl bg-gray-50 text-gray-600 text-xl font-black hover:bg-gray-100 active:scale-95 transition dark:bg-slate-900 dark:text-gray-300" aria-label="-5">−</button>
                <div className="flex-1 flex items-baseline justify-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={capacity > 0 ? String(capacity) : ''}
                    placeholder="50"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setCapacity(parseInt(e.target.value.replace(/\D/g, '').slice(0, 5)) || 0)}
                    className="w-20 bg-transparent text-center text-2xl font-black text-gray-900 outline-none tabular-nums placeholder:text-gray-300 dark:text-white"
                  />
                  <span className="text-xs font-bold text-gray-400">{tr("رأس")}</span>
                </div>
                <button type="button" onClick={() => step(5)} className="w-11 h-11 rounded-xl bg-brand-50 text-brand-700 text-xl font-black hover:bg-brand-100 active:scale-95 transition dark:bg-orange-400/10 dark:text-orange-300" aria-label="+5">+</button>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full h-14 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-black text-sm rounded-2xl transition shadow-brand dark:bg-orange-500 dark:text-slate-950"
          >
            <Check size={20} strokeWidth={3} />
            <span>{initialData ? tr("حفظ التعديلات") : isGroupMode ? tr("إضافة الحظيرة") : tr("إضافة القسم")}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
