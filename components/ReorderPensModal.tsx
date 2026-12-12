import React, { useState, useEffect } from 'react';
import { ChevronUp, ChevronDown, X } from 'lucide-react';
import { Sym } from './Sym';
import { Pen } from '../types';

import { tr, isEnglish } from '../constants/i18n';

interface ReorderPensModalProps {
  isOpen: boolean;
  onClose: () => void;
  pens: Pen[];
  selectedGroupId: string | null;
  onSave: (orderedPens: Pen[]) => Promise<void>;
}

export const ReorderPensModal: React.FC<ReorderPensModalProps> = ({
  isOpen,
  onClose,
  pens,
  selectedGroupId,
  onSave,
}) => {
  const [localPens, setLocalPens] = useState<Pen[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [lastMoved, setLastMoved] = useState<string | null>(null);
  const [originalIds, setOriginalIds] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const filtered = selectedGroupId
        ? pens.filter(p => p.parentId === selectedGroupId)
        : pens.filter(p => p.isGroup || !p.parentId);

      // Sort them by their current sortOrder
      const sorted = [...filtered].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      setLocalPens(sorted);
      setOriginalIds(sorted.map(p => p.id).join());
      setLastMoved(null);
    }
  }, [isOpen, pens, selectedGroupId]);

  if (!isOpen) return null;

  const moveItem = (index: number, direction: 'up' | 'down') => {
    const nextIndex = direction === 'up' ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= localPens.length) return;

    const updated = [...localPens];
    const temp = updated[index];
    updated[index] = updated[nextIndex];
    updated[nextIndex] = temp;
    setLocalPens(updated);
    setLastMoved(temp.id);
  };

  const handleConfirm = async () => {
    setIsSaving(true);
    try {
      await onSave(localPens);
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const changed = localPens.map(p => p.id).join() !== originalIds;
  const what = selectedGroupId ? tr("الأقسام") : tr("الحظائر");

  return (
    <div className="modal-backdrop fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="absolute inset-0 bg-brand-900/30 backdrop-blur-md" onClick={onClose} />

      <div className="bg-paper dark:bg-slate-900 rounded-sheet w-full max-w-md shadow-2xl z-10 animate-scale-in relative overflow-hidden flex flex-col max-h-[88vh]">
        {/* header */}
        <div className="home-hero flex justify-between items-center px-5 py-4 text-white shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200">
              <Sym name="sort" size={20} />
            </span>
            <div className="leading-tight text-start">
              <h3 className="text-base font-bold text-white">{selectedGroupId ? tr("إعادة ترتيب الأقسام") : tr("إعادة ترتيب الحظائر")}</h3>
              <p className="text-[11px] text-white/60 font-semibold mt-0.5">{tr("حرّك بالأسهم، الأول يطلع أول")}</p>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition" aria-label={tr("إغلاق")}>
            <X size={20} />
          </button>
        </div>

        {/* list */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 py-4">
          {localPens.length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-xs font-bold">{selectedGroupId ? tr("لا يوجد أقسام لترتيبها") : tr("لا يوجد حظائر لترتيبها")}</div>
          ) : (
            <ol className="space-y-2">
              {localPens.map((pen, index) => {
                const moved = lastMoved === pen.id;
                return (
                  <li
                    key={pen.id}
                    className={`flex items-center gap-3 ps-2 pe-1.5 py-1.5 rounded-2xl border bg-white dark:bg-slate-800/60 transition-all duration-300 ${
                      moved ? 'border-brand-500 ring-2 ring-brand-500/15 dark:border-orange-400 dark:ring-orange-400/15' : 'border-gray-100 dark:border-slate-800'
                    }`}
                  >
                    <span className={`w-8 h-8 shrink-0 rounded-xl flex items-center justify-center text-xs font-black tabular-nums transition-colors ${
                      moved ? 'bg-brand-600 text-white dark:bg-orange-500 dark:text-slate-950' : 'bg-brand-50 text-brand-700 dark:bg-orange-500/10 dark:text-orange-300'
                    }`}>{index + 1}</span>
                    <div className="flex-1 min-w-0 text-start">
                      <div className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{pen.name}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        disabled={index === 0 || isSaving}
                        onClick={() => moveItem(index, 'up')}
                        className="w-10 h-10 rounded-xl flex items-center justify-center bg-gray-50 text-gray-600 hover:bg-brand-50 hover:text-brand-700 active:scale-95 dark:bg-slate-900 dark:text-gray-300 dark:hover:text-orange-300 disabled:opacity-25 disabled:pointer-events-none transition"
                        title={tr("تحريك لأعلى")}
                        aria-label={tr("تحريك لأعلى")}
                      >
                        <ChevronUp size={20} strokeWidth={2.75} />
                      </button>
                      <button
                        disabled={index === localPens.length - 1 || isSaving}
                        onClick={() => moveItem(index, 'down')}
                        className="w-10 h-10 rounded-xl flex items-center justify-center bg-gray-50 text-gray-600 hover:bg-brand-50 hover:text-brand-700 active:scale-95 dark:bg-slate-900 dark:text-gray-300 dark:hover:text-orange-300 disabled:opacity-25 disabled:pointer-events-none transition"
                        title={tr("تحريك لأسفل")}
                        aria-label={tr("تحريك لأسفل")}
                      >
                        <ChevronDown size={20} strokeWidth={2.75} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* actions */}
        <div className="shrink-0 border-t border-gray-100 dark:border-slate-800 px-4 py-3 flex gap-2.5 bg-paper dark:bg-slate-900">
          <button
            disabled={isSaving || !changed}
            onClick={handleConfirm}
            className="flex-[2] py-3.5 bg-brand-600 text-white rounded-2xl text-sm font-bold hover:bg-brand-700 transition-all shadow-brand dark:bg-orange-500 dark:text-slate-950 disabled:opacity-40 disabled:shadow-none"
          >
            {isSaving ? tr("جاري الحفظ...") : changed ? tr("حفظ الترتيب الجديد") : tr("رتّب {0} أول", what)}
          </button>
          <button
            disabled={isSaving}
            onClick={onClose}
            className="flex-1 py-3.5 bg-white border border-gray-200 text-gray-600 rounded-2xl text-sm font-bold hover:bg-gray-50 transition-all dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300"
          >
            {tr("إلغاء")}
          </button>
        </div>
      </div>
    </div>
  );
};
