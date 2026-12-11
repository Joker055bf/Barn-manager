import React from 'react';
import { Edit2, ChevronLeft } from 'lucide-react';
import { Trash2, Warehouse } from './symIcons';

import { tr } from '../constants/i18n';

interface SwipeableBarnCardProps {
    name: string;
    ownerName?: string;
    onClick: () => void;
    onDelete: () => void;
    onEdit?: () => void;
    showActions?: boolean;
    sectionsCount?: number;
    canEdit?: boolean;
    canDelete?: boolean;
}

/** Barn card on the home screen: a full-width row with the icon, name and edit/delete. */
export const SwipeableBarnCard: React.FC<SwipeableBarnCardProps> = ({
    name,
    ownerName,
    onClick,
    onDelete,
    onEdit,
    showActions = true,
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
            <div className="shrink-0 w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 dark:bg-orange-400/10 dark:text-orange-400 flex items-center justify-center transition-colors duration-300 group-hover:bg-brand-600 group-hover:text-white dark:group-hover:bg-orange-400 dark:group-hover:text-slate-950">
                <Warehouse size={26} strokeWidth={1.8} />
            </div>

            <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base text-gray-900 dark:text-gray-100 truncate">{name}</h3>
                {ownerName && (
                    <p className="text-xs text-gray-400 dark:text-slate-500 truncate">{tr("المالك:")} {ownerName}</p>
                )}
            </div>

            {showActions && (canEdit || canDelete) && (
                <div className="flex gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {canEdit && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onEdit?.(); }}
                            className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-400 hover:bg-brand-50 hover:text-brand-600 transition dark:hover:bg-slate-800 dark:hover:text-orange-400"
                            title={tr("تعديل الحظيرة")}
                        >
                            <Edit2 size={16} />
                        </button>
                    )}
                    {canDelete && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onDelete(); }}
                            className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-400 hover:bg-red-50 hover:text-red-500 transition dark:hover:bg-red-950/30"
                            title={tr("حذف الحظيرة")}
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            )}

            <ChevronLeft size={20} className="shrink-0 text-gray-300 dark:text-slate-600 ltr:rotate-180" />
        </div>
    );
};
