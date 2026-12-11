import React, { useState, useRef, useEffect } from 'react';
import { X, Globe, Moon, Sun, Check, Monitor, Download, Upload, Database, User, Lock, Eye, EyeOff, Save, Share2, Info, Mail, Key, Edit } from 'lucide-react';
import { Settings } from './symIcons';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { User as UserType, Pen, Sheep, FeedItem, Expense } from '../types';
import { db } from '../firebase';
import { doc, setDoc, collection } from 'firebase/firestore';
import { safeStorage } from '../utils/storage';

import { tr, isEnglish } from '../constants/i18n';
import type { PushKind, PushPrefs } from '../utils/alertRules';
import { PUSH_HOURS, pushHourOf } from '../utils/alertRules';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    language: 'ar' | 'en';
    setLanguage: (lang: 'ar' | 'en') => void;
    theme: 'light' | 'dark';
    setTheme: (theme: 'light' | 'dark') => void;
    currentUser: UserType | null;
    onUpdateProfile: (name: string, username?: string, password?: string, email?: string) => Promise<void>;
    onShowAlert?: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string | React.ReactNode) => void;
    onTestNotifications?: () => Promise<void>;
    /** Re-authenticates with Firebase; true when the password is correct. */
    onVerifyPassword: (password: string) => Promise<boolean>;
    onSendPasswordReset: (email: string) => Promise<void>;
    onSavePushPrefs?: (prefs: PushPrefs) => Promise<void>;
    onSavePushHour?: (hour: number) => Promise<void>;
}

type PushOption = { kind: PushKind; icon: string; label: string; hint?: string; ownerOnly?: boolean };
// Alerts tab notifications: which levels, then which kinds.
const ALERT_LEVEL_OPTIONS: PushOption[] = [
    { kind: 'urgent', icon: '🔴', label: 'عاجل', hint: 'كل يوم' },
    { kind: 'important', icon: '🟠', label: 'مهم', hint: 'كل يوم' },
    { kind: 'info', icon: '🔵', label: 'للعلم', hint: 'يوم السبت' },
];
const ALERT_KIND_OPTIONS: PushOption[] = [
    { kind: 'feed', icon: '🌾', label: 'المخزون والعلف' },
    { kind: 'vaccines', icon: '💉', label: 'التطعيمات والصحة' },
    { kind: 'births', icon: '🐑', label: 'الحمل والولادات والفطام' },
];
const OTHER_PUSH_OPTIONS: PushOption[] = [
    { kind: 'chat', icon: '💬', label: 'الرسائل الجديدة' },
    { kind: 'activity', icon: '👷', label: 'إجراءات العمال المهمة', ownerOnly: true },
    { kind: 'summary', icon: '📊', label: 'ملخص الأسبوع (السبت)', ownerOnly: true },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
    isOpen,
    onClose,
    language,
    setLanguage,
    theme,
    setTheme,
    currentUser,
    onUpdateProfile,
    onShowAlert,
    onTestNotifications,
    onVerifyPassword,
    onSendPasswordReset,
    onSavePushPrefs,
    onSavePushHour
}) => {
    const [pushPrefs, setPushPrefs] = useState<PushPrefs>(currentUser?.pushPrefs || {});
    useEffect(() => { setPushPrefs(currentUser?.pushPrefs || {}); }, [currentUser?.pushPrefs]);
    const [pushHour, setPushHour] = useState<number>(pushHourOf(currentUser || {}));
    useEffect(() => { setPushHour(pushHourOf(currentUser || {})); }, [currentUser?.pushHour]);
    const hourLabel = (h: number) => language === 'en'
        ? `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'AM' : 'PM'}`
        : `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'صباحاً' : h < 16 ? 'ظهراً' : h < 18 ? 'عصراً' : 'مساءً'}`;
    const [showDataSection, setShowDataSection] = useState(false);
    const [versionTapCount, setVersionTapCount] = useState(0);
    const [importStatus, setImportStatus] = useState<string | null>(null);
    const [isSavingProfile, setIsSavingProfile] = useState(false);
    const [isTestingNotifications, setIsTestingNotifications] = useState(false);


    // Profile Secure Actions State
    const [activeAction, setActiveAction] = useState<'editName' | 'editUsername' | 'editPassword' | 'editEmail' | null>(null);
    const [step, setStep] = useState<'askPassword' | 'askEmail' | 'editField' | 'changePasswordDirect' | null>(null);
    const [inputPassword, setInputPassword] = useState('');
    const [inputEmail, setInputEmail] = useState('');
    const [newValue, setNewValue] = useState('');
    const [showInputPass, setShowInputPass] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const resetProfileFlow = () => {
        setActiveAction(null);
        setStep(null);
        setInputPassword('');
        setInputEmail('');
        setNewValue('');
        setShowInputPass(false);
    };

    const handleClose = () => {
        setShowDataSection(false);
        setImportStatus(null);
        resetProfileFlow();
        setVersionTapCount(0);
        onClose();
    };

    // --- Export: Download all app data as JSON ---
    const getBackupData = () => {
        const data: Record<string, any> = {};
        const keys = ['rai_pens', 'rai_sheep', 'rai_feed', 'rai_expenses', 'rai_owner', 'rai_lang', 'rai_theme'];
        keys.forEach(key => {
            const val = safeStorage.getItem(key);
            if (val) {
                try { data[key] = JSON.parse(val); }
                catch { data[key] = val; }
            }
        });
        return data;
    };

    const handleExportData = async () => {
        try {
            const data = getBackupData();
            const jsonString = JSON.stringify(data, null, 2);
            const fileName = `barn_backup_${new Date().toISOString().slice(0, 10)}.json`;

            // --- NATIVE APP (Capacitor) Logic ---
            if (Capacitor.isNativePlatform()) {
                try {
                    // Write to temporary storage
                    await Filesystem.writeFile({
                        path: fileName,
                        data: jsonString,
                        directory: Directory.Cache,
                        encoding: Encoding.UTF8
                    });

                    // Get the URI of the file
                    const fileUri = await Filesystem.getUri({
                        path: fileName,
                        directory: Directory.Cache
                    });

                    // Share using native dialog
                    await Share.share({
                        title: tr("نسخة احتياطية - تطبيق راعي"),
                        text: tr("ملف البيانات والنسخة الاحتياطية لتطبيق إدارة الحظائر"),
                        url: fileUri.uri,
                        dialogTitle: 'مشاركة النسخة الاحتياطية'
                    });
                    return; // Done
                } catch (err) {
                    console.error('Native export error:', err);
                    // Fallback to alert if native fails
                }
            }

            // --- WEB (Browser) Logic ---
            // Try Native Web Share first (Best for Mobile/WhatsApp)
            if (navigator.share) {
                try {
                    const file = new File([jsonString], fileName, { type: 'application/json' });
                    await navigator.share({
                        files: [file],
                        title: tr("نسخة احتياطية - تطبيق راعي"),
                        text: tr("ملف البيانات والنسخة الاحتياطية لتطبيق إدارة الحظائر")
                    });
                    return; // Successfully shared
                } catch (shareError) {
                    console.log('Native web share failed, falling back to download:', shareError);
                }
            }

            // Final Fallback: Standard Download (Best for Desktop)
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (e) {
            if (onShowAlert) onShowAlert('error', tr("فشل التصدير"), tr("حدث خطأ أثناء تصدير البيانات"));
        }
    };

    // --- Import: Upload JSON and restore data ---
    const handleImportData = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImportStatus(tr("⏳ جاري استيراد البيانات..."));

        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const data = JSON.parse(ev.target?.result as string);
                if (typeof data !== 'object' || !data) throw new Error('Invalid format');

                const ownerId = currentUser?.ownerId || (currentUser?.role === 'owner' ? currentUser?.id : null);
                if (!ownerId) throw new Error('Owner ID not found');

                // 1. Pens
                if (data.rai_pens && Array.isArray(data.rai_pens)) {
                    await Promise.all(data.rai_pens.map(p => setDoc(doc(db, 'farms', ownerId, 'pens', p.id), p)));
                }

                // 2. Sheep
                if (data.rai_sheep && Array.isArray(data.rai_sheep)) {
                    await Promise.all(data.rai_sheep.map(s => setDoc(doc(db, 'farms', ownerId, 'sheep', s.id), s)));
                }

                // 3. Feed
                if (data.rai_feed && Array.isArray(data.rai_feed)) {
                    await Promise.all(data.rai_feed.map(f => setDoc(doc(db, 'farms', ownerId, 'feed', f.id), f)));
                }

                // 4. Expenses
                if (data.rai_expenses && Array.isArray(data.rai_expenses)) {
                    await Promise.all(data.rai_expenses.map(ex => setDoc(doc(db, 'farms', ownerId, 'expenses', ex.id), ex)));
                }

                // 5. Update local storage for non-synced keys (theme, etc)
                Object.entries(data).forEach(([key, value]) => {
                    if (key.startsWith('rai_') && !['rai_pens', 'rai_sheep', 'rai_feed', 'rai_expenses'].includes(key)) {
                        safeStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
                    }
                });

                setImportStatus(tr("✅ تم استيراد البيانات ومزامنتها بنجاح!"));
                setTimeout(() => window.location.reload(), 2000);

            } catch (err) {
                console.error('Import Error:', err);
                setImportStatus(tr("❌ فشل الملف، تأكد من اختيار ملف نسخة احتياطية صحيح"));
            }
        };
        reader.readAsText(file);

        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    if (!isOpen) return null;

    return (
        <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4" dir={isEnglish ? 'ltr' : 'rtl'}>
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/30 backdrop-blur-sm transition-opacity"
                onClick={handleClose}
            />

            {/* Modal Content */}
            <div className="bg-paper rounded-sheet w-full max-w-sm shadow-2xl scale-100 relative overflow-hidden dark:bg-slate-900 dark:border dark:border-slate-800 max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] flex flex-col animate-scale-in">

                {/* Header */}
                <div className="home-hero px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 shrink-0 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center">
                            <Settings size={20} className="text-orange-200" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold leading-tight">{language === 'en' ? 'Settings' : tr("الإعدادات")}</h2>
                            <p className="text-white/60 text-xs">{language === 'en' ? 'Core Preferences' : tr("تفضيلات النظام")}</p>
                        </div>
                    </div>
                    <button onClick={handleClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-5 space-y-7 overflow-y-auto custom-scrollbar flex-1">

                    {/* Farm Profile Section */}
                    {currentUser?.role === 'owner' ? (
                        <div className="space-y-5">
                            <h3 className="font-black text-gray-900 flex items-center gap-3 dark:text-gray-100">
                                <User size={22} className="text-brand-500 dark:text-orange-500" />
                                {tr("الملف الشخصي")}
                            </h3>

                            {activeAction === null && (
                                <div className="space-y-4 animate-fade-in">
                                    <div className="bg-white/50 border border-gray-100/80 rounded-card p-5 dark:bg-slate-800/40 dark:border-slate-700/30">
                                        <div className="flex justify-between items-center text-sm">
                                            <span className="text-gray-400 font-bold">{tr("اسم المالك:")}</span>
                                            <span className="text-gray-800 font-black dark:text-gray-200">{currentUser?.name}</span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            onClick={() => { setActiveAction('editName'); setStep('askPassword'); }}
                                            className="flex flex-col items-center justify-center p-4 bg-white border border-gray-100 rounded-2xl text-xs font-black text-gray-700 hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-200 transition-all gap-2 cursor-pointer shadow-sm"
                                        >
                                            <User size={18} className="text-brand-500 dark:text-orange-500" />
                                            <span>{tr("تغيير اسم المالك")}</span>
                                        </button>

                                        <button
                                            onClick={() => { setActiveAction('editUsername'); setStep('askPassword'); }}
                                            className="flex flex-col items-center justify-center p-4 bg-white border border-gray-100 rounded-2xl text-xs font-black text-gray-700 hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-200 transition-all gap-2 cursor-pointer shadow-sm"
                                        >
                                            <Edit size={18} className="text-brand-500 dark:text-orange-500" />
                                            <span>{tr("تغيير اسم المستخدم")}</span>
                                        </button>

                                        <button
                                            onClick={() => { setActiveAction('editPassword'); setStep('askPassword'); }}
                                            className="flex flex-col items-center justify-center p-4 bg-white border border-gray-100 rounded-2xl text-xs font-black text-gray-700 hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-200 transition-all gap-2 cursor-pointer shadow-sm"
                                        >
                                            <Lock size={18} className="text-brand-500 dark:text-orange-500" />
                                            <span>{tr("تغيير كلمة المرور")}</span>
                                        </button>

                                        <button
                                            onClick={() => { setActiveAction('editEmail'); setStep('askPassword'); }}
                                            className="flex flex-col items-center justify-center p-4 bg-white border border-gray-100 rounded-2xl text-xs font-black text-gray-700 hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-200 transition-all gap-2 cursor-pointer shadow-sm"
                                        >
                                            <Mail size={18} className="text-brand-500 dark:text-orange-500" />
                                            <span>{tr("تغيير البريد الإلكتروني")}</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {activeAction !== null && step === 'askPassword' && (
                                <div className="space-y-4 p-5 bg-orange-50/40 rounded-card border border-orange-100 dark:bg-slate-800/40 dark:border-slate-700/50 animate-scale-in">
                                    <div className="flex items-center gap-3 text-brand-500 dark:text-orange-400 mb-1">
                                        <Lock size={20} />
                                        <h4 className="font-black text-sm">
                                            {activeAction === 'editName' && tr("تأكيد كلمة المرور لتغيير اسم المالك")}
                                            {activeAction === 'editUsername' && tr("تأكيد كلمة المرور لتغيير اسم المستخدم")}
                                            {activeAction === 'editEmail' && tr("تأكيد كلمة المرور لتغيير البريد الإلكتروني")}
                                            {activeAction === 'editPassword' && tr("أدخل كلمة المرور الحالية")}
                                        </h4>
                                    </div>
                                    <div className="relative group">
                                        <input
                                            type={showInputPass ? 'text' : 'password'}
                                            value={inputPassword}
                                            onChange={e => setInputPassword(e.target.value)}
                                            placeholder={tr("أدخل كلمة المرور الحالية...")}
                                            className="w-full border border-gray-100 rounded-2xl px-5 py-3.5 text-sm font-bold outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 bg-white dark:bg-slate-900 dark:border-slate-700 dark:text-white pe-12 transition-all text-start"
                                        />
                                        <button
                                            onClick={() => setShowInputPass(!showInputPass)}
                                            className="absolute end-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-500 transition p-1 cursor-pointer"
                                        >
                                            {showInputPass ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>

                                    <div className="flex flex-col gap-2 pt-2">
                                        <button
                                            onClick={async () => {
                                                setIsSavingProfile(true);
                                                try {
                                                    const ok = await onVerifyPassword(inputPassword);
                                                    if (!ok) {
                                                        if (onShowAlert) onShowAlert('error', tr("خطأ"), tr("كلمة المرور غير صحيحة"));
                                                        return;
                                                    }
                                                    setInputPassword('');
                                                    setStep('editField');
                                                    if (activeAction === 'editName') setNewValue(currentUser?.name || '');
                                                    if (activeAction === 'editUsername') setNewValue(currentUser?.username || '');
                                                    if (activeAction === 'editEmail') setNewValue(currentUser?.email || '');
                                                    if (activeAction === 'editPassword') setNewValue('');
                                                } catch (e: any) {
                                                    if (onShowAlert) onShowAlert('error', tr("خطأ"), e?.message || tr("تعذر التحقق من كلمة المرور"));
                                                } finally {
                                                    setIsSavingProfile(false);
                                                }
                                            }}
                                            disabled={isSavingProfile}
                                            className="w-full py-3.5 bg-brand-500 text-white rounded-2xl font-black text-xs hover:bg-brand-700 transition shadow-lg cursor-pointer disabled:opacity-50"
                                        >
                                            {isSavingProfile ? tr("جاري التحقق...") : tr("تحقق")}
                                        </button>

                                        <button
                                            onClick={async () => {
                                                const email = currentUser?.email;
                                                if (!email) {
                                                    if (onShowAlert) onShowAlert('warning', tr("تنبيه"), tr("لا يوجد بريد إلكتروني مسجل لهذا الحساب."));
                                                    return;
                                                }
                                                try {
                                                    await onSendPasswordReset(email);
                                                    if (onShowAlert) onShowAlert('success', tr("تم الإرسال"), tr("أرسلنا رابط تعيين كلمة المرور إلى {0}", email));
                                                    resetProfileFlow();
                                                } catch (e: any) {
                                                    if (onShowAlert) onShowAlert('error', tr("خطأ"), e?.message || tr("تعذر إرسال رابط الاستعادة"));
                                                }
                                            }}
                                            className="text-xs text-orange-600 hover:text-orange-700 font-bold py-2 transition cursor-pointer text-center"
                                        >
                                            {tr("هل نسيت كلمة المرور؟")}
                                        </button>

                                        <button
                                            onClick={resetProfileFlow}
                                            className="w-full py-3.5 bg-gray-100 text-gray-500 rounded-2xl font-black text-xs hover:bg-gray-200 transition dark:bg-slate-800 dark:text-gray-400 cursor-pointer"
                                        >
                                            {tr("تراجع")}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {activeAction !== null && step === 'editField' && (
                                <div className="space-y-4 p-5 bg-orange-50/40 rounded-card border border-orange-100 dark:bg-slate-800/40 dark:border-slate-700/50 animate-scale-in">
                                    <div className="flex items-center gap-3 text-brand-500 dark:text-orange-400 mb-1">
                                        {activeAction === 'editName' && <User size={20} />}
                                        {activeAction === 'editUsername' && <User size={20} />}
                                        {activeAction === 'editEmail' && <Mail size={20} />}
                                        {activeAction === 'editPassword' && <Lock size={20} />}

                                        <h4 className="font-black text-sm">
                                            {activeAction === 'editName' && tr("تعديل اسم المالك")}
                                            {activeAction === 'editUsername' && tr("تعديل اسم المستخدم")}
                                            {activeAction === 'editEmail' && tr("تعديل البريد الإلكتروني")}
                                            {activeAction === 'editPassword' && tr("تعديل كلمة المرور")}
                                        </h4>
                                    </div>

                                    {activeAction === 'editPassword' ? (
                                        <div className="relative group">
                                            <input
                                                type={showInputPass ? 'text' : 'password'}
                                                value={newValue}
                                                onChange={e => setNewValue(e.target.value)}
                                                placeholder={tr("أدخل كلمة المرور الجديدة...")}
                                                className="w-full border border-gray-100 rounded-2xl px-5 py-3.5 text-sm font-bold outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 bg-white dark:bg-slate-900 dark:border-slate-700 dark:text-white pe-12 transition-all text-start"
                                            />
                                            <button
                                                onClick={() => setShowInputPass(!showInputPass)}
                                                className="absolute end-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-500 transition p-1 cursor-pointer"
                                            >
                                                {showInputPass ? <EyeOff size={18} /> : <Eye size={18} />}
                                            </button>
                                        </div>
                                    ) : (
                                        <input
                                            type={activeAction === 'editEmail' ? 'email' : 'text'}
                                            value={newValue}
                                            onChange={e => setNewValue(e.target.value)}
                                            placeholder={
                                                activeAction === 'editName' ? tr("أدخل الاسم الجديد...") :
                                                activeAction === 'editUsername' ? tr("أدخل اسم المستخدم الجديد...") :
                                                tr("أدخل البريد الإلكتروني الجديد...")
                                            }
                                            className="w-full border border-gray-100 rounded-2xl px-5 py-3.5 text-sm font-bold outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 bg-white dark:bg-slate-900 dark:border-slate-700 dark:text-white transition-all text-start"
                                        />
                                    )}

                                    <div className="flex gap-3 pt-2">
                                        <button
                                            onClick={async () => {
                                                if (!newValue.trim()) {
                                                    if (onShowAlert) onShowAlert('warning', tr("تنبيه"), tr("الرجاء إدخال القيمة الجديدة"));
                                                    return;
                                                }
                                                setIsSavingProfile(true);
                                                try {
                                                    if (activeAction === 'editName') {
                                                        await onUpdateProfile(newValue.trim(), undefined, undefined, undefined);
                                                    } else if (activeAction === 'editUsername') {
                                                        await onUpdateProfile(currentUser?.name || '', newValue.trim(), undefined, undefined);
                                                    } else if (activeAction === 'editEmail') {
                                                        await onUpdateProfile(currentUser?.name || '', undefined, undefined, newValue.trim());
                                                    } else if (activeAction === 'editPassword') {
                                                        await onUpdateProfile(currentUser?.name || '', undefined, newValue.trim(), undefined);
                                                    }
                                                    if (onShowAlert) onShowAlert('success', tr("تم التحديث"), tr("تم حفظ التغييرات بنجاح"));
                                                    resetProfileFlow();
                                                } catch (e: any) {
                                                    if (onShowAlert) onShowAlert('error', tr("فشل التحديث"), e?.message || tr("حدث خطأ أثناء حفظ التغييرات"));
                                                } finally {
                                                    setIsSavingProfile(false);
                                                }
                                            }}
                                            disabled={isSavingProfile}
                                            className="flex-1 py-3.5 bg-brand-500 text-white rounded-2xl font-black text-xs hover:bg-brand-700 transition shadow-lg disabled:opacity-50 cursor-pointer"
                                        >
                                            {isSavingProfile ? tr("جاري الحفظ...") : tr("حفظ")}
                                        </button>

                                        <button
                                            onClick={() => {
                                                if (activeAction === 'editPassword') {
                                                    resetProfileFlow();
                                                } else {
                                                    setStep('askPassword');
                                                }
                                            }}
                                            className="flex-1 py-3.5 bg-gray-100 text-gray-500 rounded-2xl font-black text-xs hover:bg-gray-200 transition dark:bg-slate-800 dark:text-gray-400 cursor-pointer"
                                        >
                                            {tr("تراجع")}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="p-8 bg-gray-50/50 rounded-sheet border border-gray-100 dark:bg-slate-800 dark:border-slate-700 text-center animate-fade-in">
                            <div className="w-16 h-16 bg-white rounded-2xl shadow-sm mx-auto mb-4 flex items-center justify-center text-gray-300 dark:bg-slate-700 dark:text-slate-500">
                                <User size={32} />
                            </div>
                            <p className="text-xl font-black text-gray-800 dark:text-gray-100">{tr("مرحباً")} {currentUser?.name}</p>
                            <p className="text-xs text-gray-400 mt-2 font-bold">{tr("نمط التشغيل: عامل")}</p>
                        </div>
                    )}

                    {/* Language Section */}
                    <div className="space-y-5">
                        <h3 className="font-black text-gray-900 flex items-center gap-3 dark:text-gray-100">
                            <Globe size={22} className="text-brand-500 dark:text-orange-500" />
                            {language === 'en' ? 'Language' : tr("لغة الواجهة")}
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => setLanguage('ar')}
                                className={`flex items-center justify-center gap-3 py-4 rounded-2xl border-2 transition-all cursor-pointer ${language === 'ar'
                                    ? 'border-brand-500 bg-brand-500/5 text-brand-500 font-black shadow-lg dark:bg-brand-500/20 dark:text-orange-400 dark:border-orange-400'
                                    : 'border-gray-100 text-gray-400 hover:border-gray-200 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-600 font-bold'
                                    }`}
                            >
                                <span>{tr("العربية")}</span>
                                {language === 'ar' && <Check size={18} />}
                            </button>

                            <button
                                type="button"
                                onClick={() => setLanguage('en')}
                                className={`flex items-center justify-center gap-3 py-4 rounded-2xl border-2 transition-all cursor-pointer ${language === 'en'
                                    ? 'border-brand-500 bg-brand-500/5 text-brand-500 font-black shadow-lg dark:bg-brand-500/20 dark:text-orange-400 dark:border-orange-400'
                                    : 'border-gray-100 text-gray-400 hover:border-gray-200 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-600 font-bold'
                                    }`}
                            >
                                <span>English</span>
                                {language === 'en' && <Check size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Theme Section */}
                    <div className="space-y-5">
                        <h3 className="font-black text-gray-900 flex items-center gap-3 dark:text-gray-100">
                            <Moon size={22} className="text-brand-500 dark:text-orange-500" />
                            {language === 'en' ? 'Visual Theme' : tr("السمة البصرية")}
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => setTheme('light')}
                                className={`flex flex-col items-center justify-center gap-3 py-6 rounded-2xl border-2 transition-all cursor-pointer ${theme === 'light'
                                    ? 'border-orange-400 bg-orange-50 text-gray-900 font-black shadow-lg'
                                    : 'border-gray-100 text-gray-400 hover:border-gray-200 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-600 font-bold'
                                    }`}
                            >
                                <Sun size={28} className={theme === 'light' ? 'text-orange-500' : 'text-gray-300 dark:text-slate-700'} />
                                <span className="text-xs">{tr("النهار")}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setTheme('dark')}
                                className={`flex flex-col items-center justify-center gap-3 py-6 rounded-2xl border-2 transition-all cursor-pointer ${theme === 'dark'
                                    ? 'border-indigo-600 bg-slate-800 text-white font-black shadow-lg shadow-indigo-500/10'
                                    : 'border-gray-100 text-gray-400 hover:border-gray-200 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-600 font-bold'
                                    }`}
                            >
                                <Moon size={28} className={theme === 'dark' ? 'text-indigo-400' : 'text-gray-300 dark:text-slate-700'} />
                                <span className="text-xs">{tr("الليل")}</span>
                            </button>
                        </div>
                    </div>

                    {/* Notifications Section */}
                    <div className="space-y-5">
                        <h3 className="font-black text-gray-900 flex items-center gap-3 dark:text-gray-100">
                            <Info size={22} className="text-brand-500 dark:text-orange-500" />
                            {language === 'en' ? 'Push Notifications' : tr("إشعارات الهاتف الفورية")}
                        </h3>

                        <div className="p-5 bg-orange-50/40 rounded-[1.5rem] border border-orange-100 dark:bg-slate-800 dark:border-slate-700 space-y-4">
                            <div className="flex justify-between items-center text-xs font-bold text-gray-600 dark:text-gray-300">
                                <span>{language === 'en' ? 'Browser Permission:' : tr("حالة صلاحية المتصفح:")}</span>
                                <span className={`px-3 py-1 rounded-full font-black ${
                                    typeof Notification !== 'undefined'
                                        ? Notification.permission === 'granted'
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                            : Notification.permission === 'denied'
                                                ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                                : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'
                                        : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400'
                                }`}>
                                    {typeof Notification !== 'undefined'
                                        ? Notification.permission === 'granted'
                                            ? (language === 'en' ? 'Active ✅' : tr("مفعّلة ✅"))
                                            : Notification.permission === 'denied'
                                                ? (language === 'en' ? 'Blocked ❌' : tr("مرفوضة ❌"))
                                                : (language === 'en' ? 'Pending 🔔' : tr("بانتظار الموافقة 🔔"))
                                        : (language === 'en' ? 'Not Supported ⚠️' : tr("غير مدعوم ⚠️"))}
                                </span>
                            </div>

                            <p className="text-xs text-gray-500 leading-relaxed dark:text-slate-400 font-bold">
                                {language === 'en'
                                    ? 'To receive instant push notifications for new chat messages, activate notifications and trigger a test to confirm.'
                                    : tr("لتلقي إشعارات فورية عند وصول رسائل جديدة، تأكد من الضغط على زر التفعيل واختبار وصول التنبيهات مباشرة لهاتفك.")}
                            </p>

                            {onTestNotifications && (
                                <button
                                    type="button"
                                    disabled={isTestingNotifications}
                                    onClick={async () => {
                                        if (isTestingNotifications) return;

                                        setIsTestingNotifications(true);
                                        try {
                                            await onTestNotifications();
                                        } catch (e) {
                                            console.error(e);
                                        } finally {
                                            setIsTestingNotifications(false);
                                        }
                                    }}
                                    className={`w-full flex items-center justify-center gap-3 py-3.5 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl font-black text-xs hover:scale-[1.02] active:scale-95 transition-all shadow-lg dark:from-slate-700 dark:to-slate-800 cursor-pointer ${
                                        isTestingNotifications ? 'opacity-60 cursor-not-allowed' : ''
                                    }`}
                                >
                                    <span>{isTestingNotifications
                                        ? (language === 'en' ? '⏳ Activating...' : tr("⏳ جاري التفعيل والاختبار..."))
                                        : (language === 'en' ? '🔔 Activate & Test Now' : tr("🔔 تفعيل واختبار الإشعارات الآن"))
                                    }</span>
                                </button>
                            )}

                            {/* Which notifications this account receives (saved on the user doc; the server honours it) */}
                            {onSavePushPrefs && (() => {
                                const toggle = async (kind: PushKind) => {
                                    const next = { ...pushPrefs, [kind]: pushPrefs[kind] === false };
                                    setPushPrefs(next);
                                    try { await onSavePushPrefs(next); }
                                    catch { setPushPrefs(pushPrefs); onShowAlert?.('error', tr('خطأ'), tr('تعذر حفظ إعدادات الإشعارات')); }
                                };
                                const row = (o: PushOption) => (
                                    <label key={o.kind} className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                                        <span className="text-xs font-bold text-gray-600 dark:text-gray-300">
                                            {o.icon} {tr(o.label)}
                                            {o.hint && <span className="text-[11px] text-gray-400 font-medium"> · {tr(o.hint)}</span>}
                                        </span>
                                        <input type="checkbox" checked={pushPrefs[o.kind] !== false} onChange={() => toggle(o.kind)} className="w-5 h-5 accent-brand-500 cursor-pointer" />
                                    </label>
                                );
                                const card = 'rounded-2xl border border-orange-100/70 dark:border-slate-700/60 bg-white/60 dark:bg-slate-800/40 p-3.5 space-y-1';
                                return (
                                    <div className="mt-4 pt-4 border-t border-orange-100/50 dark:border-slate-700/50 space-y-3">
                                        {/* Alerts */}
                                        <div className={card}>
                                            <p className="text-sm font-black text-gray-800 dark:text-gray-100">🔔 {tr('إشعارات التنبيهات')}</p>
                                            <p className="text-[11px] text-gray-400 leading-relaxed pb-1">{tr('نفس تنبيهات زر «التنبيهات» في الحظيرة. تجيك لين تنحل أو تأرشفها.')}</p>
                                            {onSavePushHour && (
                                                <label className="flex items-center justify-between gap-3 py-2 px-3 -mx-1 rounded-xl bg-brand-500/10">
                                                    <span className="text-xs font-black text-gray-800 dark:text-gray-100">⏰ {tr('وقت الإشعار')}</span>
                                                    <select
                                                        value={pushHour}
                                                        onChange={async (e) => {
                                                            const prev = pushHour;
                                                            const next = Number(e.target.value);
                                                            setPushHour(next);
                                                            try { await onSavePushHour(next); }
                                                            catch { setPushHour(prev); onShowAlert?.('error', tr('خطأ'), tr('تعذر حفظ إعدادات الإشعارات')); }
                                                        }}
                                                        className="h-9 px-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
                                                    >
                                                        {PUSH_HOURS.map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
                                                    </select>
                                                </label>
                                            )}
                                            <p className="text-[11px] font-black text-gray-500 dark:text-gray-400 pt-2">{tr('المستويات')}</p>
                                            {ALERT_LEVEL_OPTIONS.map(row)}
                                            <p className="text-[11px] font-black text-gray-500 dark:text-gray-400 pt-2">{tr('الأنواع')}</p>
                                            {ALERT_KIND_OPTIONS.map(row)}
                                        </div>
                                        {/* Everything else */}
                                        <div className={card}>
                                            <p className="text-sm font-black text-gray-800 dark:text-gray-100 pb-1">📨 {tr('إشعارات ثانية')}</p>
                                            {OTHER_PUSH_OPTIONS.filter(o => !o.ownerOnly || currentUser?.role === 'owner').map(row)}
                                        </div>
                                    </div>
                                );
                            })()}

                        </div>
                    </div>

                    {/* Data Section - Restricted to Owner & Hidden by Default */}
                    {(currentUser?.role === 'owner' && (showDataSection || versionTapCount >= 5)) && (
                        <div className="space-y-4 pb-4 animate-fade-in">
                            <h3 className="font-black text-gray-900 flex items-center gap-3 dark:text-gray-100">
                                <Database size={22} className="text-brand-500 dark:text-orange-500" />
                                {tr("إدارة البيانات")}
                            </h3>

                            {importStatus && (
                                <div className="text-xs text-center py-3 px-4 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300 font-black">
                                    {importStatus}
                                </div>
                            )}

                            <div className="space-y-3">
                                <button
                                    onClick={handleExportData}
                                    className="w-full flex items-center justify-between p-5 bg-white border border-gray-100 rounded-[1.5rem] hover:bg-gray-50 hover:border-brand-500/30 transition-all group shadow-sm dark:bg-slate-800 dark:border-slate-700"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="p-3 bg-orange-100 text-brand-500 rounded-[1.25rem] shadow-sm group-hover:scale-110 transition-transform dark:bg-slate-700 dark:text-orange-400">
                                            <Download size={22} />
                                        </div>
                                        <div className="text-start">
                                            <span className="font-black text-sm text-brand-900 block dark:text-gray-100">{tr("تصدير النسخة الاحتياطية")}</span>
                                            <span className="text-xs text-gray-400 font-bold">Download Data (.json)</span>
                                        </div>
                                    </div>
                                    <Share2 size={18} className="text-gray-300 group-hover:text-brand-500 dark:text-slate-600" />
                                </button>

                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full flex items-center justify-between p-5 bg-white border border-gray-100 rounded-[1.5rem] hover:bg-gray-50 hover:border-indigo-300 transition-all group shadow-sm dark:bg-slate-800 dark:border-slate-700"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-[1.25rem] shadow-sm group-hover:scale-110 transition-transform dark:bg-slate-700 dark:text-indigo-400">
                                            <Upload size={22} />
                                        </div>
                                        <div className="text-start">
                                            <span className="font-black text-sm text-brand-900 block dark:text-gray-100">{tr("استيراد بيانات خارجية")}</span>
                                            <span className="text-xs text-gray-400 font-bold">Restore from Backup</span>
                                        </div>
                                    </div>
                                    <Monitor size={18} className="text-gray-300 group-hover:text-indigo-500 dark:text-slate-600" />
                                </button>
                            </div>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".json"
                                onChange={handleImportData}
                                className="hidden"
                            />

                            <div className="flex items-start gap-3 p-4 bg-red-50/50 rounded-2xl border border-red-100 dark:bg-red-900/10 dark:border-red-900/20">
                                <Info size={16} className="text-red-400 shrink-0 mt-0.5" />
                                <p className="text-xs text-red-700 font-black leading-relaxed dark:text-red-400">
                                    {tr("تنبيه: استعادة نسخة احتياطية سيؤدي إلى مسح جميع البيانات الحالية واستبدالها بالكامل. يرجى الحذر.")}
                                </p>
                            </div>
                        </div>
                    )}

                </div>

                {/* Footer */}
                <div className="p-6 bg-gray-50 text-center dark:bg-slate-950 shrink-0 border-t border-gray-100 dark:border-slate-900">
                    <p
                        className="text-xs text-gray-400 font-black tracking-[0.2em] dark:text-slate-700 uppercase cursor-pointer select-none"
                        onClick={() => {
                            const newCount = versionTapCount + 1;
                            setVersionTapCount(newCount);
                            if (newCount === 5) {
                                setShowDataSection(true);
                            }
                        }}
                    >
                        Raai App • v1.1.0 • Built with Passion
                    </p>
                </div>
            </div>
        </div>
    );
};
