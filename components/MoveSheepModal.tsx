import React, { useState, useRef, useEffect } from 'react';
import { X, ChevronDown } from 'lucide-react';
import { ArrowRightLeft } from './symIcons';
import { Pen } from '../types';

import { tr } from '../constants/i18n';

interface MoveSheepModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMove: (targetPenId: string, reason?: string) => void;
  /** The X button: defaults to onClose. */
  onCancel?: () => void;
  currentPenId: string;
  availablePens: Pen[]; // Pens in the same group
}

// Custom icons
// Exclusion type picker: a round picture on a tinted card (pictures in public/icons/exclusion).
const EXCLUSION_OPTIONS: { id: 'ذبح' | 'ميت' | 'بيع' | 'آخر'; img: string; card: string; active: string; text: string }[] = [
  { id: 'ذبح', img: 'icons/exclusion/slaughter.png', text: 'text-red-600 dark:text-red-400',
    card: 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40', active: 'border-red-600 dark:border-red-500 ring-2 ring-red-600/20' },
  { id: 'ميت', img: 'icons/exclusion/dead.png', text: 'text-rose-900 dark:text-rose-300',
    card: 'bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40', active: 'border-rose-900 dark:border-rose-400 ring-2 ring-rose-900/20' },
  { id: 'بيع', img: 'icons/exclusion/sale.png', text: 'text-green-600 dark:text-green-400',
    card: 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900/40', active: 'border-green-600 dark:border-green-500 ring-2 ring-green-600/20' },
  { id: 'آخر', img: 'icons/exclusion/other.png', text: 'text-slate-600 dark:text-slate-300',
    card: 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700', active: 'border-slate-600 dark:border-slate-400 ring-2 ring-slate-600/20' },
];

export const MoveSheepModal: React.FC<MoveSheepModalProps> = ({ isOpen, onClose, onCancel, onMove, currentPenId, availablePens }) => {
  const [targetPenId, setTargetPenId] = useState('');
  const [exclusionType, setExclusionType] = useState<'ذبح' | 'ميت' | 'بيع' | 'آخر' | ''>('');
  const [reason, setReason] = useState('');
  const [saleAmount, setSaleAmount] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Filter out the current pen
  const validTargets = availablePens.filter(p => p.id !== currentPenId);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset state when modal is closed
  useEffect(() => {
    if (!isOpen) {
      setTargetPenId('');
      setExclusionType('');
      setReason('');
      setSaleAmount('');
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (targetPenId) {
      setIsSubmitting(true);
      const isExclusion = targetPenId.includes('mortality');
      let finalReason = undefined;
      if (isExclusion) {
        if (exclusionType === 'آخر') {
          finalReason = reason;
        } else if (exclusionType === 'بيع') {
          finalReason = `بيع - بقيمة ${saleAmount} ريال`;
        } else {
          finalReason = exclusionType;
        }
      }

      onMove(targetPenId, finalReason);
      onClose();
      setTargetPenId('');
      setExclusionType('');
      setReason('');
      setSaleAmount('');
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const isExclusion = targetPenId.includes('mortality');
  const isExclusionValid = !isExclusion || (
    exclusionType !== '' && (
      (exclusionType === 'آخر' && reason.trim() !== '') ||
      (exclusionType === 'بيع' && saleAmount.trim() !== '') ||
      (exclusionType !== 'آخر' && exclusionType !== 'بيع')
    )
  );

  // Dynamic theme based on selected exclusion type
  const getExclusionTheme = () => {
    switch (exclusionType) {
      case 'ذبح':
        return {
          btnClass: 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/25 dark:shadow-red-900/30',
          icon: null,
        };
      case 'ميت':
        return {
          btnClass: 'bg-red-900 hover:bg-red-950 text-white shadow-red-900/30 dark:shadow-red-950/40',
          icon: null,
        };
      case 'بيع':
        return {
          btnClass: 'bg-green-600 hover:bg-green-700 text-white shadow-green-600/25 dark:shadow-green-900/30',
          icon: null,
        };
      case 'آخر':
        return {
          btnClass: 'bg-slate-700 hover:bg-slate-800 text-white shadow-slate-700/25 dark:shadow-slate-800/35',
          icon: null,
        };
      default:
        return {
          btnClass: 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20',
          icon: null,
        };
    }
  };

  const submitBtnTheme: { btnClass: string; icon: React.ReactNode } = isExclusion
    ? getExclusionTheme()
    : {
        btnClass: 'bg-brand-600 hover:bg-brand-700 text-white shadow-brand',
        icon: <ArrowRightLeft size={20} />
      };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 backdrop-blur-sm">
      <div className="bg-paper dark:bg-slate-900 rounded-sheet w-full max-w-sm shadow-2xl overflow-hidden transition-colors duration-200">
        <div className={`flex justify-between items-center px-5 py-4 text-white transition-colors duration-300 ${
          isExclusion ? 'bg-red-700' : 'home-hero'
        }`}>
          <h2 className="text-base font-bold flex items-center gap-2 text-white">
            {!isExclusion && <ArrowRightLeft size={20} />}
            {isExclusion ? tr("الاجراءات (استبعاد الحيوان)") : tr("الاجراءات (نقل إلى قسم آخر)")}
          </h2>
          <button type="button" onClick={onCancel || onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">

          {validTargets.length === 0 ? (
             <div className="text-center text-gray-500 dark:text-gray-400 py-4">
               {tr("لا توجد أقسام أخرى في هذه الحظيرة للنقل إليها.")}
             </div>
          ) : (
            <div className="relative" ref={dropdownRef}>
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">{tr("اختر القسم المستهدف")}</label>
              <button
                type="button"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className={`w-full h-12 px-4 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border rounded-xl outline-none flex items-center justify-between transition-colors shadow-sm ${isDropdownOpen ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-gray-200 dark:border-slate-700'}`}
              >
                <span className="font-semibold text-[15px] truncate">
                  {targetPenId
                    ? (() => {
                        const p = validTargets.find(t => t.id === targetPenId);
                        return p ? (p.id.includes('mortality') ? p.name : tr('{0} (السعة: {1}/{2})', p.name, p.currentCount || 0, p.capacity || 0)) : tr('-- اختر القسم --');
                      })()
                    : tr("-- اختر القسم --")}
                </span>
                <ChevronDown size={18} className={`shrink-0 text-gray-400 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isDropdownOpen && (
                <div className="mt-2 bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 rounded-2xl max-h-64 overflow-y-auto custom-scrollbar animate-fade-in-down">
                  <div className="p-1.5 space-y-1">
                    {validTargets.map(pen => (
                      <button
                        key={pen.id}
                        type="button"
                        onClick={() => {
                          setTargetPenId(pen.id);
                          setIsDropdownOpen(false);
                          if (!pen.id.includes('mortality')) {
                            setExclusionType('');
                            setReason('');
                          }
                        }}
                        className={`w-full flex items-center justify-between gap-2 text-start px-3.5 h-12 rounded-xl text-sm font-semibold transition-all ${
                          targetPenId === pen.id
                            ? 'bg-brand-600 dark:bg-orange-500 text-white dark:text-slate-950 shadow-md'
                            : 'bg-white text-gray-800 dark:bg-slate-800 dark:text-gray-200 hover:bg-brand-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        <span className="truncate">{pen.name}</span>
                        {!pen.id.includes('mortality') && (
                          <span className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-lg ${targetPenId === pen.id ? 'bg-white/20' : 'bg-gray-100 text-gray-500 dark:bg-slate-700 dark:text-gray-400'}`}>
                            {pen.currentCount || 0}/{pen.capacity || 0}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {isExclusion && (
            <div className="animate-fade-in space-y-4">
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">{tr("نوع الاستبعاد")}</label>

              <div className="grid grid-cols-2 gap-3">
                {EXCLUSION_OPTIONS.map(o => {
                  const active = exclusionType === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setExclusionType(o.id);
                        setReason(o.id === 'آخر' ? '' : o.id);
                      }}
                      className={`flex flex-col items-center justify-center gap-2 py-4 px-3 rounded-2xl border-2 text-center transition-all duration-200 cursor-pointer ${o.card} ${
                        active ? `${o.active} scale-[1.03] shadow-md` : 'hover:brightness-[0.98]'
                      }`}
                    >
                      <img src={o.img} alt="" className="w-16 h-16 select-none pointer-events-none" draggable={false} />
                      <span className={`text-base font-black ${o.text}`}>{tr(o.id)}</span>
                    </button>
                  );
                })}
              </div>

              {exclusionType === 'آخر' && (
                <div className="animate-fade-in space-y-2">
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">{tr("سبب الاستبعاد (إجباري)")}</label>
                  <textarea
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={tr("اكتب سبب استبعاد الحيوان هنا...")}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none resize-none h-24 shadow-sm"
                  />
                </div>
              )}

              {exclusionType === 'بيع' && (
                <div className="animate-fade-in space-y-2">
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">{tr("مبلغ البيع (ريال) (إجباري)")}</label>
                  <input
                    required
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={saleAmount}
                    onChange={(e) => setSaleAmount(e.target.value)}
                    placeholder={tr("أدخل مبلغ البيع بالريال...")}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-green-500 outline-none shadow-sm font-bold text-center text-lg text-green-600 dark:text-green-400 focus:border-green-500"
                  />
                </div>
              )}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={validTargets.length === 0 || !targetPenId || !isExclusionValid}
              className={`w-full flex items-center justify-center gap-2 font-bold py-3.5 px-4 rounded-xl transition-all duration-300 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${submitBtnTheme.btnClass}`}
            >
              {submitBtnTheme.icon}
              <span>
                {isExclusion
                  ? tr("تأكيد الاستبعاد{0}", exclusionType ? ` (${exclusionType})` : '')
                  : tr("تأكيد النقل")}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
