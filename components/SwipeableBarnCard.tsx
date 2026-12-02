import React from 'react';
import { Trash2, Edit2, Warehouse } from 'lucide-react';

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

/** Barn tile on the home screen: a small square (three per row on a phone) with the icon and name. */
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
            className="group relative aspect-square w-full bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-card p-2.5 flex flex-col items-center justify-center text-center gap-2 shadow-sm hover:shadow-md hover:border-brand-200 dark:hover:border-slate-700 transition-all duration-300 cursor-pointer"
        >
            <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 dark:bg-orange-400/10 dark:text-orange-400 flex items-center justify-center transition-colors duration-300 group-hover:bg-brand-600 group-hover:text-white dark:group-hover:bg-orange-400 dark:group-hover:text-slate-950">
                <Warehouse size={22} strokeWidth={1.8} />
            </div>
            <div className="w-full min-w-0">
                <h3 className="font-bold text-sm text-gray-900 dark:text-gray-100 leading-tight line-clamp-2">{name}</h3>
                {ownerName && (
                    <p className="text-[10px] text-gray-400 dark:text-slate-500 truncate mt-0.5">{tr("المالك:")} {ownerName}</p>
                )}
            </div>

            {showActions && (canEdit || canDelete) && (
                <div className="absolute top-1 inset-x-1 flex justify-between" onClick={(e) => e.stopPropagation()}>
                    {canEdit ? (
                        <button
                            onClick={(e) => { e.stopPropagation(); onEdit?.(); }}
                            className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-400 hover:bg-brand-50 hover:text-brand-600 transition dark:hover:bg-slate-800 dark:hover:text-orange-400"
                            title={tr("تعديل الحظيرة")}
                        >
                            <Edit2 size={14} />
                        </button>
                    ) : <span />}
                    {canDelete && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onDelete(); }}
                            className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-400 hover:bg-red-50 hover:text-red-500 transition dark:hover:bg-red-950/30"
                            title={tr("حذف الحظيرة")}
                        >
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};
