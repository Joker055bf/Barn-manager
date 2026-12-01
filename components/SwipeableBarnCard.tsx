import React from 'react';
import { Trash2, Edit2, Warehouse, ChevronLeft, LayoutGrid, PawPrint } from 'lucide-react';

import { tr } from '../constants/i18n';

interface SwipeableBarnCardProps {
    name: string;
    ownerName?: string;
    onClick: () => void;
    onDelete: () => void;
    onEdit?: () => void;
    showActions?: boolean;
    sectionsCount?: number;
    /** Live animals in the barn (display only). */
    headCount?: number;
    canEdit?: boolean;
    canDelete?: boolean;
}

export const SwipeableBarnCard: React.FC<SwipeableBarnCardProps> = ({
    name,
    ownerName,
    onClick,
    onDelete,
    onEdit,
    showActions = true,
    sectionsCount,
    headCount,
    canEdit = true,
    canDelete = true
}) => {
    return (
        <div
            onClick={onClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
            className="group relative w-full bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-card p-3.5 flex items-center gap-3.5 shadow-sm hover:shadow-lg hover:border-brand-200 dark:hover:border-slate-700 transition-all duration-300 cursor-pointer overflow-hidden"
        >
            {/* Icon tile */}
            <div className="shrink-0 w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 dark:bg-orange-400/10 dark:text-orange-400 flex items-center justify-center transition-colors duration-300 group-hover:bg-brand-600 group-hover:text-white dark:group-hover:bg-orange-400 dark:group-hover:text-slate-950">
                <Warehouse size={26} strokeWidth={1.8} />
            </div>

            {/* Name & counts */}
            <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base text-gray-900 dark:text-gray-100 truncate">{name}</h3>
                {ownerName && (
                    <p className="text-xs text-gray-400 dark:text-slate-500 truncate">{tr("المالك:")} {ownerName}</p>
                )}
                <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                    {sectionsCount !== undefined && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-100 dark:bg-slate-800 dark:text-gray-400 rounded-lg px-2 py-0.5">
                            <LayoutGrid size={12} /> {sectionsCount} {tr("أقسام")}
                        </span>
                    )}
                    {headCount !== undefined && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 bg-brand-50 dark:bg-orange-400/10 dark:text-orange-300 rounded-lg px-2 py-0.5">
                            <PawPrint size={12} /> {headCount} {tr("رأس")}
                        </span>
                    )}
                </div>
            </div>

            {/* Actions */}
            {showActions && (canEdit || canDelete) && (
                <div className="flex flex-col gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {canEdit && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onEdit?.(); }}
                            className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-400 hover:bg-brand-50 hover:text-brand-600 transition dark:hover:bg-slate-800 dark:hover:text-orange-400"
                            title={tr("تعديل الحظيرة")}
                        >
                            <Edit2 size={15} />
                        </button>
                    )}
                    {canDelete && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onDelete(); }}
                            className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-400 hover:bg-red-50 hover:text-red-500 transition dark:hover:bg-red-950/30"
                            title={tr("حذف الحظيرة")}
                        >
                            <Trash2 size={15} />
                        </button>
                    )}
                </div>
            )}

            <ChevronLeft size={20} className="shrink-0 text-gray-300 dark:text-slate-600 rtl:rotate-0 ltr:rotate-180 transition-transform duration-300 group-hover:-translate-x-1 ltr:group-hover:translate-x-1" />
        </div>
    );
};
