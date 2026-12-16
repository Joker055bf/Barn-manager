import React, { useState, useRef } from 'react';
import { User, WorkerPermissions, DEFAULT_WORKER_PERMISSIONS, effectivePermission, Pen } from '../types';
import { X, UserPlus, Eye, EyeOff, ChevronDown, ChevronUp, Edit3, Check, Shield, History, Lock, Camera, Archive } from 'lucide-react';
import { symIcon, SymName } from './Sym';
import { Trash2, ShieldCheck, Wallet, Wheat, Skull, ArrowRightLeft, Activity, Bell, Warehouse } from './symIcons';

import { tr, isEnglish } from '../constants/i18n';

const isValidAvatar = (av?: string) => !!av && (av.startsWith('data:') || av.startsWith('http') || av.startsWith('/'));

interface WorkerManageModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  onAddWorker: (username: string, password: string, name: string, permissions: WorkerPermissions, accessiblePens: string[], avatar?: string, permissionsPerBarn?: { [barnId: string]: WorkerPermissions }) => Promise<void>;
  onUpdateWorker: (userId: string, permissions: WorkerPermissions, accessiblePens: string[], avatar?: string, permissionsPerBarn?: { [barnId: string]: WorkerPermissions }) => void;
  onDeleteWorker: (userId: string) => void;
  onResetWorkerPassword: (userId: string, newPassword: string) => Promise<void>;
  pens: Pen[];
  onShowAlert?: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
  onShowConfirm?: (title: string, message: string, onConfirm: () => void) => void;
}

const BarnAccessToggle: React.FC<{ pens: Pen[], selectedIds: string[], onChange: (ids: string[]) => void }> = ({ pens, selectedIds, onChange }) => {
  const mainPens = pens.filter(p => !p.parentId && p.isGroup);

  return (
    <div className="space-y-2">
      {mainPens.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-2">{tr("لا توجد حظائر مسجلة حالياً")}</p>
      ) : (
        mainPens.map(pen => {
          const isSelected = selectedIds.includes(pen.id);
          return (
            <div
              key={pen.id}
              className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer ${
                isSelected ? 'bg-white border-emerald-200 ring-1 ring-emerald-100' : 'bg-gray-50/50 border-gray-100 opacity-60'
              }`}
              onClick={() => {
                if (isSelected) onChange(selectedIds.filter(id => id !== pen.id));
                else onChange([...selectedIds, pen.id]);
              }}
            >
              <div className="flex items-center gap-2.5">
                <div className={`p-1.5 rounded-lg ${isSelected ? 'text-emerald-600 bg-emerald-50' : 'text-gray-400 bg-gray-100'}`}>
                  <Warehouse size={14} />
                </div>
                <span className={`text-xs font-bold ${isSelected ? 'text-gray-800' : 'text-gray-400'}`}>
                  {pen.name}
                </span>
              </div>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition ${
                isSelected ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-gray-300 bg-white'
              }`}>
                {isSelected && <Check size={12} strokeWidth={4} />}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

const SYM = (name: SymName) => symIcon(name);
const PERMISSION_LABELS: { key: keyof WorkerPermissions; label: string; icon: any }[] = [
  { key: 'canAddAnimals',     label: tr("إضافة رأس"),          icon: SYM('add-sheep') },
  { key: 'canEditAnimals',    label: tr("تعديل رأس"),          icon: Edit3 },
  { key: 'canEditReproduction', label: tr("تغيير حالة الحمل"), icon: SYM('breeding') },
  { key: 'canDeleteAnimals',  label: tr("حذف رأس"),            icon: SYM('delete') },
  { key: 'canMoveAnimals',    label: tr("نقل رأس"),            icon: SYM('move') },
  { key: 'canAddMedical',     label: tr("التلقيح والعلاج"),    icon: SYM('vaccine') },
  { key: 'canViewFeed',       label: tr("عرض المخزون"),        icon: SYM('feed') },
  { key: 'canEditFeed',       label: tr("تعديل وإضافة المخزون"), icon: SYM('hay') },
  { key: 'canViewFinance',    label: tr("عرض المالية"),        icon: SYM('coins') },
  { key: 'canAddExpenses',    label: tr("إضافة مصروفات"),      icon: SYM('expense') },
  { key: 'canAddSales',       label: tr("إضافة مبيعات"),       icon: SYM('sell') },
  { key: 'canDeleteExpenses', label: tr("حذف مصروفات ومبيعات"), icon: SYM('delete') },
  { key: 'canViewVaccines',   label: tr("عرض صفحة التحصين"),   icon: SYM('vaccine') },
  { key: 'canUseChat',        label: tr("المحادثات"),          icon: SYM('chat') },
  { key: 'canViewReports',    label: tr("عرض إدارة الأعلاف والتقارير"), icon: SYM('summary') },
  { key: 'canViewDeaths',     label: tr("عرض المستبعدة"),      icon: SYM('dead') },
  { key: 'canAddDeath',       label: tr("القيام بالاستبعاد"),  icon: SYM('exclude') },
  { key: 'canViewProduction', label: tr("عرض سجل الإنتاج"),    icon: SYM('birth') },
  { key: 'canViewEvents',     label: tr("عرض سجل الأحداث"),    icon: History },
  { key: 'canViewAlerts',     label: tr("عرض التنبيهات"),      icon: SYM('bell') },
  { key: 'canArchiveAlerts',  label: tr("أرشفة التنبيهات"),    icon: Archive },
  { key: 'canViewActivity',   label: tr("عرض اسم القائم بالعمل"), icon: SYM('worker') },
  { key: 'canReorderPens',    label: tr("إعادة ترتيب الأقسام"), icon: SYM('sort') },
  { key: 'canAddPens',        label: tr("إضافة قسم"),          icon: SYM('barn') },
  { key: 'canEditPens',       label: tr("تعديل قسم"),          icon: Edit3 },
  { key: 'canDeletePens',     label: tr("حذف قسم"),            icon: SYM('delete') },
  { key: 'canAddBarns',       label: tr("إضافة حظيرة"),        icon: SYM('add-barn') },
  { key: 'canEditBarns',      label: tr("تعديل حظيرة"),        icon: Edit3 },
  { key: 'canDeleteBarns',    label: tr("حذف حظيرة"),          icon: SYM('delete') },
];

// Sections of the list, each with its own colour.
const PERMISSION_GROUPS: { title: string; tone: string; keys: (keyof WorkerPermissions)[] }[] = [
  { title: tr("الحيوانات"), tone: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-400/10', keys: ['canAddAnimals', 'canEditAnimals', 'canEditReproduction', 'canDeleteAnimals', 'canMoveAnimals'] },
  { title: tr("الصحة والاستبعاد"), tone: 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-400/10', keys: ['canAddMedical', 'canViewVaccines', 'canViewDeaths', 'canAddDeath'] },
  { title: tr("المخزون"), tone: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-400/10', keys: ['canViewFeed', 'canEditFeed'] },
  { title: tr("المالية"), tone: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-400/10', keys: ['canViewFinance', 'canAddExpenses', 'canAddSales', 'canDeleteExpenses'] },
  { title: tr("التقارير والسجلات"), tone: 'text-teal-700 bg-teal-50 dark:text-teal-300 dark:bg-teal-400/10', keys: ['canViewReports', 'canViewProduction', 'canViewEvents', 'canViewActivity'] },
  { title: tr("التنبيهات والمحادثات"), tone: 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-400/10', keys: ['canViewAlerts', 'canArchiveAlerts', 'canUseChat'] },
  { title: tr("الأقسام والحظائر"), tone: 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-400/10', keys: ['canReorderPens', 'canAddPens', 'canEditPens', 'canDeletePens', 'canAddBarns', 'canEditBarns', 'canDeleteBarns'] },
];

interface PermissionToggleProps {
  permissions: WorkerPermissions;
  onChange: (key: keyof WorkerPermissions, value: boolean) => void;
}

const Switch: React.FC<{ on: boolean; partial?: boolean }> = ({ on, partial }) => (
  <span className={`relative inline-flex w-11 h-6 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-emerald-500' : partial ? 'bg-emerald-200 dark:bg-emerald-900' : 'bg-gray-200 dark:bg-slate-700'}`} aria-hidden>
    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${on ? 'start-[22px]' : 'start-0.5'}`} />
  </span>
);

const PermissionToggle: React.FC<PermissionToggleProps> = ({ permissions, onChange }) => {
  const byKey = new Map(PERMISSION_LABELS.map(p => [p.key, p]));
  return (
    <div className="space-y-3">
      {PERMISSION_GROUPS.map(g => {
        const onCount = g.keys.filter(k => effectivePermission(permissions, k)).length;
        const all = onCount === g.keys.length;
        return (
          <section key={g.title} className="rounded-2xl border border-gray-100 bg-white overflow-hidden dark:bg-slate-900 dark:border-slate-800">
            {/* group header: name, how many are on, all on / off */}
            <button
              type="button"
              onClick={() => g.keys.forEach(k => onChange(k, !all))}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-gray-50/70 dark:bg-slate-800/50"
            >
              <span className="flex items-center gap-2">
                <span className={`text-[11px] font-black px-2 py-0.5 rounded-md ${g.tone}`}>{g.title}</span>
                <span className="text-[11px] font-bold text-gray-400 tabular-nums">{onCount}/{g.keys.length}</span>
              </span>
              <span className="flex items-center gap-2 text-[11px] font-bold text-gray-500 dark:text-gray-400">
                {all ? tr("إيقاف الكل") : tr("تشغيل الكل")}
                <Switch on={all} partial={onCount > 0} />
              </span>
            </button>
            <div className="divide-y divide-gray-100 dark:divide-slate-800">
              {g.keys.map(key => {
                const p = byKey.get(key);
                if (!p) return null;
                const on = effectivePermission(permissions, key);
                const Icon = p.icon;
                return (
                  <button
                    key={key}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    onClick={() => onChange(key, !on)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-start hover:bg-gray-50/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className={`w-8 h-8 shrink-0 rounded-xl flex items-center justify-center transition-colors ${on ? g.tone : 'text-gray-300 bg-gray-50 dark:text-slate-600 dark:bg-slate-800'}`}>
                        <Icon size={17} />
                      </span>
                      <span className={`text-sm font-bold truncate ${on ? 'text-gray-800 dark:text-gray-100' : 'text-gray-400'}`}>{p.label}</span>
                    </span>
                    <Switch on={on} />
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export const WorkerManageModal: React.FC<WorkerManageModalProps> = ({
  isOpen, onClose, users, onAddWorker, onUpdateWorker, onDeleteWorker, onResetWorkerPassword, pens, onShowAlert, onShowConfirm
}) => {
  const workers = users.filter(u => u.role === 'worker');

  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});
  const [resettingId, setResettingId] = useState<string | null>(null);
  const handleResetPassword = async (workerId: string) => {
    const pw = (resetPasswords[workerId] || '').trim();
    if (pw.length < 4) {
      onShowAlert?.('warning', tr("تنبيه"), tr("كلمة المرور يجب أن تكون 4 أحرف على الأقل"));
      return;
    }
    setResettingId(workerId);
    try {
      await onResetWorkerPassword(workerId, pw);
      setResetPasswords(prev => ({ ...prev, [workerId]: '' }));
      onShowAlert?.('success', tr("تم التغيير"), tr("تم تعيين كلمة المرور الجديدة. سيُطلب من العامل تسجيل الدخول بها."));
    } catch (e: any) {
      onShowAlert?.('error', tr("فشل التغيير"), e?.message || tr("تعذر تغيير كلمة المرور"));
    } finally {
      setResettingId(null);
    }
  };

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [newPerms, setNewPerms] = useState<WorkerPermissions>({ ...DEFAULT_WORKER_PERMISSIONS });
  const [newAccessiblePens, setNewAccessiblePens] = useState<string[]>([]);
  const [newAvatar, setNewAvatar] = useState<string>('');
  const [newPermsPerBarn, setNewPermsPerBarn] = useState<Record<string, WorkerPermissions>>({});
  const [selectedConfigBarnId, setSelectedConfigBarnId] = useState<string | 'global'>('global');

  const [addError, setAddError] = useState('');
  const [isAddingWorker, setIsAddingWorker] = useState(false);

  // Expanded & editing worker states
  const [expandedWorker, setExpandedWorker] = useState<string | null>(null);
  const [editPerms, setEditPerms] = useState<Record<string, WorkerPermissions>>({});
  const [editAccess, setEditAccess] = useState<Record<string, string[]>>({});
  const [editAvatars, setEditAvatars] = useState<Record<string, string>>({});
  const [editPermsPerBarn, setEditPermsPerBarn] = useState<Record<string, Record<string, WorkerPermissions>>>({});
  const [workerActiveConfigBarnId, setWorkerActiveConfigBarnId] = useState<Record<string, string | 'global'>>({});

  const getWorkerActiveBarnId = (workerId: string): string | 'global' => {
    return workerActiveConfigBarnId[workerId] || 'global';
  };

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const editAvatarInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleExpandWorker = (workerId: string | null) => {
    setExpandedWorker(workerId);
    if (workerId && !editPerms[workerId]) {
      const w = users.find(u => u.id === workerId)!;
      setEditPerms(prev => ({ ...prev, [workerId]: w.permissions || { ...DEFAULT_WORKER_PERMISSIONS } }));
      setEditAccess(prev => ({ ...prev, [workerId]: w.accessiblePens || [] }));
      setEditAvatars(prev => ({ ...prev, [workerId]: w.avatar || '' }));
      setEditPermsPerBarn(prev => ({ ...prev, [workerId]: w.permissionsPerBarn || {} }));
      setWorkerActiveConfigBarnId(prev => ({ ...prev, [workerId]: 'global' }));
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>, workerId?: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 300;
        const MAX_HEIGHT = 300;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);

        if (workerId) {
          setEditAvatars(prev => ({ ...prev, [workerId]: dataUrl }));
        } else {
          setNewAvatar(dataUrl);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleAddWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    if (!newName.trim() || !newUsername.trim() || !newPassword) {
      setAddError(tr("يرجى تعبئة جميع الحقول"));
      return;
    }
    if (newPassword.length < 4) {
      setAddError(tr("كلمة المرور 4 أحرف على الأقل"));
      return;
    }
    if (users.some(u => u.username === newUsername.trim().toLowerCase())) {
      setAddError(tr("اسم المستخدم مستخدم بالفعل"));
      return;
    }

    setIsAddingWorker(true);
    try {
      await onAddWorker(
        newUsername.trim().toLowerCase(),
        newPassword,
        newName.trim(),
        { ...newPerms },
        newAccessiblePens,
        newAvatar,
        newPermsPerBarn
      );

      setNewName(''); setNewUsername(''); setNewPassword('');
      setNewPerms({ ...DEFAULT_WORKER_PERMISSIONS });
      setNewAccessiblePens([]);
      setNewAvatar('');
      setNewPermsPerBarn({});
      setSelectedConfigBarnId('global');
      setShowAddForm(false);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : tr("تعذر إضافة حساب العامل. حاول مجدداً."));
    } finally {
      setIsAddingWorker(false);
    }
  };

  // Helpers for editing worker
  const getWorkerEditPerms = (worker: User): WorkerPermissions => {
    return editPerms[worker.id] || worker.permissions || { ...DEFAULT_WORKER_PERMISSIONS };
  };

  const getWorkerEditAccess = (worker: User): string[] => {
    return editAccess[worker.id] || worker.accessiblePens || [];
  };

  const getWorkerEditAvatar = (worker: User): string => {
    return editAvatars[worker.id] !== undefined ? editAvatars[worker.id] : (worker.avatar || '');
  };

  const getWorkerEditPermsPerBarn = (worker: User, barnId: string): WorkerPermissions => {
    if (editPermsPerBarn[worker.id] && editPermsPerBarn[worker.id][barnId]) {
      return editPermsPerBarn[worker.id][barnId];
    }
    if (worker.permissionsPerBarn && worker.permissionsPerBarn[barnId]) {
      return worker.permissionsPerBarn[barnId];
    }
    return getWorkerEditPerms(worker); // Fallback to general permissions
  };

  const handlePermChange = (workerId: string, key: keyof WorkerPermissions, value: boolean) => {
    const current = getWorkerEditPerms(users.find(u => u.id === workerId)!);
    setEditPerms(prev => ({ ...prev, [workerId]: { ...current, [key]: value } }));
  };

  const handlePermPerBarnChange = (workerId: string, barnId: string, key: keyof WorkerPermissions, value: boolean) => {
    const worker = users.find(u => u.id === workerId)!;
    const current = getWorkerEditPermsPerBarn(worker, barnId);

    setEditPermsPerBarn(prev => {
      const workerBarns = prev[workerId] || {};
      return {
        ...prev,
        [workerId]: {
          ...workerBarns,
          [barnId]: { ...current, [key]: value }
        }
      };
    });
  };

  const handleAccessChange = (workerId: string, ids: string[]) => {
    setEditAccess(prev => ({ ...prev, [workerId]: ids }));
  };

  const handleSaveWorker = (workerId: string) => {
    const perms = editPerms[workerId] || users.find(u => u.id === workerId)?.permissions || { ...DEFAULT_WORKER_PERMISSIONS };
    const access = editAccess[workerId] || users.find(u => u.id === workerId)?.accessiblePens || [];
    const avatar = editAvatars[workerId] !== undefined ? editAvatars[workerId] : (users.find(u => u.id === workerId)?.avatar || '');
    const permsPerBarn = editPermsPerBarn[workerId] || users.find(u => u.id === workerId)?.permissionsPerBarn || {};

    onUpdateWorker(workerId, perms, access, avatar, permsPerBarn);

    if (onShowAlert) onShowAlert('success', tr("تم التحديث"), tr("تم تحديث بيانات وصلاحيات العامل بنجاح."));

    setEditPerms(prev => { const n = { ...prev }; delete n[workerId]; return n; });
    setEditAccess(prev => { const n = { ...prev }; delete n[workerId]; return n; });
    setEditAvatars(prev => { const n = { ...prev }; delete n[workerId]; return n; });
    setEditPermsPerBarn(prev => { const n = { ...prev }; delete n[workerId]; return n; });
    setWorkerActiveConfigBarnId(prev => { const n = { ...prev }; delete n[workerId]; return n; });
    setExpandedWorker(null);
  };

  // Helpers for new worker permissions
  const getNewPermsPerBarn = (barnId: string): WorkerPermissions => {
    return newPermsPerBarn[barnId] || { ...newPerms };
  };

  const handleNewPermPerBarnChange = (barnId: string, key: keyof WorkerPermissions, value: boolean) => {
    const current = getNewPermsPerBarn(barnId);
    setNewPermsPerBarn(prev => ({
      ...prev,
      [barnId]: { ...current, [key]: value }
    }));
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="bg-paper rounded-sheet w-full max-w-lg max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] shadow-2xl overflow-hidden animate-scale-in dark:bg-slate-900 dark:border dark:border-slate-800 flex flex-col">

        {/* Header */}
        <div className="home-hero px-5 py-4 text-white shrink-0">
          <div className="flex justify-between items-center gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center">
                <Shield size={20} className="text-orange-200" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold leading-tight">{tr("إدارة العمال")}</h2>
                <span className="text-xs text-white/60">{workers.length} {tr("حسابات نشطة")}</span>
              </div>
            </div>
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition cursor-pointer">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">

          {/* Add Worker Button */}
          {!showAddForm && (
            <button
              onClick={() => setShowAddForm(true)}
              className="w-full flex items-center justify-center gap-3 py-3.5 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl font-black text-xs transition-all shadow-xl premium-shadow hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <UserPlus size={18} />
              {tr("إضافة حساب عامل جديد")}
            </button>
          )}

          {/* Add Worker Form */}
          {showAddForm && (
            <form onSubmit={handleAddWorker} className="bg-white border border-gray-200 rounded-card p-6 space-y-5 animate-fade-in shadow-xl dark:bg-slate-800 dark:border-slate-700">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4 dark:border-slate-700">
                <h3 className="font-black text-brand-900 text-sm dark:text-orange-100">{tr("بيانات الحساب الجديد")}</h3>
                <button type="button" onClick={() => { setShowAddForm(false); setAddError(''); }} className="text-gray-300 hover:text-red-500 hover:bg-red-50 p-2 rounded-full transition-all cursor-pointer">
                  <X size={20} />
                </button>
              </div>

              {/* Avatar Selector */}
              <div className="flex flex-col items-center">
                <div
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-16 h-16 rounded-full border-2 border-dashed border-gray-300 hover:border-brand-500 dark:hover:border-orange-500 bg-paper dark:bg-slate-900 flex flex-col items-center justify-center cursor-pointer transition relative overflow-hidden group shadow-inner"
                  title={tr("تحميل صورة العامل")}
                >
                  {newAvatar ? (
                    <img src={newAvatar} className="w-full h-full object-cover" alt="Avatar Preview" />
                  ) : (
                    <div className="flex flex-col items-center">
                      <Camera size={18} className="text-gray-400 group-hover:text-brand-500 dark:group-hover:text-orange-500 transition-colors" />
                      <span className="text-[10px] font-bold text-gray-400 mt-1">{tr("صورة العامل")}</span>
                    </div>
                  )}
                </div>
                {newAvatar && (
                  <button
                    type="button"
                    onClick={() => setNewAvatar('')}
                    className="text-[11px] text-red-500 font-bold mt-1.5 hover:underline cursor-pointer"
                  >
                    {tr("حذف الصورة")}
                  </button>
                )}
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleAvatarChange(e)}
                  className="hidden"
                />
              </div>

              <div className="space-y-4">
                <div className="group">
                  <label className="block text-xs font-black text-gray-400 mb-1.5 px-1">{tr("الاسم الكامل")}</label>
                  <input
                    type="text" value={newName} onChange={e => setNewName(e.target.value)}
                    placeholder={tr("مثال: محمد أحمد علي")}
                    className="w-full border border-gray-200 rounded-xl px-5 py-3.5 text-xs font-bold outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 bg-gray-50/50 dark:bg-slate-900 dark:border-slate-800 dark:text-white"
                  />
                </div>

                <div className="group">
                  <label className="block text-xs font-black text-gray-400 mb-1.5 px-1">{tr("اسم المستخدم")}</label>
                  <input
                    type="text" value={newUsername} onChange={e => setNewUsername(e.target.value)}
                    placeholder={tr("UserID لدخول النظام")}
                    className="w-full border border-gray-200 rounded-xl px-5 py-3.5 text-xs font-bold outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 bg-gray-50/50 dark:bg-slate-900 dark:border-slate-800 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="group">
                    <label className="block text-xs font-black text-gray-400 mb-1.5 px-1">{tr("كلمة المرور")}</label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'} value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full border border-gray-200 rounded-xl px-4 py-3.5 text-xs font-bold outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 bg-gray-50/50 dark:bg-slate-900 dark:border-slate-800 dark:text-white ps-10"
                      />
                      <button type="button" onClick={() => setShowPass(!showPass)} className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-500 transition-colors cursor-pointer">
                        {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                </div>
              </div>

              {/* Barn access for new worker */}
              <div className="pt-2">
                <div className="flex items-center gap-2 mb-4">
                  <div className="h-px bg-gray-100 flex-1 dark:bg-slate-700" />
                  <p className="text-xs font-black text-gray-400">{tr("المناطق المتاحة")}</p>
                  <div className="h-px bg-gray-100 flex-1 dark:bg-slate-700" />
                </div>
                <div className="max-h-48 overflow-y-auto custom-scrollbar px-1">
                  <BarnAccessToggle
                    pens={pens}
                    selectedIds={newAccessiblePens}
                    onChange={(ids) => {
                      setNewAccessiblePens(ids);
                      // If active barn is deselected, switch config back to global
                      if (!ids.includes(selectedConfigBarnId)) {
                        setSelectedConfigBarnId('global');
                      }
                    }}
                  />
                </div>
              </div>

              {/* Permissions for new worker (Barn vs Global Default) */}
              <div className="pt-2">
                <div className="flex items-center gap-2 mb-2">
                  <div className="h-px bg-gray-100 flex-1 dark:bg-slate-700" />
                  <p className="text-xs font-black text-gray-400">{tr("تحديد الصلاحيات")}</p>
                  <div className="h-px bg-gray-100 flex-1 dark:bg-slate-700" />
                </div>

                {/* Barn Configuration tab switcher */}
                {newAccessiblePens.length > 1 && (
                  <div className="space-y-1 my-3 bg-gray-100/50 dark:bg-slate-800/30 p-2.5 rounded-2xl">
                    <span className="text-[11px] font-black text-gray-400 block mb-1">{tr("اختر الحظيرة لتخصيص صلاحيات مستقلة:")}</span>
                    <div className="flex gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                      {pens.filter(p => !p.parentId && p.isGroup && newAccessiblePens.includes(p.id)).map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedConfigBarnId(p.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all whitespace-nowrap shrink-0 border cursor-pointer ${
                            (selectedConfigBarnId === p.id || (selectedConfigBarnId === 'global' && newAccessiblePens[0] === p.id))
                              ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                              : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 dark:bg-slate-900 dark:border-slate-800 dark:text-gray-300'
                          }`}
                        >
                          {tr("حظيرة:")} {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="px-0.5">
                  {newAccessiblePens.length <= 1 ? (
                    <PermissionToggle
                      permissions={newPerms}
                      onChange={(key, val) => setNewPerms(prev => ({ ...prev, [key]: val }))}
                    />
                  ) : (
                    <PermissionToggle
                      permissions={getNewPermsPerBarn(selectedConfigBarnId === 'global' ? newAccessiblePens[0] : selectedConfigBarnId)}
                      onChange={(key, val) => handleNewPermPerBarnChange(selectedConfigBarnId === 'global' ? newAccessiblePens[0] : selectedConfigBarnId, key, val)}
                    />
                  )}
                </div>
              </div>

              {addError && (
                <div className="text-red-500 text-xs bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-center font-bold animate-pulse dark:bg-red-900/10 dark:border-red-900/20">
                  {addError}
                </div>
              )}

              <button
                type="submit"
                disabled={isAddingWorker}
                className="w-full bg-brand-500 hover:bg-brand-700 text-white py-3.5 rounded-xl font-black text-xs transition-all shadow-xl premium-shadow flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                <Check size={18} />
                {isAddingWorker ? tr("جارٍ إضافة العامل...") : tr("تثبيت وإضافة العامل")}
              </button>
            </form>
          )}

          {/* Workers List */}
          {workers.length === 0 && !showAddForm && (
            <div className="text-center py-20 bg-gray-50/50 rounded-sheet border-2 border-dashed border-gray-100 dark:bg-slate-800 dark:border-slate-800">
              <Shield size={64} className="mx-auto mb-4 text-gray-200 dark:text-slate-700" />
              <p className="font-black text-gray-400 text-xs">{tr("لا يوجد عمال مسجلون")}</p>
              <p className="text-xs text-gray-300 mt-2">{tr("ابدأ بإضافة طاقم العمل وتحديد مستويات الوصول")}</p>
            </div>
          )}

          <div className="space-y-4">
            {workers.map(worker => {
              const isExpanded = expandedWorker === worker.id;

              // Seed custom editing permissions/access
              const currentPerms = getWorkerEditPerms(worker);
              const workerAccess = getWorkerEditAccess(worker);
              const workerAvatar = getWorkerEditAvatar(worker);
              const workerActiveBarnId = getWorkerActiveBarnId(worker.id);

              const hasChanges = !!editPerms[worker.id] || !!editAccess[worker.id] || editAvatars[worker.id] !== undefined || !!editPermsPerBarn[worker.id];
              const enabledCount = Object.values(currentPerms).filter(Boolean).length;

              return (
                <div key={worker.id} className="bg-white border border-gray-100 rounded-card overflow-hidden shadow-xl transition-all hover:shadow-2xl dark:bg-slate-800 dark:border-slate-700">
                  {/* Worker Header */}
                  <div className={`p-4 flex items-center justify-between transition-colors ${isExpanded ? 'bg-orange-50/30 dark:bg-slate-700/30' : ''}`}>
                    <div className="flex items-center gap-3">
                      {isValidAvatar(workerAvatar) ? (
                        <img
                          src={workerAvatar}
                          className="w-10 h-10 rounded-2xl object-cover shadow-lg border border-white dark:border-slate-800 ring-2 ring-white/50"
                          alt={worker.name}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-900 flex items-center justify-center text-white font-black text-base shadow-lg ring-2 ring-white dark:ring-slate-800">
                          {worker.name.charAt(0)}
                        </div>
                      )}
                      <div>
                        <p className="font-black text-gray-800 text-sm dark:text-white">{worker.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full font-black dark:bg-emerald-900/20 dark:text-emerald-400">
                            {enabledCount} {tr("صلاحيات عامة")}
                          </span>
                          {worker.permissionsPerBarn && Object.keys(worker.permissionsPerBarn).length > 0 && (
                            <span className="text-[11px] bg-orange-50 text-orange-600 px-2 py-0.5 rounded-full font-black dark:bg-orange-900/20 dark:text-orange-400">
                              {tr("صلاحيات حظائر مستقلة")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleExpandWorker(isExpanded ? null : worker.id)}
                        className={`p-3 rounded-xl transition-all cursor-pointer ${isExpanded ? 'bg-brand-500 text-white' : 'bg-gray-50 text-gray-400 hover:text-brand-500 dark:bg-slate-900 dark:text-slate-600'}`}
                      >
                        {isExpanded ? <X size={20} /> : <Edit3 size={20} />}
                      </button>
                      <button
                        onClick={() => {
                          if (onShowConfirm) {
                            onShowConfirm(tr("حذف عامل"), tr("هل أنت متأكد من حذف حساب {0} نهائياً؟", worker.name), () => onDeleteWorker(worker.id));
                          }
                        }}
                        className="p-3 bg-red-50 text-red-300 hover:text-red-500 hover:bg-red-100 rounded-xl transition-all cursor-pointer dark:bg-red-900/10 dark:text-red-900/40 dark:hover:text-red-500"
                      >
                        <Trash2 size={20} />
                      </button>
                    </div>
                  </div>

                  {/* Permissions & Access Panel */}
                  {isExpanded && (
                    <div className="border-t border-gray-50 p-6 animate-fade-in-down space-y-6 dark:border-slate-700">

                      {/* Avatar Editing */}
                      <div className="flex flex-col items-center border-b border-gray-50 pb-4 dark:border-slate-700">
                        <div
                          onClick={() => editAvatarInputRefs.current[worker.id]?.click()}
                          className="w-16 h-16 rounded-full border-2 border-dashed border-gray-300 hover:border-brand-500 dark:hover:border-orange-500 bg-paper dark:bg-slate-900 flex flex-col items-center justify-center cursor-pointer transition relative overflow-hidden group shadow-inner"
                          title={tr("تعديل صورة العامل")}
                        >
                          {isValidAvatar(workerAvatar) ? (
                            <img src={workerAvatar} className="w-full h-full object-cover" alt={worker.name} />
                          ) : (
                            <div className="flex flex-col items-center">
                              <Camera size={18} className="text-gray-400 group-hover:text-brand-500 transition-colors" />
                              <span className="text-[10px] font-bold text-gray-400 mt-1">{tr("تحديث الصورة")}</span>
                            </div>
                          )}
                        </div>
                        {workerAvatar && (
                          <button
                            type="button"
                            onClick={() => setEditAvatars(prev => ({ ...prev, [worker.id]: '' }))}
                            className="text-[11px] text-red-500 font-bold mt-1.5 hover:underline cursor-pointer"
                          >
                            {tr("حذف الصورة")}
                          </button>
                        )}
                        <input
                          ref={el => editAvatarInputRefs.current[worker.id] = el}
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleAvatarChange(e, worker.id)}
                          className="hidden"
                        />
                      </div>

                      {/* Password reset: the owner sets a new password; the worker's old one stops working. */}
                      <div className="space-y-2 border-b border-gray-50 pb-4 dark:border-slate-700">
                        <p className="text-xs font-black text-gray-400">
                          {tr("اسم الدخول:")} <span className="text-gray-700 dark:text-gray-200 normal-case">{worker.username}</span>
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={resetPasswords[worker.id] || ''}
                            onChange={e => setResetPasswords(prev => ({ ...prev, [worker.id]: e.target.value }))}
                            placeholder={tr("كلمة مرور جديدة للعامل")}
                            autoComplete="new-password"
                            className="flex-1 border border-gray-100 rounded-xl px-3 py-2.5 text-xs font-bold outline-none focus:border-brand-500 bg-white dark:bg-slate-900 dark:border-slate-700 dark:text-white text-start"
                          />
                          <button
                            type="button"
                            disabled={resettingId === worker.id}
                            onClick={() => handleResetPassword(worker.id)}
                            className="px-3 py-2.5 bg-brand-500 text-white rounded-xl text-[12.5px] font-black hover:bg-brand-700 transition disabled:opacity-50 cursor-pointer"
                          >
                            {resettingId === worker.id ? tr("جاري...") : tr("تعيين")}
                          </button>
                        </div>
                      </div>

                      {/* Accessible Barns */}
                      <div className="space-y-4">
                        <div className="flex items-center gap-2">
                          <Warehouse size={16} className="text-brand-500" />
                          <p className="text-xs font-black text-gray-400">{tr("تعديل مناطق الوصول")}</p>
                        </div>
                        <div className="max-h-48 overflow-y-auto custom-scrollbar px-1">
                          <BarnAccessToggle
                            pens={pens}
                            selectedIds={workerAccess}
                            onChange={(ids) => {
                              handleAccessChange(worker.id, ids);
                              if (!ids.includes(workerActiveBarnId)) {
                                setWorkerActiveConfigBarnId(prev => ({ ...prev, [worker.id]: 'global' }));
                              }
                            }}
                          />
                        </div>
                      </div>

                      {/* Permissions config per-barn or global */}
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 border-t border-gray-50 pt-4 dark:border-slate-700">
                          <Shield size={16} className="text-brand-500" />
                          <p className="text-xs font-black text-gray-400">{tr("تعديل الصلاحيات الممنوحة")}</p>
                        </div>

                        {/* Active Barn Tab Switcher for editing */}
                        {workerAccess.length > 1 && (
                          <div className="space-y-1 my-3 bg-gray-100/50 dark:bg-slate-800/30 p-2.5 rounded-2xl">
                            <span className="text-[11px] font-black text-gray-400 block mb-1">{tr("اختر الحظيرة لتخصيص صلاحيات مستقلة:")}</span>
                            <div className="flex gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                              {pens.filter(p => !p.parentId && p.isGroup && workerAccess.includes(p.id)).map(p => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => setWorkerActiveConfigBarnId(prev => ({ ...prev, [worker.id]: p.id }))}
                                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all whitespace-nowrap shrink-0 border cursor-pointer ${
                                    (workerActiveBarnId === p.id || (workerActiveBarnId === 'global' && workerAccess[0] === p.id))
                                      ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 dark:bg-slate-900 dark:border-slate-800 dark:text-gray-300'
                                  }`}
                                >
                                  {tr("حظيرة:")} {p.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="px-0.5">
                          {workerAccess.length <= 1 ? (
                            <PermissionToggle
                              permissions={currentPerms}
                              onChange={(key, val) => handlePermChange(worker.id, key, val)}
                            />
                          ) : (
                            <PermissionToggle
                              permissions={getWorkerEditPermsPerBarn(worker, workerActiveBarnId === 'global' ? workerAccess[0] : workerActiveBarnId)}
                              onChange={(key, val) => handlePermPerBarnChange(worker.id, workerActiveBarnId === 'global' ? workerAccess[0] : workerActiveBarnId, key, val)}
                            />
                          )}
                        </div>
                      </div>

                      {hasChanges && (
                        <button
                          onClick={() => handleSaveWorker(worker.id)}
                          className="w-full bg-emerald-500 hover:bg-emerald-600 text-white py-4 rounded-2xl font-black text-xs transition-all shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 cursor-pointer"
                        >
                          <Check size={20} strokeWidth={3} />
                          {tr("حفظ وتحديث بيانات العامل")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
