import React from 'react';
import { CheckCircle, AlertTriangle, AlertCircle, X } from 'lucide-react';

import { tr, isEnglish } from '../constants/i18n';
export type AlertType = 'success' | 'warning' | 'error' | 'confirm';

interface CustomAlertProps {
  isOpen: boolean;
  type: AlertType;
  title: string;
  message: string | React.ReactNode;
  onConfirm: () => void;
  onCancel?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
}

const CustomAlert: React.FC<CustomAlertProps> = ({
  isOpen,
  type,
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel = tr('تم'),
  cancelLabel = tr('إلغاء')
}) => {
  if (!isOpen) return null;

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="text-brand-600 dark:text-orange-400" size={30} />;
      case 'warning':
      case 'confirm':
        return <AlertTriangle className="text-amber-600" size={30} />;
      case 'error':
        return <AlertCircle className="text-red-600" size={30} />;
      default:
        return null;
    }
  };

  const getThemeColor = () => {
    switch (type) {
      case 'success': return 'bg-brand-600 hover:bg-brand-700';
      case 'warning':
      case 'confirm': return 'bg-brand-600 hover:bg-brand-700';
      case 'error': return 'bg-red-600 hover:bg-red-700';
      default: return 'bg-brand-500';
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[999] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="bg-paper dark:bg-slate-900 rounded-sheet w-full max-w-sm shadow-2xl overflow-hidden animate-scale-in">
        <div className="p-6 flex flex-col items-center text-center">
          <div className={`mb-4 w-16 h-16 rounded-2xl flex items-center justify-center ${type === 'error' ? 'bg-red-50 dark:bg-red-950/30' : type === 'success' ? 'bg-brand-50 dark:bg-orange-400/10' : 'bg-amber-50 dark:bg-amber-900/20'}`}>
            {getIcon()}
          </div>
          
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1.5">
            {title}
          </h3>
          
          <div className="text-sm text-gray-500 dark:text-slate-400 leading-relaxed mb-6 w-full">
            {message}
          </div>
          
          <div className="flex gap-3 w-full">
            {type === 'confirm' && onCancel && (
              <button
                onClick={onCancel}
                className="flex-1 py-3.5 bg-white border border-gray-200 dark:bg-slate-800 dark:border-slate-700 text-gray-600 dark:text-slate-300 rounded-2xl font-bold hover:bg-gray-50 dark:hover:bg-slate-700 transition-all active:scale-95"
              >
                {cancelLabel}
              </button>
            )}
            <button
              onClick={onConfirm}
              className={`flex-1 py-3.5 ${getThemeColor()} text-white rounded-2xl font-bold shadow-md transition-all active:scale-95`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomAlert;
