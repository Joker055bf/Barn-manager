import React, { useState, useEffect } from 'react';
import { ArrowUp, ArrowDown, X } from 'lucide-react';
import { ArrowRightLeft } from 'lucide-react';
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

  useEffect(() => {
    if (isOpen) {
      const filtered = selectedGroupId
        ? pens.filter(p => p.parentId === selectedGroupId)
        : pens.filter(p => p.isGroup || !p.parentId);

      // Sort them by their current sortOrder
      const sorted = [...filtered].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      setLocalPens(sorted);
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

  return (
    <div className="modal-backdrop fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-brand-900/30 backdrop-blur-md" onClick={onClose} />

      {/* Dialog */}
      <div className="bg-paper dark:bg-slate-900 rounded-sheet w-full max-w-md shadow-2xl z-10 animate-scale-in relative overflow-hidden">
        <div className="home-hero flex justify-between items-center px-5 py-4 text-white">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <ArrowRightLeft size={20} className="text-orange-200 rotate-90" />
            <span>{selectedGroupId ? tr("إعادة ترتيب الأقسام") : tr("إعادة ترتيب الحظائر")}</span>
          </h3>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
            <X size={20} />
          </button>
        </div>
        <div className="p-5">

        <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 font-bold leading-relaxed">
          {selectedGroupId ? tr("استخدم الأسهم لتغيير ترتيب ظهور الأقسام في الشاشة الرئيسية، ثم اضغط حفظ لتحديث الترتيب في السحابة.") : tr("استخدم الأسهم لتغيير ترتيب الحظائر، ثم اضغط حفظ.")}
        </p>

        <div className="space-y-2 max-h-80 overflow-y-auto ps-1 mb-6 custom-scrollbar">
          {localPens.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-xs font-bold">{selectedGroupId ? tr("لا يوجد أقسام لترتيبها") : tr("لا يوجد حظائر لترتيبها")}</div>
          ) : (
            localPens.map((pen, index) => (
              <div
                key={pen.id}
                className="flex items-center justify-between p-3 bg-white dark:bg-slate-800/50 rounded-2xl border border-gray-100 dark:border-slate-800 hover:border-brand-500/20 transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-brand-500/5 dark:bg-orange-500/10 flex items-center justify-center text-brand-500 dark:text-orange-400">
                    <span className="text-xs font-black">{index + 1}</span>
                  </div>
                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">{pen.name}</span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    disabled={index === 0 || isSaving}
                    onClick={() => moveItem(index, 'up')}
                    className="p-2 rounded-xl text-gray-400 hover:text-brand-500 hover:bg-brand-500/5 dark:hover:text-orange-400 dark:hover:bg-orange-500/10 disabled:opacity-30 disabled:pointer-events-none transition-all"
                    title={tr("تحريك لأعلى")}
                  >
                    <ArrowUp size={14} className="stroke-[3]" />
                  </button>
                  <button
                    disabled={index === localPens.length - 1 || isSaving}
                    onClick={() => moveItem(index, 'down')}
                    className="p-2 rounded-xl text-gray-400 hover:text-brand-500 hover:bg-brand-500/5 dark:hover:text-orange-400 dark:hover:bg-orange-500/10 disabled:opacity-30 disabled:pointer-events-none transition-all"
                    title={tr("تحريك لأسفل")}
                  >
                    <ArrowDown size={14} className="stroke-[3]" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex gap-3">
          <button
            disabled={isSaving}
            onClick={handleConfirm}
            className="flex-1 py-3.5 bg-brand-600 text-white rounded-2xl text-sm font-bold hover:bg-brand-700 transition-all shadow-brand dark:bg-orange-500 dark:text-slate-950 disabled:opacity-50"
          >
            {isSaving ? tr("جاري الحفظ...") : tr("حفظ الترتيب الجديد")}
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
    </div>
  );
};
