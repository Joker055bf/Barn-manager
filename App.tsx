import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Plus, Search, MoreVertical, LayoutGrid, ChevronLeft, ArrowRight, Star, Dna, Check, X, Target, Eye, Edit, FileText, LayoutDashboard, MoreHorizontal, Shield, History, Share2, ArrowUp, ArrowDown, RefreshCw, AlertTriangle, ChevronDown } from 'lucide-react';
import { Wheat, ShieldCheck, Activity, Wallet, Trash2, Syringe, ArrowRightLeft, Skull, Users, Banknote, BarChart3, Baby, HeartPulse, MessageCircle, Bell, Calendar, Warehouse, Settings, Filter, LogOut, ArrowUpDown } from './components/symIcons';
import { AlertsCenter } from './components/AlertsCenter';
import { Sym, symIcon } from './components/Sym';
// the app's own symbols as icon components (lists that take `icon: Component`)
const SYM_FEED = symIcon('feed'), SYM_MOVE = symIcon('move'), SYM_BIRTH = symIcon('birth-done'), SYM_ADD = symIcon('add-sheep'),
  SYM_DEAD = symIcon('dead'), SYM_VACCINE = symIcon('vaccine'), SYM_COINS = symIcon('coins'), SYM_EDIT = symIcon('data'),
  SYM_SICK = symIcon('sick'), SYM_NEWBORN = symIcon('newborn'), SYM_EXPENSE = symIcon('expense'), SYM_WORKER = symIcon('worker'), SYM_CHAT = symIcon('chat');
import { buildAlertCenter, archiveKey, splitArchived, staleArchive, AlertArchive, CenterAlert } from './utils/alertCenter';

import { PenModal } from './components/PenModal';
import { SheepModal } from './components/SheepModal';
import { MoveSheepModal } from './components/MoveSheepModal';
import { MedicalModal } from './components/MedicalModal';
import { VaccinationGuide } from './components/VaccinationGuide';

import { ReorderPensModal } from './components/ReorderPensModal';
import { FeedManager } from './components/FeedManager';
import { FinanceManager } from './components/FinanceManager';


import { AuthScreen } from './components/AuthScreen';
import { LandingPage } from './components/LandingPage';

import { SwipeableBarnCard } from './components/SwipeableBarnCard';
import { DeathsModal } from './components/DeathsModal';
import { TypeAgeStatsModal } from './components/TypeAgeStatsModal';
import { Pen, MedicalRecord, FeedItem, FeedLogEntry, Sheep, SheepType, ChatMessage, Expense, Sale, Death, User, WorkerPermissions, ActivityEntry, ActivitySection, DEFAULT_WORKER_PERMISSIONS, effectivePermission } from './types';
import CustomAlert, { AlertType } from './components/CustomAlert';
import { CustomSelect, Option } from './components/CustomSelect';
import type { ReportType } from './components/ReportsModal';
import { getAnimalMetadata, calculateVaccineDueDate, getAnimalAgeLabel, generateId, describeSpan, pregnancyOverdueMs } from './utils/animalHelpers';
import { projectedFeedQuantity } from './utils/alertRules';
import { expectedBarnId } from './utils/barnScope';
import { farmScopeFor } from './hooks/useFarmData';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

const colorNames: { [key: string]: string } = {
  '#EF4444': 'أحمر',
  '#F59E0B': 'برتقالي',
  '#10B981': 'أخضر',
  '#3B82F6': 'أزرق',
  '#6366F1': 'نيلي',
  '#8B5CF6': 'بنفسجي',
  '#EC4899': 'وردي',
  '#FACC15': 'أصفر'
};
import { translations } from './constants/translations';
import { shareFile } from './utils/shareUtils';
import { db, auth, getFirebaseMessaging } from './firebase';
import { collection, doc, getDoc, onSnapshot, setDoc, updateDoc, deleteDoc, query, where, getDocs, addDoc, orderBy, limit, runTransaction, deleteField, FieldPath } from 'firebase/firestore';
import {
  loginWithCredentials, registerOwner, resolveSessionUser, createWorkerAccount, deleteWorkerAccount,
  resetWorkerPassword, changeOwnPassword, changeUsername, changeOwnerEmail, verifyCurrentPassword,
  sendOwnerPasswordReset, logout as authLogout, authErrorMessage,
} from './services/authService';
import { sendPush, saveDeviceToken, removeDeviceToken, savePushPrefs, savePushHour, getWebPushToken } from './services/pushService';
import { useAuthSession } from './hooks/useAuthSession';
import { useFarmData } from './hooks/useFarmData';

// Heavy screens load on first open (ReportsModal pulls in jsPDF + html2canvas).
const ReportsModal = lazy(() => import('./components/ReportsModal').then(m => ({ default: m.ReportsModal })));
const ProductionStats = lazy(() => import('./components/ProductionStats').then(m => ({ default: m.ProductionStats })));
const ChatModal = lazy(() => import('./components/ChatModal').then(m => ({ default: m.ChatModal })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));
const WorkerManageModal = lazy(() => import('./components/WorkerManageModal').then(m => ({ default: m.WorkerManageModal })));

import { safeStorage } from './utils/storage';

import { tr, isEnglish, appLocale, switchLanguage } from './constants/i18n';

// ────────────────────────

// Public web-push (VAPID) key of the Firebase project; safe to ship in the client.
const WEB_PUSH_VAPID_KEY = 'BGMIAO07gwGiD4kIhaa0lQzjBTF4qJg702MXtB50r4rm2wjdrLkZ562L7AY6uWD9kE1zjm5bxpLM9643wBKWp1E';

// Worker actions that also send a push notification to the owner's phone.
const OWNER_PUSH_ACTIONS = new Set([
  'استبعاد حيوان', 'تسجيل وفاة', 'حذف حيوان', 'حذف حظيرة', 'حذف قسم', 'نقل جماعي', 'حذف صنف',
  'إضافة مبيعات', 'إضافة مصروف', 'تأكيد ولادة', 'تحديث الحالة الصحية',
]);
// A health update is only worth a push when the animal became sick, not when it recovered.
const shouldPushOwner = (action: string, detail: string) =>
  OWNER_PUSH_ACTIONS.has(action) && !(action === 'تحديث الحالة الصحية' && detail.includes('(سليم)'));
// An icon per action so the owner can tell at a glance what happened.
// [word in the action, emoji for the title, picture in public/notify]
const ACTION_ICON: [string, string, string][] = [
  ['وفاة', '⚰️', 'activity-death'], ['استبعاد', '🚫', 'activity-exclude'], ['حذف', '🗑️', 'activity-delete'],
  ['نقل', '🔀', 'activity-move'], ['مبيعات', '💰', 'activity-sale'], ['مصروف', '🧾', 'activity-expense'],
  ['ولادة', '🐑', 'activity-birth'], ['مولود', '🍼', 'activity-birth'], ['الحالة الصحية', '🤒', 'activity-health'],
];
const actionMatch = (action: string) => ACTION_ICON.find(([k]) => action.includes(k));
const actionPicture = (action: string) => actionMatch(action)?.[2] || 'activity-other';

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'pens' | 'sheepList' | 'vaccines' | 'feed' | 'expenses'>('pens');

  const { currentUser, setCurrentUser, authReady } = useAuthSession();

  const [users, setUsers] = useState<User[]>([]);


  const isOwner = currentUser?.role === 'owner';
  const ownerId = isOwner ? currentUser?.id : currentUser?.ownerId;
  const { pens, setPens, rawSheep, setRawSheep, feedItems, expenses, sales, deaths, activityLog: storedActivityLog } = useFarmData(ownerId, farmScopeFor(currentUser));
  // Newborns used to be logged as a plain "إضافة حيوان". Show those as "مولود جديد":
  // the add that a birth confirmation names, or an animal with a mother added within 3 days of its birth.
  const activityLog = React.useMemo(() => {
    const confirms = storedActivityLog.filter(l => l.action === 'تأكيد ولادة');
    return storedActivityLog.map(l => {
      if (l.action !== 'إضافة حيوان' || !l.serialNumber) return l;
      const t = new Date(l.timestamp).getTime();
      const named = confirms.some(c => Math.abs(new Date(c.timestamp).getTime() - t) < 3600000 && c.detail?.includes(`#${l.serialNumber}`) && !c.detail.startsWith(`تم تسجيل ولادة للحيوان #${l.serialNumber} `));
      const kid = rawSheep.find(x => String(x.serialNumber) === String(l.serialNumber) && x.tagColor === (l.tagColor || undefined)) || rawSheep.find(x => String(x.serialNumber) === String(l.serialNumber));
      const bornNow = !!kid?.motherId && !!kid.birthDate && Math.abs(t - new Date(kid.birthDate).getTime()) < 3 * 86400000;
      return named || bornNow ? { ...l, action: 'مولود جديد' } : l;
    });
  }, [storedActivityLog, rawSheep]);

  const can = (permission: keyof WorkerPermissions, specificPenId?: string | null) => {
    if (isOwner) return true;
    if (!currentUser) return false;
    let targetBarnId = specificPenId || selectedGroupId;
    if (targetBarnId && targetBarnId.startsWith('mortality:')) {
      targetBarnId = targetBarnId.replace('mortality:', '');
    }
    if (targetBarnId) {
      const p = pens.find(x => x.id === targetBarnId);
      if (p && p.parentId) targetBarnId = p.parentId;
    }
    // A per-barn config saved before a permission key existed must not silently deny it.
    const perBarn = targetBarnId ? currentUser.permissionsPerBarn?.[targetBarnId] : undefined;
    const saved = perBarn?.[permission] ?? currentUser.permissions?.[permission];
    if (saved !== undefined) return saved;
    return effectivePermission({ ...currentUser.permissions, ...perBarn }, permission);
  };

  const lastLogTimestampMsRef = useRef<number>(0);
  const timestampSubSeqRef = useRef<number>(0);

  const logActivity = async (action: string, detail: string, serialNumber?: string | number, tagColor?: string, changes?: string[], sections?: ActivitySection[]) => {
    if (!currentUser || !ownerId) return;

    const nowMs = Date.now();
    if (nowMs === lastLogTimestampMsRef.current) {
      timestampSubSeqRef.current += 1;
    } else {
      lastLogTimestampMsRef.current = nowMs;
      timestampSubSeqRef.current = 0;
    }

    const baseIso = new Date(nowMs).toISOString();
    const uniqueTimestamp = timestampSubSeqRef.current > 0
      ? `${baseIso.replace('Z', '')}.${String(timestampSubSeqRef.current).padStart(3, '0')}Z`
      : baseIso;

    const entry: ActivityEntry = JSON.parse(JSON.stringify({
      id: generateId(),
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action,
      detail,
      timestamp: uniqueTimestamp,
      serialNumber: serialNumber !== undefined && serialNumber !== null ? String(serialNumber) : null,
      tagColor: tagColor || null,
      changes: changes || null,
      sections: sections && sections.length ? sections : null
    }));
    try {
      await addDoc(collection(db, 'farms', ownerId, 'activity'), entry);
    } catch (e) {
      console.error("Error logging activity: ", e);
    }

    // Tell the owner's phone when a worker does something they would want to know about right away.
    if (currentUser.role === 'worker' && shouldPushOwner(action, detail)) {
      const barnName = selectedGroupId ? pens.find(p => p.id === selectedGroupId)?.name : '';
      sendPush(ownerId, `${action} · ${currentUser.name}`, barnName ? `${detail}\n${barnName}` : detail, 'activity', actionPicture(action)).catch(err => console.warn('Owner push failed:', err));
    }
  };


  const REPRO_LABEL: Record<string, string> = { empty: 'غير مضرع', pregnant: 'مضرع', mother: 'أم مرضعة' };
  const findAnimalRef = (ref?: string) => ref ? allSheep.find(x => x.id === ref) || allSheep.find(x => x.serialNumber === ref) : undefined;
  /** A frozen description of one animal, saved with the log entry. */
  const animalSection = (title: string, s: Sheep): ActivitySection => {
    const rows: ActivitySection['rows'] = [];
    const add = (k: string, v?: string | null, color?: string) => { if (v) rows.push(color ? { k, v, color } : { k, v }); };
    add('الرقم', `#${s.serialNumber}`);
    add('لون الشارة', s.tagColor ? (colorNames[s.tagColor] || 'ملون') : '', s.tagColor);
    add('اللقب', s.nickname);
    add('النوع', s.type);
    add('الجنس', s.gender === 'male' ? 'ذكر' : s.gender === 'female' ? 'أنثى' : '');
    add('تاريخ الميلاد', s.birthDate ? new Date(s.birthDate).toLocaleDateString('en-GB') : '');
    add('العمر', s.birthDate ? getAnimalAgeLabel(s.birthDate, s.type, s.gender) : '');
    add('القسم', pens.find(p => p.id === s.penId)?.name);
    if (s.gender === 'female' && s.reproductionStatus) add('الحالة', REPRO_LABEL[s.reproductionStatus]);
    const mother = findAnimalRef(s.motherId);
    add('الأم', s.motherId ? (mother ? `#${mother.serialNumber}${mother.tagColor ? ` (${colorNames[mother.tagColor] || ''})` : ''}` : `#${s.motherId}`) : '');
    const father = findAnimalRef(s.fatherId);
    add('الأب', s.fatherId ? (father ? `#${father.serialNumber}` : `#${s.fatherId}`) : '');
    return { title, rows };
  };

  /** The open "details" of any log entry: who, what, when, and what the animal looked like. */
  const renderLogDetails = (log: ActivityEntry) => {
    let sections: ActivitySection[] = (log.sections || []) as ActivitySection[];
    if (!sections.length) {
      if (log.changes?.length) sections = [{ title: 'التغييرات', rows: log.changes.map((c, i) => ({ k: String(i + 1), v: c })) }];
      const s = log.serialNumber ? (allSheep.find(x => x.serialNumber === log.serialNumber && x.tagColor === (log.tagColor || undefined)) || allSheep.find(x => x.serialNumber === log.serialNumber)) : undefined;
      if (s && log.action === 'مولود جديد') {
        const mom = findAnimalRef(s.motherId);
        sections = [...sections, animalSection('المولود', s), ...(mom ? [animalSection('الأم', mom)] : [])];
      } else if (s) sections = [...sections, animalSection('بيانات الرأس (الآن)', s)];
    }
    const Row: React.FC<{ k: string; v: React.ReactNode; color?: string }> = ({ k, v, color }) => (
      <div className="flex items-start gap-3 py-1.5">
        <dt className="w-24 shrink-0 text-[11.5px] font-bold text-gray-400">{k}</dt>
        <dd className="flex-1 min-w-0 text-[12.5px] font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5 break-words">
          {color && <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: color }} />}
          {v}
        </dd>
      </div>
    );
    return (
      <div className="space-y-2.5 text-start animate-fade-in">
        <dl className="rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-800 px-3.5 py-1.5 divide-y divide-gray-100 dark:divide-slate-800">
          <Row k={tr("الإجراء")} v={tr(log.action)} />
          {log.detail && <Row k={tr("الشرح")} v={log.detail} />}
          {can('canViewActivity') && <Row k={tr("القائم بالعمل")} v={`${log.userName}${log.userRole === 'owner' ? ` · ${tr("المالك")}` : ` · ${tr("عامل")}`}`} />}
          <Row k={tr("التاريخ والوقت")} v={new Date(log.timestamp).toLocaleString(appLocale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', numberingSystem: 'latn' })} />
        </dl>
        {sections.map((sec, i) => (
          <section key={i} className="rounded-2xl border border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <h6 className="px-3.5 py-2 text-[11.5px] font-black text-brand-700 dark:text-orange-300 bg-brand-50/60 dark:bg-orange-400/5 border-b border-gray-100 dark:border-slate-800">{tr(sec.title)}</h6>
            <dl className="px-3.5 py-1 divide-y divide-gray-50 dark:divide-slate-800">
              {sec.rows.map((r, j) => <Row key={j} k={/^\d+$/.test(r.k) ? `${r.k}.` : tr(r.k)} v={r.k === 'الجنس' || r.k === 'الحالة' || r.k === 'لون الشارة' ? tr(r.v) : r.v} color={r.color} />)}
            </dl>
          </section>
        ))}
      </div>
    );
  };

  // Custom Alert State
  const [alertConfig, setAlertConfig] = useState<{
    isOpen: boolean;
    type: AlertType;
    title: string;
    message: string | React.ReactNode;
    onConfirm: () => void;
    onCancel?: () => void;
    confirmLabel?: string;
    cancelLabel?: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: '',
    onConfirm: () => { }
  });

  const showAlert = (type: AlertType, title: string, message: string | React.ReactNode, onConfirm?: () => void) => {
    setAlertConfig({
      isOpen: true,
      type,
      title,
      message,
      onConfirm: () => {
        if (onConfirm) onConfirm();
        setAlertConfig(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const showConfirm = (title: string, message: string | React.ReactNode, onConfirm: () => void, onCancel?: () => void) => {
    setAlertConfig({
      isOpen: true,
      type: 'confirm',
      title,
      message,
      confirmLabel: tr("نعم، متأكد"),
      cancelLabel: tr("تراجع"),
      onConfirm: () => {
        onConfirm();
        setAlertConfig(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => {
        if (onCancel) onCancel();
        setAlertConfig(prev => ({ ...prev, isOpen: false }));
      }
    });
  };
  const handleUpdateProfile = async (name: string, username?: string, password?: string, email?: string) => {
    if (!currentUser) return;
    await handleUpdateUser(currentUser.id, { name, username, password, email });
    if (name) setOwnerName(name);
  };

  const handleTestNotifications = async () => {
    try {
      if (Capacitor.getPlatform() !== 'web') {
        // Each press used to stack another set of listeners (duplicate notifications/alerts).
        await PushNotifications.removeAllListeners();
        // 1. Add listeners first to guarantee we catch the registration event
        await PushNotifications.addListener('registration', async (token) => {
          console.log('FCM Token الموحد للجهاز:', token.value);

          if (currentUser) {
            await saveDeviceToken(currentUser.id, token.value);
            await updateDoc(doc(db, 'users', currentUser.id), {

              platform: Capacitor.getPlatform(),
              updatedAt: new Date().toISOString()
            });
            setCurrentUser(prev => prev ? { ...prev, fcmToken: token.value } : null);
          }

          // Trigger a test push notification
          try {
            if (currentUser) {
              await sendPush(currentUser.id, 'تطبيق راعي', 'رائع جداً! تم تنشيط واختبار نظام إشعارات البث الهاتفي لجهازك بنجاح 100%!');
            }
          } catch (pushErr) {
            console.error('Failed to send test push to native device:', pushErr);
          }
        });

        await PushNotifications.addListener('registrationError', (err) => {
          console.error('FCM Native Registration Error:', err);
          showAlert('error', tr("فشل التسجيل في النظام"), tr("تعذر تسجيل جهازك لتلقي التنبيهات: ") + (err.error || tr("خطأ غير معروف")));
        });

        await PushNotifications.addListener('pushNotificationReceived', (notification) => {
          console.log('تم استقبال إشعار والتطبيق مفتوح:', notification);
          showAlert('success', notification.title || tr("تنبيه جديد"), notification.body || '');
        });

        await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          console.log('المستخدم ضغط على الإشعار خارج التطبيق:', action.notification);
        });

        // 2. Request Permissions
        let permStatus = await PushNotifications.checkPermissions();
        if (permStatus.receive === 'prompt') {
          permStatus = await PushNotifications.requestPermissions();
        }

        if (permStatus.receive !== 'granted') {
          showAlert('error', tr("الصلاحية مطلوبة"), tr("يرجى تفعيل صلاحية الإشعارات من إعدادات النظام لتلقي التنبيهات."));
          return;
        }

        // 3. Register device
        await PushNotifications.register();
        showAlert('success', tr("تم تفعيل التنبيهات"), tr("جهازك الآن جاهز لاستقبال الإشعارات خارج التطبيق تماماً مثل الواتساب. تم طلب إرسال تنبيه تجريبي!"));

      } else {
        // Web Platform (Web Push Notifications)
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;

        if (isIOS && !isStandalone) {
          showAlert(
            'warning',
            tr("تنشيط الإشعارات للآيفون"),
            tr("لتتمكن من تفعيل الإشعارات على هاتف الآيفون، يرجى أولاً إضافة التطبيق إلى الشاشة الرئيسية:\n\n1. اضغط على زر مشاركة (Share) في متصفح Safari\n2. اختر \"إضافة إلى الشاشة الرئيسية\" (Add to Home Screen)\n3. افتح التطبيق من الأيقونة على الشاشة الرئيسية ثم اضغط على زر تفعيل التنبيهات.")
          );
          return;
        }

        if (typeof Notification === 'undefined') {
          showAlert('error', tr("غير مدعوم"), tr("هذا المتصفح أو بيئة التشغيل لا تدعم الإشعارات الفورية. لمستخدمي آيفون يرجى فتح الموقع عبر متصفح Safari وإضافته للشاشة الرئيسية أولاً."));
          return;
        }

        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          showAlert('warning', tr("الصلاحية مطلوبة"), tr("يرجى منح صلاحية الإشعارات من إعدادات المتصفح أو الهاتف لتشغيل الخدمة."));
          return;
        }

        showAlert('warning', tr("جاري التفعيل"), tr("جاري تسجيل الخدمة وجلب رمز التنبيهات الآمن..."));

        const messaging = await getFirebaseMessaging();
        if (!messaging) {
          showAlert('error', tr("خطأ في الخدمة"), tr("فشل تهيئة نظام التنبيهات Firebase Cloud Messaging."));
          return;
        }

        if (!('serviceWorker' in navigator)) {
          showAlert('error', tr("غير مدعوم"), tr("متصفحك لا يدعم تقنية Service Worker لتشغيل الإشعارات الخلفية."));
          return;
        }

        // Resolve against the document so the worker stays inside its own scope on a subpath deploy.
        const swUrl = new URL('firebase-messaging-sw.js', document.baseURI).href;

        const registration = await navigator.serviceWorker.register(swUrl);
        console.log('FCM Service Worker registered smoothly:', registration);

        // الانتظار حتى يتفعل في خلفية المتصفح بالكامل
        const serviceWorker = registration.installing || registration.waiting || registration.active;
        if (serviceWorker && serviceWorker.state !== 'activated') {
          await new Promise<void>((resolve) => {
            const stateChangeHandler = () => {
              if (serviceWorker.state === 'activated') {
                serviceWorker.removeEventListener('statechange', stateChangeHandler);
                resolve();
              }
            };
            serviceWorker.addEventListener('statechange', stateChangeHandler);
          });
          await new Promise(resolve => setTimeout(resolve, 500));
        }

        // No fallback without a key: a subscription made with another key can never receive pushes.
        const currentToken = await getWebPushToken(messaging, registration, WEB_PUSH_VAPID_KEY);

        if (!currentToken) {
          showAlert('error', tr("فشل جلب الرمز"), tr("لم نتمكن من الحصول على رمز التنبيهات من خوادم Google Cloud."));
          return;
        }

        // Save token to Firestore
        if (currentUser) {
          await saveDeviceToken(currentUser.id, currentToken);
          setCurrentUser(prev => prev ? { ...prev, fcmToken: currentToken } : null);
        }

        showAlert('warning', tr("جاري إرسال التنبيه"), tr("تم جلب الرمز وتوثيقه بنجاح! جاري طلب إرسال تنبيه تجريبي لهاتفك..."));

        // Ask the push server to notify this same account (it reads the token we just saved).
        try {
          await sendPush(currentUser!.id, 'تطبيق راعي', 'رائع جداً! تم تنشيط واختبار نظام إشعارات البث الهاتفي بنجاح 100%!');
          showAlert('success', tr("تم التفعيل بنجاح"), tr("تهانينا! تم تفعيل إشعارات الهاتف بنجاح، وستصلك رسالة تنبيه تجريبية خلال ثوانٍ!"));
        } catch (pushErr: any) {
          showAlert('error', tr("فشل الإرسال"), tr("تم تسجيل الرمز بنجاح ولكن فشل السيرفر في الإرسال: {0}", pushErr?.message || 'خطأ غير معروف'));
        }
      }

    } catch (e: any) {
      console.error('Test notifications failed:', e);
      const errorMsg = e.message || '';
      const isCredentialError = errorMsg.includes('auth') ||
                                errorMsg.includes('credential') ||
                                errorMsg.includes('subscribe-failed') ||
                                errorMsg.includes('token-subscribe-failed');

      if (isCredentialError) {
        showAlert(
          'error',
          tr("عطل في مصادقة الإشعارات (FCM)"),
          <div className="space-y-3 text-start font-medium text-xs leading-relaxed" dir={isEnglish ? 'ltr' : 'rtl'}>
            <p className="text-red-600 dark:text-red-400 font-black">
              {tr("فشل المشروع في المصادقة مع خوادم Google Cloud/Firebase لرموز الويب.")}
            </p>
            <p className="text-gray-700 dark:text-slate-300">
              {tr("يرجى التحقق من إعدادات مشروعك في كونسول Firebase بالطرق التالية:")}
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[12.5px] text-gray-600 dark:text-slate-400 ps-2">
              <li>
                <strong>{tr("قيود مفتاح API Key في GCP:")}</strong> {tr("اذهب إلى")} <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-brand-500 dark:text-orange-400 underline font-bold">{tr("منصة Google Cloud")} {"->"} Credentials</a> {tr("وقم بتعديل مفتاح المتصفح وتأكد من تفعيل صلاحية")} <strong>"FCM Registration API"</strong> {tr("و")} <strong>"Firebase Cloud Messaging API"</strong> {tr("للمفتاح.")}
              </li>
            </ol>
            <p className="text-xs text-red-500 font-bold mt-2 border-t pt-2 border-gray-100 dark:border-slate-800">
              {tr("تفاصيل المشكلة الفنية:")} {errorMsg}
            </p>
          </div>
        );
      } else {
        showAlert('error', tr("عطل غير متوقع"), e.message || tr("تعذر استكمال اختبار التنبيهات."));
      }
    }
  };

  // Profile edits for the signed-in user. Password, username and email go through Firebase Auth;
  // the live profile listener picks up the Firestore side.
  const handleUpdateUser = async (userId: string, updates: { name?: string, username?: string, password?: string, email?: string }) => {
    if (!currentUser || currentUser.id !== userId) throw new Error(tr("يمكن تعديل حسابك فقط من هنا"));
    try {
      const plain: any = {};
      if (updates.name !== undefined) plain.name = updates.name;
      if (Object.keys(plain).length) await updateDoc(doc(db, 'users', userId), plain);

      if (updates.username !== undefined && updates.username !== currentUser.username) {
        await changeUsername(currentUser, updates.username);
      }
      if (updates.password !== undefined) {
        await changeOwnPassword(updates.password);
      }
      if (updates.email !== undefined && updates.email !== currentUser.email) {
        const sent = await changeOwnerEmail(currentUser, updates.email);
        if (sent) {
          showAlert('success', tr("تأكيد البريد"), tr("أرسلنا رابط تأكيد إلى البريد الجديد. بعد الضغط عليه سجّل الدخول بالبريد الجديد."));
        }
      }
    } catch (e) {
      console.error('Error updating user:', e);
      throw new Error(authErrorMessage(e));
    }
  };

  const handleShareApp = async () => {
    try {
      if (typeof navigator.share !== 'undefined') {
        await navigator.share({
          title: tr("تطبيق راعي لإدارة الحظائر"),
          text: tr("أفضل نظام لإدارة الحظائر والمواشي بدقة عالية."),
          url: window.location.href
        });
      } else {
        showAlert('warning', tr("عذراً"), tr("ميزة المشاركة غير مدعومة في متصفحك"));
      }
    } catch (e) {
      console.error('Error sharing:', e);
    }
  };

  const handleLogout = async () => {
    safeStorage.removeItem('rai_session');
    if (currentUser) await removeDeviceToken(currentUser.id, currentUser.fcmToken);
    try { await authLogout(); } catch (e) { console.error('Logout failed:', e); }
    setCurrentUser(null);
    window.location.reload();
  };

  // AuthScreen callbacks: onAuthStateChanged takes over once Firebase signs the user in.
  const handleLogin = async (identifier: string, password: string) => {
    try {
      await loginWithCredentials(identifier, password);
    } catch (e) {
      throw new Error(authErrorMessage(e));
    }
  };

  const handleRegisterOwner = async (username: string, password: string, name: string, email: string) => {
    try {
      await registerOwner(username, password, name, email);
    } catch (e) {
      throw new Error(authErrorMessage(e));
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    try {
      await sendOwnerPasswordReset(email);
    } catch (e) {
      throw new Error(authErrorMessage(e));
    }
  };

  const handleRegisterWorker = async (
    username: string,
    password: string,
    name: string,
    permissions: WorkerPermissions,
    accessiblePens: string[],
    avatar?: string,
    permissionsPerBarn?: { [barnId: string]: WorkerPermissions }
  ) => {
    if (!isOwner || !ownerId) {
      throw new Error(tr("يجب تسجيل الدخول بحساب المالك لإضافة عامل."));
    }

    try {
      await createWorkerAccount(ownerId, { username, password, name, permissions, accessiblePens, avatar, permissionsPerBarn });
      logActivity('إدارة العمال', `تمت إضافة العامل ${name}`);
      showAlert('success', tr("تمت الإضافة"), tr("تم تسجيل العامل {0} بنجاح", name));
    } catch (e: any) {
      console.error('Register Worker Error:', e);
      throw new Error(authErrorMessage(e));
    }
  };

  const handleResetWorkerPassword = async (userId: string, newPassword: string) => {
    if (!isOwner) return;
    const worker = users.find(u => u.id === userId && u.role === 'worker');
    if (!worker) throw new Error(tr("لم يتم العثور على العامل"));
    try {
      await resetWorkerPassword(worker, newPassword);
      logActivity('إدارة العمال', `تم تغيير كلمة مرور العامل ${worker.name}`);
    } catch (e) {
      console.error('Reset Worker Password Error:', e);
      throw new Error(authErrorMessage(e));
    }
  };

  const handleUpdateWorkerPermissions = async (
    userId: string,
    permissions: WorkerPermissions,
    accessiblePens: string[],
    avatar?: string,
    permissionsPerBarn?: { [barnId: string]: WorkerPermissions }
  ) => {
    if (!isOwner) return;

    try {
      await updateDoc(doc(db, 'users', userId), {
        permissions,
        accessiblePens,
        avatar: avatar || '',
        permissionsPerBarn: permissionsPerBarn || {}
      });
      logActivity('إدارة العمال', `تم تحديث بيانات العامل`);
    } catch (e: any) {
      console.error('Update Worker Error:', e);
    }
  };

  const handleDeleteWorker = async (userId: string) => {
    if (!isOwner) return;

    const worker = users.find(u => u.id === userId && u.role === 'worker');
    if (!worker) return;
    try {
      await deleteWorkerAccount(worker);
      logActivity('إدارة العمال', `تم حذف حساب عامل`);
    } catch (e) {
      console.error('Delete Worker Error:', e);
    }
  };

  // Navigation State
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedPenId, setSelectedPenId] = useState<string | null>(null);
  const [barnTab, setBarnTab] = useState<'pens' | 'stock' | 'health' | 'finance' | 'feed' | 'vaccines' | 'expenses' | 'deaths' | 'alerts'>('pens');
  const [returnToDashboard, setReturnToDashboard] = useState(false);

  // Settings State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Signed-out screens: first visit opens the intro page; after that, straight to sign-in.
  const [publicScreen, setPublicScreen] = useState<'intro' | 'login' | 'register'>(
    () => (safeStorage.getItem('rai_seen_intro') ? 'login' : 'intro'),
  );
  const leaveIntro = (next: 'login' | 'register') => {
    safeStorage.setItem('rai_seen_intro', '1');
    setPublicScreen(next);
    window.scrollTo(0, 0);
  };
  const [appLanguage, setAppLanguage] = useState<'ar' | 'en'>(() => (safeStorage.getItem('rai_lang') as 'ar' | 'en') || 'ar');
  const [appTheme, setAppTheme] = useState<'light' | 'dark'>(() => (safeStorage.getItem('rai_theme') as 'light' | 'dark') || 'light');

  // Apply Settings Effects
  useEffect(() => {
    safeStorage.setItem('rai_lang', appLanguage);
    document.dir = appLanguage === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = appLanguage;
    document.title = appLanguage === 'en' ? 'Rai - Barn Manager' : 'Rai - مدير الحظائر';
  }, [appLanguage]);

  useEffect(() => {
    safeStorage.setItem('rai_theme', appTheme);
    if (appTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [appTheme]);

  const t = translations[appLanguage];

  // Data States
  const [ownerName, setOwnerName] = useState('المالك');

  // Dashboard Stats
  // Derived filtered sheep list (solves stale closure and worker permissions)
  const allSheep = React.useMemo(() => {
    const accessIds = currentUser?.accessiblePens || [];
    if (isOwner) return rawSheep;

    return rawSheep.filter(s => {
      if (!s.penId) return false;
      if (accessIds.includes(s.penId)) return true;

      // Mortality Check: If it's a virtual mortality pen, link it to the barn
      if (s.penId.startsWith('mortality:')) {
        const barnId = s.penId.split(':')[1]?.trim();
        if (barnId && accessIds.includes(barnId)) return true;
      }

      // Walk every ancestor, matching visiblePens: a pen nested deeper than one level under an
      // accessible barn was shown to the worker while its animals were hidden.
      let currentPen = pens.find(p => p.id === s.penId);
      const seen = new Set<string>();
      while (currentPen?.parentId && !seen.has(currentPen.id)) {
        seen.add(currentPen.id);
        if (accessIds.includes(currentPen.parentId)) return true;
        currentPen = pens.find(p => p.id === currentPen!.parentId);
      }

      return false;
    });
  }, [rawSheep, pens, currentUser?.accessiblePens, isOwner]);

  const totalAnimals = allSheep.length;
  const sickCount = allSheep.filter(s => s.status === 'sick').length;
  const healthyCount = totalAnimals - sickCount;

  // New: Financial Stats
  const totalRevenue = sales.reduce((sum, s) => sum + s.amount, 0);
  const totalExpenseVal = expenses.reduce((sum, e) => sum + e.amount, 0);
  const netProfit = totalRevenue - totalExpenseVal;

  // Isolating Activity Logs by Barn (Group) ID
  const getBarnRelevantLogs = React.useCallback((barnId: string | null) => {
    if (!barnId) return activityLog;
    return activityLog.filter(log => {
      // 1. Farm-wide activities (inventory, feed, general management) are always relevant
      const isFarmWide = log.action.includes('مخزون') ||
                         log.action.includes('أعلاف') ||
                         log.action.includes('حبوب') ||
                         log.action.includes('صنف') ||
                         log.action.includes('تحديث الاستهلاك') ||
                         log.action.includes('إضافة مخزون') ||
                         log.action.includes('إدارة العمال');
      if (isFarmWide) return true;

      // 2. If it has a serialNumber, check if that sheep belongs or belonged to current barn/group
      if (log.serialNumber) {
        const s = rawSheep.find(sheep =>
          (String(sheep.serialNumber) === String(log.serialNumber) && sheep.tagColor === (log.tagColor || undefined)) ||
          String(sheep.serialNumber) === String(log.serialNumber) ||
          sheep.id === log.serialNumber
        );
        if (s) {
          const pen = pens.find(p => p.id === s.penId);
          if (
            pen?.parentId === barnId ||
            pen?.id === barnId ||
            (s.penId && s.penId.includes(barnId))
          ) {
            return true;
          }
          if (s.movementHistory?.some(m => m.fromPenId === barnId || m.toPenId === barnId || m.fromPenName?.includes(barnId) || m.toPenName?.includes(barnId))) {
            return true;
          }
        }
      }

      // 3. If it's a pen-specific action or log detail contains pen name of current group
      const groupPens = pens.filter(p => p.parentId === barnId || p.id === barnId);
      const hasGroupPenName = groupPens.some(p => log.detail?.includes(p.name) || log.action?.includes(p.name));
      if (hasGroupPenName) return true;

      // 4. Fallback: if the detail/action contains the group name itself
      const currentGroup = pens.find(p => p.id === barnId);
      if (currentGroup && (log.detail?.includes(currentGroup.name) || log.action?.includes(currentGroup.name))) {
        return true;
      }

      return false;
    });
  }, [activityLog, rawSheep, pens]);



  // New: Smart Alerts
  const alerts = [
    ...allSheep
      .filter(s => s.medicalRecords?.some(r => {
        if (r.type !== 'vaccine') return false;
        const dueDate = new Date(calculateVaccineDueDate(r.date, r.name));
        const diff = dueDate.getTime() - Date.now();
        return diff > 0 && diff < 7 * 24 * 60 * 60 * 1000; // Next 7 days
      }))
      .map(s => ({ id: `vac_${s.id}`, type: 'warning', message: tr("تحصين مستحق للأغنام: {0}", s.serialNumber) })),

    ...feedItems
      .filter(f => f.quantity < 50) // Threshold 50
      .map(f => ({ id: `feed_${f.id}`, type: 'danger', message: tr("نقص حاد في العلف: {0} ({1} {2})", f.name, f.quantity, f.unit) }))
  ];

  // Daily feed/vaccine/birth notifications are sent by the server: api/dailyAlerts.ts (Vercel Cron).

  const isAnyFeedLowOrEmpty = React.useMemo(() => {
    return feedItems.some(f => {
      if (f.quantity <= 0) return true;

      const isVaried = f.consumptionMethod === 'varied';
      const dailyAvg = f.dailyConsumption || 0;
      let daysLeft: number | null = null;
      if (isVaried && f.variedDailyConsumption) {
        const sum = Object.values(f.variedDailyConsumption).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
        const weeklyAvg = sum / 7;
        if (weeklyAvg > 0) daysLeft = Math.floor(f.quantity / weeklyAvg);
      } else if (dailyAvg > 0) {
        daysLeft = Math.floor(f.quantity / dailyAvg);
      }

      if (daysLeft !== null && daysLeft <= 15) return true;
      if (f.category === 'grain' && f.quantity < 50) return true;
      if (f.category === 'fodder' && f.quantity < 5) return true;
      return false;
    });
  }, [feedItems]);

  // Modals States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSheepModalOpen, setIsSheepModalOpen] = useState(false);
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [isMedicalModalOpen, setIsMedicalModalOpen] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [productionStatsInitialType, setProductionStatsInitialType] = useState<string | null>(null);
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [sectionSearchQuery, setSectionSearchQuery] = useState('');
  const [barnSearchQuery, setBarnSearchQuery] = useState('');
  const [isReorderPensOpen, setIsReorderPensOpen] = useState(false);
  const [isSectionFilterDropdownOpen, setIsSectionFilterDropdownOpen] = useState(false);
  const [isBarnFilterDropdownOpen, setIsBarnFilterDropdownOpen] = useState(false);
  const [isTypeAgeStatsOpen, setIsTypeAgeStatsOpen] = useState(false);

  // Sheep search/filter states for Sheep List View
  const [sheepSearchNumber, setSheepSearchNumber] = useState('');
  const [sheepSearchType, setSheepSearchType] = useState('all');
  const [sheepSearchColor, setSheepSearchColor] = useState('all');
  const [sheepSearchAge, setSheepSearchAge] = useState('all');
  const [sheepSearchGender, setSheepSearchGender] = useState('all');
  const [tempSearchNumber, setTempSearchNumber] = useState('');
  const [tempSearchType, setTempSearchType] = useState('all');
  const [tempSearchColor, setTempSearchColor] = useState('all');
  const [tempSearchAge, setTempSearchAge] = useState('all');
  const [tempSearchGender, setTempSearchGender] = useState('all');
  const [isAnimalFilterOpen, setIsAnimalFilterOpen] = useState(false);

  const [showMiscarriageInput, setShowMiscarriageInput] = useState(false);
  const [miscarriageReason, setMiscarriageReason] = useState('');
  const sectionFilterRef = useRef<HTMLDivElement>(null);
  const barnFilterRef = useRef<HTMLDivElement>(null);
  const colorFilterRef = useRef<HTMLDivElement>(null);
  const [isColorDropdownOpen, setIsColorDropdownOpen] = useState(false);

  const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
  const [reportsInitialTab, setReportsInitialTab] = useState<ReportType>('overview');
  const [isRecentsOpen, setIsRecentsOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(null);
  const [recentsDateFilter, setRecentsDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'year'>('all');
  const [recentsTypeFilter, setRecentsTypeFilter] = useState<'all' | 'birth' | 'death' | 'medical' | 'expense'>('all');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [unreadChatPerUser, setUnreadChatPerUser] = useState<Record<string, number>>({});
  const [isActionMenuOpen, setIsActionMenu] = useState(false);
  const [isEditingOwner, setIsEditingOwner] = useState(false);
  const [customDateRange, setCustomDateRange] = useState<{ start: string, end: string }>({ start: '', end: '' });
  const [medicalModalOptions, setMedicalModalOptions] = useState<{ defaultStatusOnSave?: 'healthy' | 'sick', allowNoName?: boolean, defaultRecordType?: 'vaccine' | 'treatment' | 'checkup' }>({});
  const [reproductionDate, setReproductionDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isWorkerManageOpen, setIsWorkerManageOpen] = useState(false);
  const [isWorkerActivityOpen, setIsWorkerActivityOpen] = useState(false);
  const [workerActivityFilter, setWorkerActivityFilter] = useState<'all' | 'add' | 'edit' | 'delete' | 'medical' | 'finance'>('all');
  const [workerFilter, setWorkerFilter] = useState<string>('all');
  const [workerDateFilter, setWorkerDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'year'>('all');


  // Editing / Action States
  const [editingPen, setEditingPen] = useState<Pen | undefined>(undefined);
  const [editingSheep, setEditingSheep] = useState<Sheep | undefined>(undefined);
  const [selectedSheepForAction, setSelectedSheepForAction] = useState<Sheep | undefined>(undefined);

  // Batch Action State
  const [batchAction, setBatchAction] = useState<{ type: string, action: 'move' | 'vaccinate' } | null>(null);
  // Bulk move from filter results
  const [bulkMoveFilteredIds, setBulkMoveFilteredIds] = useState<string[] | null>(null);
  // Bulk select mode (manual selection from filter results)
  const [isBulkSelectMode, setIsBulkSelectMode] = useState(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<Set<string>>(new Set());

  // Modal for Deceased Sheep
  const [isDeathsModalOpen, setIsDeathsModalOpen] = useState(false);

  // Explicit state for what we are adding (Group/Barn vs Section)
  const [isAddingGroup, setIsAddingGroup] = useState(false);





  // Support legacy accounts: if ownerId is missing but user is owner, use their ID
  // const ownerId = currentUser?.ownerId || (currentUser?.role === 'owner' ? currentUser?.id : null); // Removed legacy check

  useEffect(() => {
    if (!currentUser) return;
    const q = query(
      collection(db, 'chat_messages'),
      where('receiverId', '==', currentUser.id),
      where('read', '==', false)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setUnreadChatCount(snapshot.docs.length);
      const perUser: Record<string, number> = {};
      snapshot.docs.forEach(doc => {
        const senderId = doc.data().senderId;
        if (senderId) {
          perUser[senderId] = (perUser[senderId] || 0) + 1;
        }
      });
      setUnreadChatPerUser(perUser);
    }, (err) => console.error('Unread chat sync error:', err));
    return () => unsubscribe();
    // Keyed on the id: re-subscribing on every profile change (token, prefs) was wasteful.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Sync unread messages with PWA App Badge (Home Screen notification dot)
  useEffect(() => {
    if ('setAppBadge' in navigator) {
      if (unreadChatCount > 0) {
        (navigator as any).setAppBadge(unreadChatCount).catch(console.error);
      } else if ('clearAppBadge' in navigator) {
        (navigator as any).clearAppBadge().catch(console.error);
      }
    }
  }, [unreadChatCount]);

  // Request Push Notification Permission & Save Token
  useEffect(() => {
    if (!currentUser) return;
    let unsubscribeOnMessage: (() => void) | null = null;
    let cancelled = false;
    const setupPushNotifications = async () => {
      try {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
        if (isIOS) {
          console.log('[iOS] Autostart push skipped to prevent Safari permission block.');
          return;
        }

        const messaging = await getFirebaseMessaging();
        if (!messaging) return;

        if (typeof Notification === 'undefined') {
          console.warn("Push Notifications are not supported by this browser.");
          return;
        }
        // Never prompt without a user gesture (browsers block/quiet such prompts); the settings
        // button asks. Here we only refresh the token when permission was already granted.
        const permission = Notification.permission;
        if (permission === 'granted' && 'serviceWorker' in navigator) {
          navigator.serviceWorker.register(new URL('firebase-messaging-sw.js', document.baseURI).href)
            .then((registration) => {
              console.log('FCM SW registered in auto-setup:', registration);
              import('firebase/messaging').then(({ onMessage }) => {
                const handleTokenRetrieve = () => getWebPushToken(messaging, registration, WEB_PUSH_VAPID_KEY);

                handleTokenRetrieve()
                  .then(async (currentToken) => {
                    if (currentToken && currentUser.fcmToken !== currentToken) {
                      await saveDeviceToken(currentUser.id, currentToken);
                      setCurrentUser(prev => prev ? { ...prev, fcmToken: currentToken } : null);
                    }
                  })
                  .catch((err) => {
                    console.log('An error occurred while retrieving token. ', err);
                  });

                if (cancelled) return;
                // Keep the handle so a re-login does not stack a second listener (duplicate notifications).
                unsubscribeOnMessage = onMessage(messaging, (payload) => {
                  console.log('Foreground Message received. ', payload);
                  if (Notification.permission === 'granted') {
                    const title = payload.data?.title || payload.notification?.title || 'رسالة جديدة';
                    const options: NotificationOptions = {
                      body: payload.data?.body || payload.notification?.body || 'لديك رسالة جديدة في مدير الحظائر',
                      dir: 'rtl', lang: 'ar',
                      ...(payload.data?.tag ? { tag: payload.data.tag } : {}),
                    };
                    // Phones refuse `new Notification()`; the service worker can always show it.
                    navigator.serviceWorker.getRegistration(document.baseURI)
                      .then(reg => { if (reg) return reg.showNotification(title, options); new Notification(title, options); })
                      .catch(e => console.error('Failed to show foreground notification:', e));
                  }
                });
              });
            })
            .catch((err) => {
              console.error('SW registration failed in auto-setup:', err);
            });
        }
      } catch (e) {
        console.error('Push setup failed:', e);
      }
    };
    setupPushNotifications();
    return () => {
      cancelled = true;
      unsubscribeOnMessage?.();
    };
  }, [currentUser?.id]);

  // Only the signed-in farm's accounts are ever loaded; the login screen no longer needs any.
  useEffect(() => {
    if (!currentUser || !ownerId) {
      setUsers([]);
      return;
    }
    const usersRef = query(collection(db, 'users'), where('ownerId', '==', ownerId));
    const unsub = onSnapshot(usersRef, (snapshot) => {
      setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User)));
    }, (err) => {
      console.error("Users Sync Error:", err);
    });
    return () => unsub();
  }, [currentUser?.id, ownerId]);


  // Worker settings PINs were readable by the worker and protected nothing: remove the old values.
  useEffect(() => {
    if (!isOwner) return;
    users.filter(u => u.role === 'worker' && (u as any).settingsPin !== undefined).forEach(u => {
      updateDoc(doc(db, 'users', u.id), { settingsPin: deleteField() }).catch(e => console.warn('PIN cleanup', e?.code || e));
    });
  }, [isOwner, users]);

  // Keep the denormalised barnId (what worker queries and the rules filter on) in step with penId:
  // fills it in on older records and follows animals moved to another barn. Workers fix only
  // what they can see; the owner's device (and the daily server job) covers the rest.
  const barnSyncInFlightRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!ownerId || pens.length === 0) return;
    const fix = (coll: 'sheep' | 'sales' | 'expenses', rows: { id: string; penId?: string; barnId?: string }[]) => {
      rows.forEach(r => {
        const want = expectedBarnId(r, pens);
        const key = `${coll}/${r.id}/${want}`;
        if (!want || want === r.barnId || barnSyncInFlightRef.current.has(key)) return;
        barnSyncInFlightRef.current.add(key);
        // On failure the key stays, so a record this account may not tag isn't retried on every snapshot.
        updateDoc(doc(db, 'farms', ownerId, coll, r.id), { barnId: want })
          .then(() => barnSyncInFlightRef.current.delete(key))
          .catch(e => console.warn(`barnId sync ${coll}/${r.id}:`, e?.code || e));
      });
    };
    fix('sheep', rawSheep);
    fix('sales', sales);
    fix('expenses', expenses);
  }, [ownerId, pens, rawSheep, sales, expenses]);

  // Auto-restore orphaned sheep sections. Owner only: a worker's view of pens can be partial,
  // and running on every open device wrote the same restore (and alert) several times.
  const restoringPenIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!ownerId || !isOwner || pens.length === 0 || rawSheep.length === 0) return;

    // Find all unique invalid penIds used by sheep
    const activePenIds = new Set(pens.map(p => p.id));
    const orphanedPenIds = Array.from(new Set(
      rawSheep
        .map(s => s.penId)
        .filter(penId => {
          if (!penId) return false;
          if (activePenIds.has(penId)) return false;
          if (penId === 'mortality' || penId.startsWith('mortality:')) return false;
          if (penId.startsWith('sold') || penId.startsWith('death')) return false;
          return !restoringPenIdsRef.current.has(penId);
        })
    ));

    if (orphanedPenIds.length === 0) return;
    orphanedPenIds.forEach(id => restoringPenIdsRef.current.add(id));

    // We have orphaned pens. We need to restore them!
    // Find first barn to put them under (since it's a section, it needs a parent barn)
    const targetBarn = pens.find(p => p.isGroup || !p.parentId);
    if (!targetBarn) {
      console.warn("Cannot restore orphaned sections: no parent barn exists.");
      return;
    }

    const restorePens = async () => {
      let restoredCount = 0;
      for (const penId of orphanedPenIds) {
        try {
          const penRef = doc(db, 'farms', ownerId as string, 'pens', penId as string);
          await setDoc(penRef, {
            id: penId,
            name: 'قسم مسترجع',
            parentId: targetBarn.id,
            isGroup: false,
            isMain: false,
            createdAt: new Date().toISOString(),
            sortOrder: pens.length + restoredCount
          });
          restoredCount++;
          logActivity('استرجاع قسم', `تم استرجاع قسم مسترجع للحيوانات الضائعة بـ ID: ${penId}`);
        } catch (error) {
          console.error(`Failed to restore pen ${penId}:`, error);
        }
      }
      if (restoredCount > 0) {
        showAlert('success', tr("تم استرجاع الأقسام المفقودة والحيوانات بنجاح!"), tr("تم العثور على حيوانات في أقسام غير موجودة (تم حذفها سابقاً). تم إنشاء قسم \"قسم مسترجع\" لها بنجاح تحت حظيرة ") + targetBarn.name);
      }
    };

    restorePens();
  }, [ownerId, isOwner, pens, rawSheep]);

  // Active animals with no section at all (empty penId) or sitting on a barn instead of inside one
  // of its sections never show in any section list. Owner only: put each in its barn's main
  // section (barn from the pen, else the stored barnId, else the first barn).
  const placingSheepIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!ownerId || !isOwner || pens.length === 0 || rawSheep.length === 0) return;
    const penById = new Map<string, Pen>(pens.map(p => [p.id, p] as [string, Pen]));
    const isBarn = (p?: Pen) => !!p && (p.isGroup || !p.parentId);
    const homeless = rawSheep.filter(s => {
      if (s.exclusionDate || placingSheepIdsRef.current.has(s.id)) return false;
      if (!s.penId) return true;
      if (s.penId.startsWith('mortality') || s.penId.startsWith('sold') || s.penId.startsWith('death')) return false;
      return isBarn(penById.get(s.penId));
    });
    if (homeless.length === 0) return;

    const barns = pens.filter(p => isBarn(p) && !p.isExclusion);
    const sectionOf = (barnId: string) => {
      const kids = pens
        .filter(p => p.parentId === barnId && !p.isExclusion && !p.id.includes('mortality'))
        .sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999));
      // main section first, else the first in the user's order that isn't an isolation pen
      return kids.find(p => p.isMain) || kids.find(p => !p.name.includes('عزل')) || kids[0];
    };
    homeless.forEach(s => placingSheepIdsRef.current.add(s.id));

    (async () => {
      let placed = 0;
      for (const s of homeless) {
        const barnId = (s.penId && isBarn(penById.get(s.penId)) ? s.penId : '') || (s.barnId && penById.has(s.barnId) ? s.barnId : '') || barns[0]?.id;
        const target = barnId ? sectionOf(barnId) : undefined;
        if (!target) continue; // a barn with no sections yet: leave it until one is made
        try {
          await updateDoc(doc(db, 'farms', ownerId as string, 'sheep', s.id), { penId: target.id, barnId });
          placed++;
          logActivity('نقل تلقائي', `الحيوان #${s.serialNumber} ما كان في أي قسم، تم وضعه في ${target.name}`);
        } catch (error) {
          console.error(`Failed to place sheep ${s.id}:`, error);
          placingSheepIdsRef.current.delete(s.id);
        }
      }
      if (placed > 0) showAlert('success', tr("تم ترتيب حيوانات بدون قسم"), tr("{0} حيوان ما كان في أي قسم، تم وضعه في القسم الرئيسي لحظيرته", placed));
    })();
  }, [ownerId, isOwner, pens, rawSheep]);

  // Click outside for custom section & barn & color filter dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sectionFilterRef.current && !sectionFilterRef.current.contains(event.target as Node)) {
        setIsSectionFilterDropdownOpen(false);
      }
      if (barnFilterRef.current && !barnFilterRef.current.contains(event.target as Node)) {
        setIsBarnFilterDropdownOpen(false);
      }
      if (colorFilterRef.current && !colorFilterRef.current.contains(event.target as Node)) {
        setIsColorDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reset sheep filters when section changes
  useEffect(() => {
    setSheepSearchNumber('');
    setSheepSearchType('all');
    setSheepSearchColor('all');
    setSheepSearchAge('all');
    setTempSearchNumber('');
    setTempSearchType('all');
    setTempSearchColor('all');
    setTempSearchAge('all');
    setIsAnimalFilterOpen(false);
  }, [selectedPenId]);

  // Automatic feed deduction at 08:00 Saudi time (same schedule as the server alerts).
  // Each item is deducted inside a transaction that re-reads it, so several open devices (or a
  // stock addition made at the same moment) can't double-deduct or lose an update.
  useEffect(() => {
    if (!ownerId || feedItems.length === 0) return;
    const due = feedItems.filter(item => projectedFeedQuantity(item, Date.now()) < Number(item.quantity || 0));
    due.forEach(item => {
      const ref = doc(db, 'farms', ownerId, 'feed', item.id);
      runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const fresh = { ...snap.data(), id: snap.id } as FeedItem;
        const now = Date.now();
        const qty = Number(fresh.quantity || 0);
        const newQty = projectedFeedQuantity(fresh, now);
        if (!(newQty < qty)) return; // another device already did it
        const logEntry: FeedLogEntry = {
          id: generateId(),
          date: new Date(now).toISOString(),
          amount: qty - newQty,
          type: 'consume',
          isAuto: true,
        };
        tx.update(ref, {
          quantity: newQty,
          lastAutoDeduction: new Date(now).toISOString(),
          logs: [logEntry, ...(fresh.logs || [])].slice(0, 50),
        });
      }).catch(e => console.error(`[Auto-Deduction] ${item.name}:`, e));
    });
  }, [feedItems, ownerId]);

  // A nursing mother stays "أم حضانة" past day 90 until the user weans her; the alerts tab
  // flags it (utils/alertCenter.ts) instead of silently switching her back to empty.


  const handleSaveExpense = async (expense: Expense) => {
    if (!ownerId) {
      showAlert('error', tr("تنبيه"), tr("خطأ: لم يتم العثور على هوية المشروع. يرجى تسجيل الدخول مجدداً."));
      return;
    }
    try {
      await setDoc(doc(db, 'farms', ownerId, 'expenses', expense.id), { ...expense, barnId: expectedBarnId(expense, pens) });
      logActivity('إضافة مصروف', `${expense.title}: ${expense.amount} ريال`);
    } catch (e: any) {
      console.error('Expense Save Error:', e);
      showAlert('error', tr("فشل الحفظ"), tr("حدث خطأ أثناء حفظ المصروف: ") + (e.message || e));
    }
  };

  const handleSaveSale = async (sale: Sale) => {
    if (!ownerId) {
      showAlert('error', tr("تنبيه"), tr("خطأ: لم يتم العثور على هوية المشروع. يرجى تسجيل الدخول مجدداً."));
      return;
    }
    try {
      await setDoc(doc(db, 'farms', ownerId, 'sales', sale.id), { ...sale, barnId: expectedBarnId(sale, pens) });
      logActivity('إضافة مبيعات', `${sale.title}: ${sale.amount} ريال`);
    } catch (e: any) {
      console.error('Sale Save Error:', e);
      showAlert('error', tr("فشل الحفظ"), tr("حدث خطأ أثناء حفظ المبيعات: ") + (e.message || e));
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!ownerId || !can('canDeleteExpenses')) return;
    showConfirm(tr("حذف مصروف"), tr("هل أنت متأكد من حذف هذا المصروف؟"), async () => {
      try {
        await deleteDoc(doc(db, 'farms', ownerId, 'expenses', id));
      } catch (e: any) { console.error('Delete Expense Error:', e); }
    });
  };

  const handleDeleteSale = async (id: string) => {
    if (!ownerId || !can('canDeleteExpenses')) return;
    showConfirm(tr("حذف سجل مبيعات"), tr("هل أنت متأكد من حذف هذا السجل؟"), async () => {
      try {
        await deleteDoc(doc(db, 'farms', ownerId, 'sales', id));
      } catch (e: any) { console.error('Delete Sale Error:', e); }
    });
  };

  const handleSaveDeath = async (death: Death) => {
    if (!ownerId) return;
    try {
      await setDoc(doc(db, 'farms', ownerId, 'deaths', death.id), death);
      // Removed deleteDoc: The sheep should remain in mortality pen instead of being deleted
      logActivity('تسجيل وفاة', `${death.type} - ${death.reason}`);
    } catch (e: any) { console.error('Death Save Error:', e); }
  };

  // --- Feed/Inventory Handlers ---
  const handleUpdateFeed = async (newItems: FeedItem[]) => {
    if (!ownerId) {
      showAlert('error', tr("خطأ في المزامنة"), tr("خطأ: لم يتم اكتشاف هوية المالك لمزامنة المخزون. يرجى إعادة تسجيل الدخول."));
      return;
    }
    try {
      if (newItems.length > feedItems.length) {
        // Item Added
        const addedItem = newItems.find(n => !feedItems.some(f => f.id === n.id));
        if (addedItem) {
          logActivity('إضافة مخزون', `تمت إضافة صنف جديد للمخزون: ${addedItem.name}`);
        }
      } else if (newItems.length < feedItems.length) {
        // Item Deleted
        const deletedItem = feedItems.find(f => !newItems.some(n => n.id === f.id));
        if (deletedItem) {
          await deleteDoc(doc(db, 'farms', ownerId, 'feed', deletedItem.id));
          logActivity('حذف صنف', `تم حذف الصنف: ${deletedItem.name}`);
        }
      } else {
        // Item Updated (Update Consumption / تحديث الاستهلاك)
        let changes: string[] = [];
        let itemName = '';

        for (const n of newItems) {
          const original = feedItems.find(f => f.id === n.id);
          if (original) {
            const itemChanges: string[] = [];

            if (original.name !== n.name) {
              itemChanges.push(`تعديل الاسم من (${original.name}) إلى (${n.name})`);
            }
            if (original.category !== n.category) {
              const oldCat = original.category === 'grain' ? 'حبوب' : 'أعلاف';
              const newCat = n.category === 'grain' ? 'حبوب' : 'أعلاف';
              itemChanges.push(`تعديل التصنيف من (${oldCat}) إلى (${newCat})`);
            }
            if (original.unit !== n.unit) {
              itemChanges.push(`تعديل الوحدة لـ (${n.name}) من (${original.unit}) إلى (${n.unit})`);
            }
            if (original.quantity !== n.quantity) {
              itemChanges.push(`تعديل كمية المخزن لـ (${n.name}) من (${original.quantity}) إلى (${n.quantity})`);
            }
            if (original.consumptionMethod !== n.consumptionMethod) {
              const oldMethod = original.consumptionMethod === 'uniform' ? 'موحد' : 'يومي متفاوت';
              const newMethod = n.consumptionMethod === 'uniform' ? 'موحد' : 'يومي متفاوت';
              itemChanges.push(`تعديل طريقة الاستهلاك لـ (${n.name}) من (${oldMethod}) إلى (${newMethod})`);
            }
            if (original.dailyConsumption !== n.dailyConsumption) {
              itemChanges.push(`تعديل الاستهلاك اليومي الموحد لـ (${n.name}) من (${original.dailyConsumption}) إلى (${n.dailyConsumption})`);
            }

            const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
            const oldVaried = original.variedDailyConsumption || {};
            const newVaried = n.variedDailyConsumption || {};
            days.forEach((dayName, idx) => {
              const oldVal = oldVaried[idx as any] || 0;
              const newVal = newVaried[idx as any] || 0;
              if (oldVal !== newVal) {
                itemChanges.push(`تعديل استهلاك يوم ${dayName} لـ (${n.name}) من (${oldVal}) إلى (${newVal})`);
              }
            });

            if (itemChanges.length > 0) {
              changes.push(...itemChanges);
              itemName = n.name;
            }
          }
        }

        if (changes.length > 0) {
          logActivity('تحديث الاستهلاك', `تم تحديث استهلاك ${itemName}: ${changes.join(' | ')}`);
        }
      }

      // Sync all items to Firestore
      for (const item of newItems) {
        const cleanItem = JSON.parse(JSON.stringify(item));
        await setDoc(doc(db, 'farms', ownerId, 'feed', item.id), cleanItem);
      }
      logActivity('تحديث المخزون', `تم تحديث بيانات الأعلاف والمؤن`);
      // Note: Full local state also gets updated via onSnapshot automatically
    } catch (e: any) {
      console.error('Feed Sync Error:', e);
      showAlert('error', tr("خطأ في المزامنة"), tr("خطأ في مزامنة المخزون: {0}", e.message || e));
    }
  };

  // --- Pen/Group Handlers ---
  const handleSavePen = async (pen: Pen) => {
    if (!ownerId) {
      showAlert('error', tr("خطأ في النظام"), tr("خطأ فني: لم يتم العثور على هوية المشروع (ownerId). يرجى تسجيل الخروج والدخول مرة أخرى ضروري جداً."));
      return;
    }

    let penToSave: any;
    if (!editingPen) {
      let isMainPen = false;
      if (!isAddingGroup && selectedGroupId) {
        const siblings = pens.filter(p => p.parentId === selectedGroupId);
        if (siblings.length === 0) isMainPen = true;
      }
      penToSave = {
        ...pen,
        isGroup: isAddingGroup || false,
        parentId: isAddingGroup ? null : (selectedGroupId || null),
        isMain: isMainPen
      };
    } else {
      penToSave = {
        ...editingPen,
        ...pen
      };
    }

    // Deep sanitize to remove any 'undefined' which Firestore hates
    const cleanPen = JSON.parse(JSON.stringify(penToSave));

    try {
      await setDoc(doc(db, 'farms', ownerId, 'pens', pen.id), cleanPen);

      if (pen.ownerName) {
        await updateDoc(doc(db, 'users', ownerId), { name: pen.ownerName });
      }

      logActivity(editingPen ? 'تعديل قسم/حظيرة' : 'إضافة قسم/حظيرة', `تمت معالجة ${pen.name}`);
      setIsModalOpen(false);
      // alert('تم الحفظ بنجاح في السحابة!');
    } catch (e: any) {
      console.error('Firebase Error:', e);
      showAlert('error', tr("فشل الحفظ"), tr("عذراً، فشل الحفظ في السحابة. \nالسبب: {0}", e.message || e));
    }

    setEditingPen(undefined);
  };

  const handleReorderPens = async (orderedPens: Pen[]) => {
    if (!ownerId) return;
    try {
      // Local optimistic update for instant responsive feel
      setPens(prev => {
        const copy = [...prev];
        orderedPens.forEach((op, index) => {
          const idx = copy.findIndex(p => p.id === op.id);
          if (idx !== -1) {
            copy[idx] = { ...copy[idx], sortOrder: index };
          }
        });
        return copy;
      });

      // Save to Firebase asynchronously
      const promises = orderedPens.map((pen, index) => {
        const penRef = doc(db, 'farms', ownerId, 'pens', pen.id);
        return updateDoc(penRef, { sortOrder: index });
      });
      await Promise.all(promises);
      logActivity('ترتيب الأقسام', 'تم تحديث ترتيب الأقسام بنجاح');
    } catch (e: any) {
      console.error('Failed to save pens order:', e);
      showAlert('error', tr("فشل حفظ الترتيب"), tr("فشل تحديث الترتيب في السحابة: {0}", e.message || e));
    }
  };

  const handleDeletePen = async (id: string, isGroup: boolean) => {
    const requiredPermission = isGroup ? 'canDeleteBarns' : 'canDeletePens';
    if (!ownerId || !can(requiredPermission, id)) return;
    const penToDelete = pens.find(p => p.id === id);

    // Every section below this pen (sections can nest), so nothing is left pointing at a deleted pen.
    const descendants: string[] = [];
    const walk = (parent: string) => pens.filter(p => p.parentId === parent).forEach(p => {
      if (!descendants.includes(p.id) && p.id !== id) { descendants.push(p.id); walk(p.id); }
    });
    walk(id);
    const removedIds = new Set([id, ...descendants]);
    // rawSheep, not the worker-filtered list: animals the worker can't see must not be orphaned either.
    const animalsInside = rawSheep.filter(s => s.penId && removedIds.has(s.penId));

    // Where a deleted section's animals go: the barn's main section, else another section of the barn.
    const barnId = isGroup ? null : penToDelete?.parentId;
    const moveTarget = barnId
      ? (pens.find(p => p.parentId === barnId && p.isMain && !removedIds.has(p.id))
        || pens.find(p => p.parentId === barnId && !removedIds.has(p.id)))
      : undefined;

    if (animalsInside.length > 0 && (isGroup || !moveTarget)) {
      // Deleting used to leave these animals on a dead penId, and the auto-restore then
      // re-created a "recovered section" for them under whichever barn came first.
      showAlert('error', tr('لا يمكن الحذف'), tr('يوجد {0} حيوان داخلها. انقلها أو بعها أولاً ثم احذف.', animalsInside.length));
      return;
    }
    const title = isGroup ? tr('حذف حظيرة') : tr('حذف قسم');
    const msg = isGroup
      ? tr('حذف الحظيرة الرئيسية سيؤدي لحذف جميع الأقسام بداخلها. هل أنت متأكد؟')
      : tr('هل أنت متأكد من حذف هذا القسم؟ سيتم نقل جميع الحيوانات إلى القسم الرئيسي إن وجد.');


    showConfirm(title, msg, async () => {
      try {
        if (moveTarget) {
          for (const s of animalsInside) {
            await updateDoc(doc(db, 'farms', ownerId, 'sheep', s.id), { penId: moveTarget.id });
          }
        }
        // Children first, so a failure part-way never leaves sections without their parent.
        for (const childId of [...descendants].reverse()) {
          await deleteDoc(doc(db, 'farms', ownerId, 'pens', childId));
        }
        await deleteDoc(doc(db, 'farms', ownerId, 'pens', id));
        if (isGroup) logActivity('حذف حظيرة', `تم حذف حظيرة ${penToDelete?.name || ''}`);
        else logActivity('حذف قسم', `تم حذف قسم ${penToDelete?.name || ''}${moveTarget && animalsInside.length ? ` ونقل ${animalsInside.length} حيوان إلى ${moveTarget.name}` : ''}`);
        if (selectedGroupId && removedIds.has(selectedGroupId)) setSelectedGroupId(null);
        if (selectedPenId && removedIds.has(selectedPenId)) setSelectedPenId(null);
      } catch (e) {
        console.error(e);
        showAlert('error', tr('خطأ'), tr('تعذر إكمال الحذف. حاول مرة أخرى.'));
      }
    });
  };

  const openEditModal = (pen: Pen) => {
    setEditingPen(pen);
    // If it has children or parentId is null/undefined, it MIGHT be a group, but let's rely on the explicit format
    // Actually, simpler: check the 'isGroup' flag or if we are at root level editing a barn
    setIsAddingGroup(pen.isGroup === true || !pen.parentId);
    setIsModalOpen(true);
  };

  const openAddBarnModal = () => {
    setIsAddingGroup(true);
    setEditingPen(undefined);
    setIsModalOpen(true);
  };

  const openAddSectionModal = () => {
    setIsAddingGroup(false);
    setEditingPen(undefined);
    setIsModalOpen(true);
  };

  const enterGroup = (id: string) => {
    setSelectedGroupId(id);
    setActiveTab('pens');
    setBarnTab('pens'); // Default to pens tab
  };

  // --- Sheep Handlers ---

  const enterSheepList = (penId: string) => {
    setSelectedPenId(penId);
    setActiveTab('sheepList');
  }

  const handleSaveSheep = async (sheepData: Sheep | Sheep[], expense?: { amount: number, date: string }, opts?: { newbornOf?: Sheep }): Promise<boolean> => {
    if (!ownerId) return false;
    let saved = false;
    const sheepList = Array.isArray(sheepData) ? sheepData : [sheepData];

    try {
      for (const s of sheepList) {
        // Sanitize to remove any 'undefined' which Firestore hates
        const isNew = !editingSheep || (Array.isArray(sheepData) && sheepData.length > 1);
        const cleanSheep = JSON.parse(JSON.stringify({
          ...s,
          barnId: expectedBarnId(s, pens),
          addedBy: isNew ? (currentUser?.name || 'غير معروف') : (s.addedBy || (currentUser?.name || 'غير معروف'))
        }));
        await setDoc(doc(db, 'farms', ownerId, 'sheep', s.id), cleanSheep);
      }

      if (editingSheep && !Array.isArray(sheepData)) {
        const changes: string[] = [];
        const newSheep = sheepData as Sheep;

        if (editingSheep.serialNumber !== newSheep.serialNumber) {
          changes.push(`تعديل الرقم من (#${editingSheep.serialNumber}) إلى (#${newSheep.serialNumber})`);
        }
        if (editingSheep.tagColor !== newSheep.tagColor) {
          const oldColorLabel = colorNames[editingSheep.tagColor || ''] || 'بدون لون';
          const newColorLabel = colorNames[newSheep.tagColor || ''] || 'بدون لون';
          changes.push(`تعديل اللون من (${oldColorLabel}) إلى (${newColorLabel})`);
        }
        if (editingSheep.birthDate !== newSheep.birthDate) {
          changes.push(`تعديل التاريخ من (${editingSheep.birthDate}) إلى (${newSheep.birthDate})`);
        }
        if (editingSheep.type !== newSheep.type) {
          changes.push(`تعديل الصنف من (${editingSheep.type}) إلى (${newSheep.type})`);
        }
        if (editingSheep.gender !== newSheep.gender) {
          const oldGender = editingSheep.gender === 'male' ? 'ذكر' : 'أنثى';
          const newGender = newSheep.gender === 'male' ? 'ذكر' : 'أنثى';
          changes.push(`تعديل الجنس من (${oldGender}) إلى (${newGender})`);
        }
        if (editingSheep.penId !== newSheep.penId) {
          const oldPenName = pens.find(p => p.id === editingSheep.penId)?.name || 'غير معروف';
          const newPenName = pens.find(p => p.id === newSheep.penId)?.name || 'غير معروف';
          changes.push(`نقل من قسم (${oldPenName}) إلى (${newPenName})`);
        }
        if ((editingSheep.fatherId || '') !== (newSheep.fatherId || '')) {
          const oldFather = editingSheep.fatherId ? `#${editingSheep.fatherId}` : 'بدون';
          const newFather = newSheep.fatherId ? `#${newSheep.fatherId}` : 'بدون';
          changes.push(`تعديل رقم الأب من (${oldFather}) إلى (${newFather})`);
        }
        if ((editingSheep.motherId || '') !== (newSheep.motherId || '')) {
          const oldMother = editingSheep.motherId ? `#${editingSheep.motherId}` : 'بدون';
          const newMother = newSheep.motherId ? `#${newSheep.motherId}` : 'بدون';
          changes.push(`تعديل رقم الأم من (${oldMother}) إلى (${newMother})`);
        }
        if ((editingSheep.nickname || '') !== (newSheep.nickname || '')) {
          const oldNickname = editingSheep.nickname || 'بدون لقب';
          const newNickname = newSheep.nickname || 'بدون لقب';
          changes.push(`تعديل اللقب من (${oldNickname}) إلى (${newNickname})`);
        }
        if ((editingSheep.notes || '') !== (newSheep.notes || '')) {
          changes.push('تعديل الملاحظات');
        }

        const detailsText = changes.length > 0 ? `تم تعديل #${newSheep.serialNumber} (${changes.join(' | ')})` : `تم تعديل بيانات #${newSheep.serialNumber}`;
        logActivity('تعديل حيوان', detailsText, newSheep.serialNumber, newSheep.tagColor, changes, [
          ...(changes.length ? [{ title: 'التغييرات', rows: changes.map((c, i) => ({ k: String(i + 1), v: c })) }] : []),
          animalSection('بيانات الرأس بعد التعديل', newSheep),
        ]);
      } else {
        const mother = opts?.newbornOf;
        if (mother) {
          // A newborn: say so, and keep both its details and its mother's.
          for (const kid of sheepList) {
            const sex = kid.gender === 'male' ? 'ذكر' : kid.gender === 'female' ? 'أنثى' : '';
            logActivity('مولود جديد', `مولود جديد #${kid.serialNumber} (${[kid.type, sex].filter(Boolean).join('، ')}) من الأم #${mother.serialNumber}`,
              kid.serialNumber, kid.tagColor, undefined, [animalSection('المولود', kid), animalSection('الأم', mother)]);
          }
        } else if (!Array.isArray(sheepData)) {
          const newSheep = sheepData as Sheep;
          logActivity('إضافة حيوان', `تمت إضافة رأس #${newSheep.serialNumber} (${newSheep.type})`, newSheep.serialNumber, newSheep.tagColor, undefined, [animalSection('بيانات الرأس', newSheep)]);
        } else {
          logActivity('إضافة حيوان', `تمت إضافة ${sheepList.length} رأس`, undefined, undefined, undefined,
            sheepList.slice(0, 10).map((x, i) => animalSection(`رأس ${i + 1}`, x)));
        }
      }
      saved = true;
    } catch (e: any) {
      console.error('Sheep Save Error:', e);
      showAlert('error', tr("فشل الحفظ"), tr("خطأ في حفظ الحيوانات: {0}", e.message || e));
    }
    setEditingSheep(undefined);
    setIsSheepModalOpen(false);
    return saved;
  };

  /** The newborn is saved: now the mother really becomes a nursing mother. */
  const completePendingBirth = async (birth: { mother: Sheep; date: string }, kids: Sheep[]) => {
    if (!ownerId) return;
    const d = new Date(birth.date).toISOString();
    try {
      await updateDoc(doc(db, 'farms', ownerId, 'sheep', birth.mother.id), {
        reproductionStatus: 'mother',
        lactationStartDate: d,
        lastBirthDate: d,
      });
      const kidsText = kids.map(k => `#${k.serialNumber}`).join('، ');
      logActivity('تأكيد ولادة', `تم تسجيل ولادة للحيوان #${birth.mother.serialNumber} (المولود ${kidsText})`, birth.mother.serialNumber, birth.mother.tagColor, undefined, [
        { title: 'الولادة', rows: [{ k: 'تاريخ الولادة', v: new Date(birth.date).toLocaleDateString('en-GB') }, { k: 'عدد المواليد', v: String(kids.length) }] },
        animalSection('الأم', { ...birth.mother, reproductionStatus: 'mother' }),
        ...kids.map((k, i) => animalSection(kids.length > 1 ? `المولود ${i + 1}` : 'المولود', k)),
      ]);
    } catch (e: any) {
      console.error('Birth confirm error:', e);
      showAlert('error', tr("خطأ"), tr("تم حفظ المولود لكن تعذّر تحويل الأم إلى أم مرضعة. أكّد الولادة مرة ثانية."));
    }
  };

  const handleDeleteSheep = async (id: string, skipConfirm: boolean = false) => {
    if (!ownerId || !can('canDeleteAnimals')) return;
    const performDelete = async () => {
      const sheepToDelete = allSheep.find(s => s.id === id);
      try {
        await deleteDoc(doc(db, 'farms', ownerId, 'sheep', id));
        if (sheepToDelete) {
          logActivity('حذف حيوان', `تم حذف #${sheepToDelete.serialNumber} (${sheepToDelete.type})`, sheepToDelete.serialNumber, sheepToDelete.tagColor);
        }
      } catch (e) { console.error(e); }
    };

    if (skipConfirm) {
      performDelete();
    } else {
      showConfirm(tr("حذف حيوان"), tr("هل أنت متأكد من حذف هذا الرأس نهائياً؟"), performDelete);
    }
  };

  // Filled-in fields for the next "add animal" form (set when a birth is confirmed).
  const [newbornPrefill, setNewbornPrefill] = useState<{ motherId?: string; birthDate?: string; type?: string; penId?: string; motherSerial?: string; requiredBirth?: boolean } | undefined>(undefined);
  // A birth waiting for its newborn to be registered: the mother stays pregnant until the kid is saved.
  const [pendingBirth, setPendingBirth] = useState<{ mother: Sheep; date: string } | null>(null);
  // SheepModal calls onClose right after onSave (without waiting); this tells the two apart.
  const newbornSaveStartedRef = useRef(false);

  const openNewSheepModal = (penId?: string) => {
    setNewbornPrefill(undefined);
    setEditingSheep(undefined);
    if (penId) setSelectedPenId(penId);
    setIsSheepModalOpen(true);
  };

  const openEditSheepModal = (sheep: Sheep) => {
    setEditingSheep(sheep);
    setIsSheepModalOpen(true);
  };

  // --- Move Sheep Logic ---
  // When a window was opened from an animal's card, its X brings that card back.
  const [returnToCardId, setReturnToCardId] = useState<string | null>(null);
  const backToCard = () => {
    if (returnToCardId) {
      const s = allSheep.find(x => x.id === returnToCardId);
      if (s) setViewingSheep(s);
    }
    setReturnToCardId(null);
  };

  const openMoveModal = (sheep: Sheep) => {
    setReturnToCardId(null);
    setSelectedSheepForAction(sheep);
    setIsMoveModalOpen(true);
  };

  const handleMoveSheep = async (targetPenId: string, quantity?: number, gender?: 'male' | 'female', reason?: string) => {
    if (!targetPenId || !ownerId) return;

    const isTargetExcl = targetPenId.includes('mortality') || pens.find(p => p.id === targetPenId)?.isExclusion;

    if (isTargetExcl && !can('canAddDeath')) {
      showAlert('error', tr("صلاحية غير متوفرة"), tr("ليس لديك صلاحية للقيام بالاستبعاد."));
      return;
    }

    let finalReason = reason;
    if (isTargetExcl && !finalReason) {
      // Reason should come from MoveSheepModal directly
      finalReason = 'غير محدد';
    }

    try {
      if (bulkMoveFilteredIds && bulkMoveFilteredIds.length > 0) {
        // Bulk move from filter results
        const toMove = allSheep.filter(s => bulkMoveFilteredIds.includes(s.id));
        if (toMove.length === 0) { setBulkMoveFilteredIds(null); return; }
        const sourcePen = pens.find(p => p.id === selectedPenId);
        const sourceName = sourcePen?.name || 'قسم غير معروف';
        const targetPenName = pens.find(p => p.id === targetPenId)?.name || (targetPenId.includes('mortality') ? 'المستبعدة' : 'قسم جديد');
        const isTargetExclusion = targetPenId.includes('mortality');
        const toMoveIds = toMove.map(s => s.id);
        setRawSheep(prev => prev.map(s => {
          if (toMoveIds.includes(s.id)) {
            const moveEntry = { fromPenId: s.penId, toPenId: targetPenId, fromPenName: sourceName, toPenName: targetPenName, movedBy: currentUser?.name || 'غير معروف', date: new Date().toISOString().split('T')[0] };
            return { ...s, penId: targetPenId, notes: finalReason && isTargetExclusion ? finalReason : s.notes, exclusionDate: isTargetExclusion ? new Date().toISOString() : (s.exclusionDate || null), movementHistory: [...(s.movementHistory || []), moveEntry] };
          }
          return s;
        }));
        for (const s of toMove) {
          const moveEntry = { fromPenId: s.penId, toPenId: targetPenId, fromPenName: sourceName, toPenName: targetPenName, movedBy: currentUser?.name || 'غير معروف', date: new Date().toISOString().split('T')[0] };
          await updateDoc(doc(db, 'farms', ownerId, 'sheep', s.id), { penId: targetPenId, notes: finalReason && isTargetExclusion ? finalReason : s.notes, exclusionDate: isTargetExclusion ? new Date().toISOString() : (s.exclusionDate || null), movementHistory: [...(s.movementHistory || []), moveEntry] });
        }
        logActivity(isTargetExclusion ? 'استبعاد حيوان' : 'نقل جماعي', `تم نقل ${toMove.length} رأس من [${sourceName}] إلى [${targetPenName}]${finalReason ? `. السبب: ${finalReason}` : ''}`);
        showAlert('success', tr("تم النقل"), tr("تم نقل {0} رأس بنجاح إلى {1}", toMove.length, targetPenName));
        setBulkMoveFilteredIds(null);
      } else if (batchAction && batchAction.action === 'move') {
        const typeToMove = batchAction.type;
        const candidates = allSheep.filter(s =>
          s.penId === selectedPenId &&
          s.type === typeToMove &&
          (!gender || s.gender === gender)
        );
        const toMove = quantity ? candidates.slice(0, quantity) : candidates;
        if (toMove.length === 0) return;

        const sourcePen = pens.find(p => p.id === selectedPenId);
        const sourceName = sourcePen?.name || 'قسم غير معروف';
        const targetPenName = pens.find(p => p.id === targetPenId)?.name || (targetPenId.includes('mortality') ? 'المستبعدة' : 'قسم جديد');

        const toMoveIds = toMove.map(s => s.id);
        const isTargetExclusion = targetPenId.includes('mortality');

        // Optimistically update rawSheep state in real-time
        setRawSheep(prev => prev.map(s => {
          if (toMoveIds.includes(s.id)) {
            const moveEntry = {
              fromPenId: s.penId,
              toPenId: targetPenId,
              fromPenName: sourceName,
              toPenName: targetPenName,
              movedBy: currentUser?.name || 'غير معروف',
              date: new Date().toISOString().split('T')[0]
            };
            return {
              ...s,
              penId: targetPenId,
              notes: finalReason && isTargetExclusion ? finalReason : s.notes,
              exclusionDate: isTargetExclusion ? new Date().toISOString() : (s.exclusionDate || null),
              movementHistory: [...(s.movementHistory || []), moveEntry]
            };
          }
          return s;
        }));

        for (const s of toMove) {
          const moveEntry = {
            fromPenId: s.penId,
            toPenId: targetPenId,
            fromPenName: sourceName,
            toPenName: targetPenName,
            movedBy: currentUser?.name || 'غير معروف',
            date: new Date().toISOString().split('T')[0]
          };
          const updatedHistory = [...(s.movementHistory || []), moveEntry];

          await updateDoc(doc(db, 'farms', ownerId, 'sheep', s.id), {
            penId: targetPenId,
            notes: finalReason && isTargetExclusion ? finalReason : s.notes,
            exclusionDate: isTargetExclusion ? new Date().toISOString() : (s.exclusionDate || null),
            movementHistory: updatedHistory
          });
        }
        if (targetPenId.includes('mortality')) {
          logActivity('استبعاد حيوان', `تم استبعاد ${toMove.length} رأس من [${sourceName}] إلى [${targetPenName}]. السبب: ${finalReason || 'غير محدد'}`);
          if (finalReason && finalReason.startsWith('بيع - بقيمة')) {
            const saleAmountMatch = finalReason.match(/بيع - بقيمة (\d+(?:\.\d+)?) ريال/);
            if (saleAmountMatch) {
              const price = parseFloat(saleAmountMatch[1]);
              for (const s of toMove) {
                const sale: Sale = {
                  id: generateId(),
                  penId: s.penId,
                  relatedAnimalId: s.serialNumber,
                  title: tr("بيع حيوان #{0}", s.serialNumber),
                  amount: price,
                  buyer: 'غير محدد',
                  date: new Date().toISOString().split('T')[0],
                  createdAt: new Date().toISOString(),
                  category: 'sheep'
                };
                await handleSaveSale(sale);
              }
            }
          }
        } else {
          logActivity('نقل جماعي', `تم نقل ${toMove.length} رأس من [${sourceName}] إلى [${targetPenName}]`);
        }
        setBatchAction(null);
      } else if (selectedSheepForAction) {
        const actualSourcePenId = selectedSheepForAction.penId || selectedPenId;
        const sourcePen = pens.find(p => p.id === actualSourcePenId);
        const sourceName = sourcePen?.name || 'قسم غير معروف';
        const isExcl = targetPenId.includes('mortality') || pens.find(p => p.id === targetPenId)?.isExclusion;
        const targetPenName = pens.find(p => p.id === targetPenId)?.name || (targetPenId.includes('mortality') ? 'المستبعدة' : 'قسم جديد');

        const moveEntry = {
          fromPenId: selectedSheepForAction.penId,
          toPenId: targetPenId,
          fromPenName: sourceName,
          toPenName: targetPenName,
          movedBy: currentUser?.name || 'غير معروف',
          date: new Date().toISOString().split('T')[0]
        };
        const updatedHistory = [...(selectedSheepForAction.movementHistory || []), moveEntry];

        // Optimistically update rawSheep in local state immediately
        const targetId = selectedSheepForAction.id;
        setRawSheep(prev => prev.map(s => {
          if (s.id === targetId) {
            return {
              ...s,
              penId: targetPenId,
              notes: finalReason && targetPenId.includes('mortality') ? finalReason : s.notes,
              exclusionDate: isExcl ? new Date().toISOString() : (s.exclusionDate || null),
              movementHistory: updatedHistory
            };
          }
          return s;
        }));

        await updateDoc(doc(db, 'farms', ownerId, 'sheep', selectedSheepForAction.id), {
          penId: targetPenId,
          notes: finalReason && targetPenId.includes('mortality') ? finalReason : selectedSheepForAction.notes,
          exclusionDate: isExcl ? new Date().toISOString() : (selectedSheepForAction.exclusionDate || null),
          movementHistory: updatedHistory
        });
        if (isExcl) {
          logActivity('استبعاد حيوان', `تم نقل #${selectedSheepForAction.serialNumber} من [${sourceName}] إلى [${targetPenName}]. السبب: ${finalReason || 'غير محدد'}`, selectedSheepForAction.serialNumber, selectedSheepForAction.tagColor);
          if (finalReason && finalReason.startsWith('بيع - بقيمة')) {
            const saleAmountMatch = finalReason.match(/بيع - بقيمة (\d+(?:\.\d+)?) ريال/);
            if (saleAmountMatch) {
              const price = parseFloat(saleAmountMatch[1]);
              const sale: Sale = {
                id: generateId(),
                penId: selectedSheepForAction.penId,
                relatedAnimalId: selectedSheepForAction.serialNumber,
                title: tr("بيع حيوان #{0}", selectedSheepForAction.serialNumber),
                amount: price,
                buyer: 'غير محدد',
                date: new Date().toISOString().split('T')[0],
                createdAt: new Date().toISOString(),
                category: 'sheep'
              };
              await handleSaveSale(sale);
            }
          }
        } else {
          logActivity('نقل حيوان', `تم نقل #${selectedSheepForAction.serialNumber} من [${sourceName}] إلى [${targetPenName}]`, selectedSheepForAction.serialNumber, selectedSheepForAction.tagColor);
        }
        setSelectedSheepForAction(undefined);
      }
    } catch (e) { console.error(e); }

    setIsMoveModalOpen(false);
  };

  // --- Medical Record Logic ---
  const openMedicalModal = (sheep: Sheep, options?: { defaultStatusOnSave?: 'healthy' | 'sick', allowNoName?: boolean, defaultRecordType?: 'vaccine' | 'treatment' | 'checkup' }) => {
    setReturnToCardId(null);
    setSelectedSheepForAction(sheep);
    setMedicalModalOptions(options || {});
    setIsMedicalModalOpen(true);
  };

  const handleAddMedicalRecord = async (record: MedicalRecord) => {
    if (!ownerId) return;
    const now = new Date().toISOString();
    const newRecord = { ...record, createdAt: record.createdAt || now };

    try {
      if (batchAction && batchAction.action === 'vaccinate') {
        const toVaccinate = allSheep.filter(s => s.penId === selectedPenId && s.type === batchAction.type);
        for (const s of toVaccinate) {
          await updateDoc(doc(db, 'farms', ownerId, 'sheep', s.id), {
            medicalRecords: [...(s.medicalRecords || []), newRecord]
          });
        }
        logActivity('تلقيح جماعي', `تم تلقيح ${toVaccinate.length} رأس - ${record.name}`);
        setBatchAction(null);
      } else if (selectedSheepForAction) {
        const updateData: any = {
          medicalRecords: [...(selectedSheepForAction.medicalRecords || []), newRecord]
        };
        if (medicalModalOptions.defaultStatusOnSave) {
          updateData.status = medicalModalOptions.defaultStatusOnSave;
        }
        await updateDoc(doc(db, 'farms', ownerId, 'sheep', selectedSheepForAction.id), updateData);
        const recordTypeLabel = record.type === 'vaccine' ? 'تطعيم' : (record.type === 'treatment' ? 'علاج' : 'فحص');
        logActivity('سجل طبي', `${recordTypeLabel}: ${record.name} (#${selectedSheepForAction.serialNumber})`, selectedSheepForAction.serialNumber, selectedSheepForAction.tagColor);
        // Locally update the selected sheep so the modal reflects the change
        setSelectedSheepForAction({
          ...selectedSheepForAction,
          ...updateData
        });
      }
    } catch (e) { console.error(e); }

    setIsMedicalModalOpen(false);
  };

  // --- Helpers ---
  const getOccupancyColor = (current: number, max: number) => {
    const ratio = current / max;
    if (ratio >= 0.9) return 'bg-red-500';
    if (ratio >= 0.7) return 'bg-yellow-500';
    return 'bg-emerald-500';
  };

  const calculateAgeDisplay = (dateStr: string) => {
    if (!dateStr) return '-';
    const birth = new Date(dateStr);
    const now = new Date();
    let years = now.getFullYear() - birth.getFullYear();
    let months = now.getMonth() - birth.getMonth();
    if (months < 0) { years--; months += 12; }
    if (years > 0) return tr("{0} سنة", years);
    return tr("{0} شهر", months);
  };

  // Local getAnimalAgeLabel removed in favor of utils function


  const hasPendingVaccines = (sheep: Sheep) => {
    const metadata = getAnimalMetadata(sheep.type);
    const vaccines = metadata?.vaccines || [];
    return vaccines.some(v => {
      const record = sheep.medicalRecords?.find(r => r.type === 'vaccine' && r.name === v.name);
      if (record) return false; // Taken

      const dueDate = calculateVaccineDueDate(sheep.birthDate, v.age);
      const today = new Date();
      const diffTime = dueDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      return diffDays <= 7;
    });
  };

  // --- Renderers ---
  // --- Renderers ---



  const renderDeceasedSheepRow = (sheep: Sheep) => {
    // Helper to resolve parent serial
    const getParentSerial = (id: string | undefined) => {
      if (!id) return '-';
      const parent = allSheep.find(s => s.id === id || s.serialNumber === id);
      return parent ? parent.serialNumber : id;
    };

    return (
      <div key={sheep.id} className="bg-white border border-red-100 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between hover:shadow-sm transition gap-4 opacity-75">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm bg-gray-100 text-gray-500">
            <Skull size={20} />
          </div>
          <div>
            <h4 className="font-bold text-gray-800 flex items-center gap-2">
              {sheep.serialNumber}
              <span className="text-xs font-normal text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{tr(sheep.type)}</span>
            </h4>
            <div className="text-xs text-gray-400 mt-1 flex items-center gap-2">
              <span>{calculateAgeDisplay(sheep.birthDate)}</span>
              <span>•</span>
              {sheep.exclusionDate && (
                <>
                  <span className="text-gray-500" dir="ltr">{new Date(sheep.exclusionDate).toLocaleDateString('en-GB')}</span>
                  <span>•</span>
                </>
              )}
              <span className="text-red-400">{sheep.notes}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Dna size={14} className="text-gray-400" />
          <span className="text-xs">{tr("الأم:")} {getParentSerial(sheep.motherId)} {tr("/ الأب:")} {getParentSerial(sheep.fatherId)}</span>
        </div>
        <div className="flex items-center gap-2 border-t md:border-t-0 pt-3 md:pt-0 mt-2 md:mt-0 justify-end">
          <button onClick={() => handleDeleteSheep(sheep.id)} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition" title={tr("حذف نهائي")}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    );
  };

  const handleSellAnimal = async (idOrType: string, reason: string, isBatch: boolean = false, quantity: number = 1, gender?: string) => {
    if (isBatch) {
      if (!selectedGroupId || !quantity || quantity <= 0) return;

      const type = idOrType;
      // Find candidate sheep in the current group
      const candidates = allSheep.filter(s =>
        pens.find(p => p.id === s.penId)?.parentId === selectedGroupId &&
        s.type === type &&
        (!gender || s.gender === gender)
      );

      // Limit by quantity
      const sheepToSell = candidates.slice(0, quantity);

      if (sheepToSell.length === 0) return;

      const title = isBatch ? tr('بيع {0} رأس من {1}', sheepToSell.length, tr(idOrType)) : tr('بيع الحيوان #{0}', idOrType);
      const msg = tr('هل أنت متأكد من إتمام هذه العملية؟ سيتم نقل الحيوان إلى سجل المستبعدة.');

      showConfirm(tr("تأكيد البيع"), msg, async () => {
        const targetMortalityPenId = selectedGroupId ? `mortality:${selectedGroupId} ` : '';
        if (!targetMortalityPenId) return;

        try {
          if (isBatch) {
            for (const s of sheepToSell) {
              await updateDoc(doc(db, 'farms', ownerId, 'sheep', s.id), {
                penId: targetMortalityPenId,
                notes: reason || 'تم البيع',
                exclusionDate: new Date().toISOString()
              });
            }
            logActivity('استبعاد حيوان', `تم بيع واستبعاد ${sheepToSell.length} رأس من نوع (${type}). السبب: ${reason || 'تم البيع'}`);
          } else {
            const sheep = sheepToSell as unknown as Sheep;
            await updateDoc(doc(db, 'farms', ownerId, 'sheep', sheep.id), {
              penId: targetMortalityPenId,
              notes: reason || 'تم البيع',
              exclusionDate: new Date().toISOString()
            });
            logActivity('استبعاد حيوان', `تم بيع واستبعاد #${sheep.serialNumber} (${sheep.type}). السبب: ${reason || 'تم البيع'}`, sheep.serialNumber, sheep.tagColor);
          }

          // Update localized state if needed (optional since Firebase listener will handle it)
          const countsByPen = isBatch
            ? (sheepToSell as Sheep[]).reduce((acc: any, s: any) => { acc[s.penId] = (acc[s.penId] || 0) + 1; return acc; }, {})
            : { [ (sheepToSell as Sheep).penId ]: 1 };

          setPens(pens.map(p => {
             if (countsByPen[p.id]) {
               return { ...p, currentCount: Math.max(0, (p.currentCount || 0) - countsByPen[p.id]) };
             }
             return p;
          }));
        } catch (e) {
          console.error('Error on sale:', e);
        }
      });
    }
  };

  const [viewingSheep, setViewingSheep] = useState<Sheep | undefined>(undefined);
  const [reproductionConfirmState, setReproductionConfirmState] = useState<{
    sheep: Sheep,
    currentStatus: string,
    nextStatus: string,
    expectedDurationDays: number
  } | null>(null);

  useEffect(() => {
    if (reproductionConfirmState) {
      setReproductionDate(new Date().toISOString().split('T')[0]);
    }
  }, [reproductionConfirmState]);

  const renderSheepRow = (sheep: Sheep, showPenName = true) => {
    const pen = pens.find(p => p.id === sheep.penId);
    const shouldShowPen = showPenName && !selectedPenId;
    const isSelected = selectedBulkIds.has(sheep.id);
    const handleCardClick = () => {
      if (isBulkSelectMode) {
        setSelectedBulkIds(prev => {
          const next = new Set(prev);
          if (next.has(sheep.id)) next.delete(sheep.id);
          else next.add(sheep.id);
          return next;
        });
      } else {
        setViewingSheep(sheep);
      }
    };
    const isMale = sheep.gender === 'male';
    const tagColor = sheep.tagColor || (isMale ? '#3B82F6' : '#10B981');
    const pending = hasPendingVaccines(sheep);
    return (
      <div
        key={sheep.id}
        onClick={handleCardClick}
        className={`group relative flex flex-col items-center text-center rounded-2xl px-1.5 pt-2.5 pb-2 border cursor-pointer overflow-hidden transition-all duration-200 ${
          isBulkSelectMode
            ? isSelected
              ? 'bg-brand-50 border-brand-500 ring-2 ring-brand-500/30 dark:bg-orange-400/10 dark:border-orange-500'
              : 'bg-white border-gray-100 opacity-70 dark:bg-slate-900 dark:border-slate-800'
            : 'bg-white border-gray-100 shadow-sm hover:border-brand-200 hover:shadow-md dark:bg-slate-900 dark:border-slate-800 dark:hover:border-slate-700'
        }`}
      >
        {/* The animal's real tag colour, as a thin band */}
        <span className="absolute top-0 inset-x-0 h-1" style={{ backgroundColor: tagColor }} />

        {pending && !isBulkSelectMode && (
          <span className="absolute top-2 start-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-red-500/20" title={tr("تحصين مستحق")} />
        )}
        {isBulkSelectMode && (
          <span className={`absolute top-1.5 end-1.5 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
            isSelected ? 'bg-brand-600 border-brand-600' : 'bg-white border-gray-300 dark:bg-slate-800 dark:border-slate-600'
          }`}>
            {isSelected && <Check size={9} strokeWidth={3} className="text-white" />}
          </span>
        )}

        <span className="font-bold text-lg leading-tight tabular-nums text-gray-900 dark:text-gray-100">{sheep.serialNumber}</span>
        <span className="mt-0.5 text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate max-w-full">
          {tr(sheep.type)} · <span className={isMale ? 'text-sky-600 dark:text-sky-400' : 'text-rose-500 dark:text-rose-400'}>{isMale ? tr("ذكر") : tr("أنثى")}</span>
        </span>
        <span className="text-[10px] text-gray-400 dark:text-slate-500 truncate max-w-full">
          {tr(getAnimalAgeLabel(sheep.birthDate, sheep.type, sheep.gender))}
          {shouldShowPen && pen ? ` · ${pen.name}` : ''}
        </span>
      </div>
    );
  };

  const calculateDetailedAge = (dateStr: string) => {
    if (!dateStr) return '';
    const birth = new Date(dateStr);
    const now = new Date();
    let years = now.getFullYear() - birth.getFullYear();
    let months = now.getMonth() - birth.getMonth();
    let days = now.getDate() - birth.getDate();

    if (days < 0) {
      months--;
      const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years--;
      months += 12;
    }

    const parts = [];
    if (years > 0) parts.push(tr("{0} سنة", years));
    if (months > 0) parts.push(tr("{0} شهر", months));
    if (days > 0) parts.push(tr("{0} يوم", days));

    return parts.length > 0 ? parts.join(tr(' و ')) : tr('اليوم');
  };



  const renderDetailCard = (sheep: Sheep) => {
    const getMotherInfo = () => {
      if (!sheep.motherId) return null;
      const mother = allSheep.find(s => s.id === sheep.motherId || s.serialNumber === sheep.motherId);
      return mother ? { serialNumber: mother.serialNumber, tagColor: mother.tagColor } : { serialNumber: sheep.motherId, tagColor: undefined };
    };

    const isMale = sheep.gender === 'male';
    const tagColor = sheep.tagColor || (isMale ? '#3B82F6' : '#10B981');
    // One look for both status tiles; the tone carries the meaning.
    const statusTile = (tone: 'ok' | 'bad' | 'warn' | 'rose' | 'pink') => {
      const tones = {
        ok: 'text-emerald-700 dark:text-emerald-300 [&_.ic]:bg-emerald-100 [&_.ic]:text-emerald-600 dark:[&_.ic]:bg-emerald-900/40',
        bad: 'text-red-700 dark:text-red-300 [&_.ic]:bg-red-100 [&_.ic]:text-red-600 dark:[&_.ic]:bg-red-900/40',
        warn: 'text-amber-700 dark:text-amber-300 [&_.ic]:bg-amber-100 [&_.ic]:text-amber-600 dark:[&_.ic]:bg-amber-900/40',
        rose: 'text-rose-700 dark:text-rose-300 [&_.ic]:bg-rose-100 [&_.ic]:text-rose-600 dark:[&_.ic]:bg-rose-900/40',
        pink: 'text-pink-700 dark:text-pink-300 [&_.ic]:bg-pink-100 [&_.ic]:text-pink-600 dark:[&_.ic]:bg-pink-900/40',
      };
      return `flex-1 flex items-center gap-2.5 p-2.5 rounded-2xl bg-white border border-gray-100 shadow-sm enabled:hover:shadow-md enabled:hover:border-gray-200 disabled:cursor-default transition text-start dark:bg-slate-800 dark:border-slate-700 ${tones[tone]}`;
    };
    // Status tiles act only for workers allowed to: otherwise they just show the status.
    const canHealthAction = can('canAddMedical', sheep.penId);
    const canReproAction = can('canEditReproduction', sheep.penId);
    const actionBtn = 'relative flex-1 flex flex-col items-center justify-center gap-1.5 h-[4.5rem] rounded-2xl bg-white border border-gray-100 text-gray-700 text-sm font-semibold shadow-sm hover:border-brand-300 hover:text-brand-700 transition dark:bg-slate-800 dark:border-slate-700 dark:text-gray-200 dark:hover:text-orange-300';

    return (
      <div className="bg-paper rounded-sheet w-full max-w-sm mx-auto shadow-2xl overflow-hidden animate-scale-in dark:bg-slate-900">
        {/* Header */}
        <div className="home-hero relative text-white px-5 pt-4 pb-5">
          <span className="absolute top-0 inset-x-0 h-1.5" style={{ backgroundColor: tagColor }} />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-white/60 font-medium">{tr(sheep.type)}</p>
              <h4 className="text-4xl font-bold tabular-nums leading-tight">{sheep.serialNumber}</h4>
            </div>
            <button onClick={() => setViewingSheep(undefined)} className="shrink-0 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 transition">
              <X size={20} />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-white/15">
              {isMale ? tr("ذكر") : tr("أنثى")} · {tr(getAnimalAgeLabel(sheep.birthDate, sheep.type, sheep.gender))}
            </span>
            <span className="text-xs font-medium px-2 py-1 rounded-lg bg-white/10 text-white/80" dir={isEnglish ? 'ltr' : 'rtl'}>{calculateDetailedAge(sheep.birthDate)}</span>
            {(() => {
              const motherInfo = getMotherInfo();
              if (!motherInfo) return null;
              return (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded-lg bg-white/15">
                  {tr("رقم الأم:")}
                  <span className="w-2.5 h-2.5 rounded-full ring-1 ring-white/40" style={{ backgroundColor: motherInfo.tagColor || '#D7CCC8' }} />
                  {motherInfo.serialNumber}
                </span>
              );
            })()}
            {sheep.nickname && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg bg-orange-400/25 text-orange-100">
                <Star size={12} /> {sheep.nickname}
              </span>
            )}
          </div>
        </div>

        <div className="p-4 space-y-3">
          {/* Status */}
          <div className="flex items-stretch gap-2">
            {sheep.status === 'sick' ? (
              <button
                onClick={async () => {
                  showConfirm(tr("تأكيد الشفاء"), tr("هل أنت متأكد من تسجيل الشفاء لهذه الحالة؟"), async () => {
                    try {
                        await updateDoc(doc(db, 'farms', ownerId, 'sheep', sheep.id), { status: 'healthy' });
                        setViewingSheep(undefined);
                    } catch (e) {
                        console.error('Update status error:', e);
                        showAlert('error', tr("خطأ"), tr("حدث خطأ أثناء تحديث الحالة."));
                    }
                  });
                }}
                disabled={!canHealthAction}
                className={statusTile('bad')}
              >
                <span className="ic shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"><Sym name="sick" size={22} /></span>
                <span className="text-sm font-bold">{tr("مريض")}</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setViewingSheep(undefined);
                  openMedicalModal(sheep, { defaultStatusOnSave: 'sick', allowNoName: true, defaultRecordType: 'treatment' });
                }}
                disabled={!canHealthAction}
                className={statusTile('ok')}
              >
                <span className="ic shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"><Sym name="isolation" size={22} /></span>
                <span className="text-sm font-bold">{tr("سليم")}</span>
              </button>
            )}

            {/* Reproduction Status (Females Only) */}
            {sheep.gender === 'female' && (() => {
              const ageLabel = getAnimalAgeLabel(sheep.birthDate, sheep.type, sheep.gender);
              const isBaby = ageLabel === 'طفل' || ageLabel === 'حوار' || ageLabel === 'مخلول' || ageLabel === 'صوص' || ageLabel === 'فرخ' || ageLabel === 'زغلول' || ageLabel === 'صوص البط' || ageLabel === 'فـريخ';
              if (isBaby) return null;

              if (!sheep.reproductionStatus || sheep.reproductionStatus === 'empty') {
                return (
                  <button
                    onClick={() => setReproductionConfirmState({ sheep, currentStatus: 'empty', nextStatus: 'pregnant', expectedDurationDays: 150 })}
                    disabled={!canReproAction}
                    className={statusTile('warn')}
                  >
                    <span className="ic shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"><Sym name="breeding" size={22} /></span>
                    <span className="text-sm font-bold">{tr("غير مضرع")}</span>
                  </button>
                );
              } else if (sheep.reproductionStatus === 'pregnant') {
                const daysPregnant = sheep.pregnancyDate ? Math.max(0, Math.floor((Date.now() - new Date(sheep.pregnancyDate).getTime()) / (1000 * 60 * 60 * 24))) : 0;
                const remainingDays = Math.max(0, 150 - daysPregnant);
                const overdueMs = pregnancyOverdueMs(sheep.pregnancyDate);
                return (
                  <button
                    onClick={() => setReproductionConfirmState({ sheep, currentStatus: 'pregnant', nextStatus: 'mother', expectedDurationDays: 90 })}
                    disabled={!canReproAction}
                    className={statusTile('rose')}
                  >
                    <span className="ic shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"><Sym name="birth" size={22} /></span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{tr("مضرع")}</span>
                      <span className="block text-[11px] opacity-75">{overdueMs > 0 ? tr("(متأخرة {0})", describeSpan(overdueMs)) : <>{tr("(باقي")} {remainingDays} {tr("يوم)")}</>}</span>
                    </span>
                  </button>
                );
              } else {
                let remainingLactation = 90;
                let lactationOverdue = 0;
                if (sheep.lactationStartDate) {
                  const startTime = new Date(sheep.lactationStartDate).getTime();
                  if (!isNaN(startTime)) {
                    const daysLactation = Math.max(0, Math.floor((Date.now() - startTime) / (1000 * 60 * 60 * 24)));
                    remainingLactation = Math.max(0, 90 - daysLactation);
                    lactationOverdue = Math.max(0, daysLactation - 90);
                  }
                }
                return (
                  <button
                    onClick={() => setReproductionConfirmState({ sheep, currentStatus: 'mother', nextStatus: 'empty', expectedDurationDays: 0 })}
                    disabled={!canReproAction}
                    className={statusTile('pink')}
                  >
                    <span className="ic shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"><Sym name="weaning" size={22} /></span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{tr("أم حضانة")}</span>
                      <span className="block text-[11px] opacity-75">{lactationOverdue > 0 ? tr("(انتهت المدة من {0})", describeSpan(Date.now() - new Date(sheep.lactationStartDate!).getTime() - 90 * 86400000)) : <>{tr("(باقي")} {remainingLactation} {tr("يوم)")}</>}</span>
                    </span>
                  </button>
                );
              }
            })()}
          </div>

          {/* Warning if pregnant for > 5 months */}
          {sheep.gender === 'female' && sheep.reproductionStatus === 'pregnant' && sheep.pregnancyDate && (() => {
            const overdue = pregnancyOverdueMs(sheep.pregnancyDate);
            if (overdue > 0) {
              return (
                <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-3 py-2.5 rounded-xl dark:bg-amber-900/20 dark:border-amber-800/40 dark:text-amber-300">
                  <AlertTriangle size={15} className="shrink-0 text-amber-500" />
                  <span>{tr("تجاوزت 5 أشهر حمل بـ {0}، وموعد الولادة فات. تأكد منها.", describeSpan(overdue))}</span>
                </div>
              );
            }
            return null;
          })()}

          {sheep.notes && (
            <div className="text-start bg-white border border-gray-100 rounded-2xl px-3.5 py-3 dark:bg-slate-800 dark:border-slate-700">
              <span className="block text-[11px] font-semibold text-gray-400 mb-1">{tr("الملاحظات")}</span>
              <p className="text-sm text-gray-700 leading-relaxed dark:text-gray-300">{sheep.notes}</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            {can('canAddMedical') && (
              <button onClick={() => { setViewingSheep(undefined); openMedicalModal(sheep); setReturnToCardId(sheep.id); }} className={actionBtn}>
                <Sym name="vaccine" size={22} className="text-brand-600 dark:text-orange-400" />
                {tr("تحصين")}
                {hasPendingVaccines(sheep) && (
                  <span className="absolute top-2 end-2 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white dark:ring-slate-800"></span>
                )}
              </button>
            )}

            {(can('canMoveAnimals', sheep.penId) || can('canAddDeath', sheep.penId)) && (
              <button onClick={() => { setViewingSheep(undefined); openMoveModal(sheep); setReturnToCardId(sheep.id); }} className={actionBtn}>
                <Sym name="move" size={22} className="text-brand-600 dark:text-orange-400" />
                {tr("الاجراءات")}
              </button>
            )}

            {can('canEditAnimals') && (
              <button onClick={() => { setViewingSheep(undefined); openEditSheepModal(sheep); }} className={actionBtn}>
                <Edit size={20} className="text-brand-600 dark:text-orange-400" />
                {tr("تعديل")}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // --- Logic for Views ---


  // Unified Display Logic: If selectedGroupId exists, show children. If NOT, show Root Groups/Pens.
  // Filter pens for workers
  const visiblePens = pens.filter(p => {
    if (isOwner) return true;
    if (!currentUser?.accessiblePens || currentUser.accessiblePens.length === 0) return false;

    // Worker can see a pen if it's in their accessiblePens list OR if its parent is in the list
    if (currentUser.accessiblePens.includes(p.id)) return true;

    let currentPen: Pen | undefined = p;
    while (currentPen?.parentId) {
        if (currentUser.accessiblePens.includes(currentPen.parentId)) return true;
        currentPen = pens.find(x => x.id === currentPen?.parentId);
    }
    return false;
  });

  const displayedPens = selectedGroupId
    ? visiblePens.filter(p => p.parentId === selectedGroupId)
    : visiblePens.filter(p => p.isGroup || !p.parentId); // Show groups AND orphan pens at root level

  const selectedGroup = pens.find(p => p.id === selectedGroupId);

  // Derived state for owner name
  const activeOwnerName = selectedGroup?.ownerName || ownerName;

  // Handler for saving owner name
  const handleSaveOwnerName = (newName: string) => {
    if (selectedGroup) {
      const updatedPens = pens.map(p => p.id === selectedGroup.id ? { ...p, ownerName: newName } : p);
      setPens(updatedPens);
    } else {
      setOwnerName(newName);
    }
    setIsEditingOwner(false);
  };
  const selectedPen = pens.find(p => p.id === selectedPenId);
  const isAnimalSearchActive = React.useMemo(() => {
    return (
      sheepSearchNumber !== '' ||
      sheepSearchType !== 'all' ||
      sheepSearchColor !== 'all' ||
      sheepSearchAge !== 'all' ||
      sheepSearchGender !== 'all'
    );
  }, [sheepSearchNumber, sheepSearchType, sheepSearchColor, sheepSearchAge, sheepSearchGender]);
  const displayedSheep = (selectedPenId
    ? allSheep.filter(s => s.penId === selectedPenId)
    : selectedGroupId
      ? allSheep.filter(s => pens.find(p => p.id === s.penId)?.parentId === selectedGroupId)
      : [])
    .sort((a, b) => {
      // Primary: Tag Color (Alphabetical)
      const colorA = a.tagColor || '';
      const colorB = b.tagColor || '';
      if (colorA < colorB) return -1;
      if (colorA > colorB) return 1;

      // Secondary: Serial Number (Numeric)
      const numA = parseInt((a.serialNumber || '').replace(/\D/g, '')) || 0;
      const numB = parseInt((b.serialNumber || '').replace(/\D/g, '')) || 0;
      return numA - numB;
    });

  const filteredSheepList = React.useMemo(() => {
    return displayedSheep.filter(s => {
      // 1. Filter by animal number
      if (sheepSearchNumber && !s.serialNumber.toLowerCase().includes(sheepSearchNumber.toLowerCase())) {
        return false;
      }
      // 2. Filter by type
      if (sheepSearchType !== 'all' && s.type !== sheepSearchType) {
        return false;
      }
      // 3. Filter by color
      if (sheepSearchColor !== 'all') {
        const sColor = s.tagColor || 'none';
        if (sColor !== sheepSearchColor) return false;
      }
      // 4. Filter by age
      if (sheepSearchAge !== 'all') {
        const sAge = getAnimalAgeLabel(s.birthDate, s.type, s.gender);
        if (sAge !== sheepSearchAge) return false;
      }
      // 5. Filter by gender
      if (sheepSearchGender !== 'all' && s.gender !== sheepSearchGender) {
        return false;
      }
      return true;
    });
  }, [displayedSheep, sheepSearchNumber, sheepSearchType, sheepSearchColor, sheepSearchAge, sheepSearchGender]);
  const selectedFilteredSheep = filteredSheepList.filter(s => selectedBulkIds.has(s.id));

  // Mortality & Available Pens
  const mortalityPenId = selectedGroupId ? `mortality:${selectedGroupId} ` : '';
  // Relaxed filter to catch any whitespace variations or format mismatches
  const deceasedSheep = selectedGroupId ? allSheep.filter(s => s.penId.startsWith('mortality:') && s.penId.includes(selectedGroupId)) : [];

  // "نقل رأس" gives the sections, "القيام بالاستبعاد" gives the excluded list: each works without the other.
  const canMoveHere = can('canMoveAnimals');
  const canExcludeHere = can('canAddDeath');
  const canActOnAnimal = canMoveHere || canExcludeHere;
  const availablePensForMove = selectedGroupId ? [
    ...pens.filter(p => canMoveHere && p.parentId === selectedGroupId && p.id !== selectedPenId && !p.isGroup)
         .map(p => ({
            ...p,
            currentCount: allSheep.filter(s => s.penId === p.id).length
         })),
    {
      id: mortalityPenId,
      name: 'المستبعدة',
      capacity: 9999,
      currentCount: deceasedSheep.length,
      isMain: false,
      parentId: selectedGroupId
    } as Pen
  ].filter(p => canExcludeHere || p.id !== mortalityPenId) : [];

  // Filter global sheep list for the current barn (for vaccines view)
  // We assume sheep belong to sub-pens of the barn.
  const barnSheep = selectedGroupId
    ? allSheep.filter(s => pens.find(p => p.id === s.penId)?.parentId === selectedGroupId)
    : [];

  const currentMetadata = getAnimalMetadata(selectedGroup?.animalType || 'sheep');

  // Alerts tab: everything needing attention in this barn, by level (عاجل / مهم / للعلم)
  const canSeeAlerts = !!selectedGroupId && can('canViewAlerts');
  const canArchiveAlerts = canSeeAlerts && can('canArchiveAlerts');
  const barnAlerts = React.useMemo(
    () => canSeeAlerts ? buildAlertCenter({ barnId: selectedGroupId, pens, sheep: allSheep, feed: can('canViewFeed') ? feedItems : [] }) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canSeeAlerts, selectedGroupId, pens, allSheep, feedItems, currentUser]
  );

  // Archived alerts for this barn (farms/{farm}/alertArchive/{barnId}), shared by the whole farm.
  const [alertArchive, setAlertArchive] = useState<AlertArchive>({});
  useEffect(() => {
    setAlertArchive({});
    if (!ownerId || !canSeeAlerts || !selectedGroupId) return;
    return onSnapshot(
      doc(db, 'farms', ownerId, 'alertArchive', selectedGroupId),
      snap => setAlertArchive((snap.data()?.entries as AlertArchive) || {}),
      err => console.warn('alert archive:', err.code)
    );
  }, [ownerId, canSeeAlerts, selectedGroupId]);

  const activeAlerts = React.useMemo(() => splitArchived(barnAlerts, alertArchive).active, [barnAlerts, alertArchive]);
  const urgentAlertCount = activeAlerts.filter(a => a.level === 'urgent').length;

  const archiveRef = (barnId: string) => doc(db, 'farms', ownerId as string, 'alertArchive', barnId);
  const handleArchiveAlert = (alert: CenterAlert) => {
    if (!ownerId || !selectedGroupId) return;
    const barnId = selectedGroupId;
    showConfirm(
      tr("أرشفة التنبيه؟"),
      tr("بيختفي «{0}» من التنبيهات لكل من يشوفها. يرجع لحاله إذا ساء الوضع، وتقدر ترجعه من «المؤرشفة».", tr(alert.title)),
      async () => {
        const key = archiveKey(alert);
        const prev = alertArchive[key]?.animals || [];
        try {
          await setDoc(archiveRef(barnId), { entries: { [key]: {
            animals: Array.from(new Set([...prev, ...alert.animals.map(a => a.id)])),
            at: new Date().toISOString(),
            by: currentUser?.name || '',
          } } }, { merge: true });
          logActivity('أرشفة تنبيه', `${alert.title}${alert.subject ? ` — ${alert.subject}` : ''}${alert.animals.length ? ` (${alert.animals.map(a => '#' + a.serial).join('، ')})` : ''}`);
        } catch (e) {
          console.error(e);
          showAlert('error', tr("خطأ"), tr("تعذّرت الأرشفة، تأكد من الصلاحيات."));
        }
      }
    );
  };
  // Tapping an animal in an alert opens the screen that deals with that alert.
  const openAnimalFromAlert = (id: string, alert: CenterAlert) => {
    const s = allSheep.find(x => x.id === id);
    if (!s) return;
    if (alert.kind === 'vaccine' && can('canAddMedical', s.penId)) openMedicalModal(s); // opens on the due vaccines
    else if ((alert.kind === 'sick' || alert.kind === 'treatment') && can('canAddMedical', s.penId)) openMedicalModal(s, { defaultRecordType: 'treatment' });
    else if (alert.kind === 'data' && can('canEditAnimals', s.penId)) openEditSheepModal(s);
    else setViewingSheep(s); // animal card: pregnancy / nursing status, move, history
  };
  const handleRestoreAlert = async (alert: CenterAlert) => {
    if (!ownerId || !selectedGroupId) return;
    const key = archiveKey(alert);
    const left = (alertArchive[key]?.animals || []).filter(id => !alert.animals.some(a => a.id === id));
    try {
      await updateDoc(archiveRef(selectedGroupId), new FieldPath('entries', key), left.length ? { ...alertArchive[key], animals: left } : deleteField());
      logActivity('إرجاع تنبيه', alert.title);
    } catch (e) {
      console.error(e);
      showAlert('error', tr("خطأ"), tr("تعذّر الإرجاع، تأكد من الصلاحيات."));
    }
  };

  // When an archived problem is over (alert gone, or its animals left it), drop it from the archive
  // so the next occurrence shows again. Waits for the data to settle after opening the barn.
  const archiveCleanupRef = useRef({ barnAlerts, alertArchive });
  archiveCleanupRef.current = { barnAlerts, alertArchive };
  useEffect(() => {
    // Needs the full picture: someone who can't see stock would wrongly clear archived stock alerts.
    if (!ownerId || !canArchiveAlerts || !can('canViewFeed') || !selectedGroupId || allSheep.length === 0) return;
    if (Object.keys(alertArchive).length === 0) return;
    const barnId = selectedGroupId;
    const t = setTimeout(() => {
      const { barnAlerts: cur, alertArchive: arch } = archiveCleanupRef.current;
      const { remove, shrink } = staleArchive(cur, arch);
      if (!remove.length && !Object.keys(shrink).length) return;
      const args: unknown[] = [];
      remove.forEach(k => args.push(new FieldPath('entries', k), deleteField()));
      Object.entries(shrink).forEach(([k, ids]) => args.push(new FieldPath('entries', k), { ...arch[k], animals: ids }));
      // updateDoc(ref, field, value, ...moreFieldsAndValues)
      (updateDoc as any)(archiveRef(barnId), ...args).catch((e: any) => console.warn('archive cleanup:', e?.code));
    }, 8000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, canArchiveAlerts, selectedGroupId, barnAlerts, alertArchive]);

  // --- Renderers ---
  const renderPenCard = (pen: Pen) => {
    const penSheep = allSheep.filter(s => s.penId === pen.id);
    const maleCount = penSheep.filter(s => s.gender === 'male').length;
    const femaleCount = penSheep.filter(s => s.gender === 'female').length;

    // Chart Configuration
    const radius = 35;
    const strokeWidth = 10;
    const circumference = 2 * Math.PI * radius;
    const center = 50;

    const malePercent = penSheep.length ? maleCount / penSheep.length : 0;
    const femalePercent = penSheep.length ? femaleCount / penSheep.length : 0;
    const maleStroke = malePercent * circumference;
    const femaleStroke = femalePercent * circumference;
    const femaleOffset = -maleStroke;

    const getTextPos = (angleDeg: number, r: number = 35) => {
      const rad = (angleDeg - 90) * (Math.PI / 180);
      return {
        x: center + r * Math.cos(rad),
        y: center + r * Math.sin(rad)
      };
    };

    const maleAngle = malePercent * 360;
    const femaleAngle = femalePercent * 360;
    const malePos = getTextPos(maleAngle / 2);
    const femalePos = getTextPos(maleAngle + femaleAngle / 2);

    return (
      <div
        key={pen.id}
        onClick={() => pen.isGroup ? enterGroup(pen.id) : enterSheepList(pen.id)}
        className="flex-none w-[48%] md:w-[280px] snap-center flex flex-col bg-paper rounded-sheet p-5 shadow-sm border border-gray-100/50 transition-all duration-500 relative cursor-pointer hover:shadow-xl hover:border-brand-500/20 group hover-glow dark:bg-slate-900 dark:border-slate-800"
      >
        <div className="flex justify-between items-start mb-2">
          <h3 className="font-black text-lg text-brand-900 dark:text-gray-200 group-hover:text-brand-500 transition-colors line-clamp-1 w-full text-center">
            {pen.name}
          </h3>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center my-4">
          <div className="relative w-32 h-32 premium-shadow rounded-full">
            <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
              <circle cx="50" cy="50" r={radius} fill="none" stroke="#f3f4f6" strokeWidth={strokeWidth} className="dark:stroke-slate-800" />
              {maleCount > 0 && (
                <circle
                  cx="50" cy="50" r={radius} fill="none"
                  stroke="#3b82f6" strokeWidth={strokeWidth}
                  strokeDasharray={`${maleStroke} ${circumference}`}
                  strokeLinecap="round"
                />
              )}
              {femaleCount > 0 && (
                <circle
                  cx="50" cy="50" r={radius} fill="none"
                  stroke="#10b981" strokeWidth={strokeWidth}
                  strokeDasharray={`${femaleStroke} ${circumference}`}
                  strokeDashoffset={femaleOffset}
                  strokeLinecap="round"
                />
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-3xl font-black text-brand-900 dark:text-gray-100">{penSheep.length}</span>
              <span className="text-xs text-gray-400 font-bold mt-1 uppercase">{tr("رأس")}</span>
            </div>

            {maleCount > 0 && (
              <div
                className="absolute w-7 h-7 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-black shadow-md border-2 border-white dark:bg-blue-900 dark:text-blue-200 dark:border-slate-800"
                style={{ left: `${malePos.x}%`, top: `${malePos.y}%`, transform: 'translate(-50%, -50%)' }}
              >
                {maleCount}
              </div>
            )}
            {femaleCount > 0 && (
              <div
                className="absolute w-7 h-7 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center text-xs font-black shadow-md border-2 border-white dark:bg-emerald-900 dark:text-emerald-200 dark:border-slate-800"
                style={{ left: `${femalePos.x}%`, top: `${femalePos.y}%`, transform: 'translate(-50%, -50%)' }}
              >
                {femaleCount}
              </div>
            )}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-center gap-2 w-full">
          <button
            onClick={(e) => { e.stopPropagation(); pen.isGroup ? enterGroup(pen.id) : enterSheepList(pen.id); }}
            className="flex-1 bg-brand-900 text-white h-10 rounded-2xl text-xs font-black hover:bg-brand-700 transition flex items-center justify-center gap-2 shadow-lg dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <Eye size={16} />
            <span>{tr("عرض")}</span>
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); openEditModal(pen); }}
            className="w-10 h-10 flex items-center justify-center rounded-2xl bg-gray-50 text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition border border-gray-100 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-400"
          >
            <Edit size={16} />
          </button>

          {isOwner && (
            <button
              onClick={(e) => { e.stopPropagation(); handleDeletePen(pen.id, pen.isGroup || false); }}
              className="w-10 h-10 flex items-center justify-center rounded-2xl bg-gray-50 text-gray-400 hover:text-red-600 hover:bg-red-50 transition border border-gray-100 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-400"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    );
  };

  // === AUTH GUARD ===
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-slate-950">
        <div className="spinner" role="status" aria-label="Loading" />
      </div>
    );
  }
  if (!currentUser) {
    if (publicScreen === 'intro') {
      return (
        <LandingPage
          onLogin={() => leaveIntro('login')}
          onRegister={() => leaveIntro('register')}
        />
      );
    }
    return (
      <AuthScreen
        key={publicScreen}
        initialMode={publicScreen === 'register' ? 'register' : 'login'}
        onLogin={handleLogin}
        onRegisterOwner={handleRegisterOwner}
        onSendPasswordReset={handleSendPasswordReset}
        onShowIntro={() => { setPublicScreen('intro'); window.scrollTo(0, 0); }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans text-gray-800 bg-paper transition-colors duration-300 dark:bg-slate-950 dark:text-gray-100" dir={appLanguage === 'ar' ? 'rtl' : 'ltr'}>
      {/* Persistent Logout & Settings Buttons */}
      {activeTab === 'dashboard' && (
        <div className="fixed top-6 end-6 start-6 z-[100] pointer-events-none flex justify-between items-center" dir={isEnglish ? 'ltr' : 'rtl'}>
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              onClick={handleLogout}
              className="text-gray-400 hover:text-red-500 transition-all duration-300 bg-white p-3.5 rounded-2xl shadow-lg border border-white/20 hover:shadow-xl active:scale-90 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300"
              title={t.logout}
            >
              <LogOut size={22} />
            </button>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="text-gray-400 hover:text-brand-500 transition-all duration-300 bg-white p-3.5 rounded-2xl shadow-lg border border-white/20 hover:shadow-xl active:scale-90 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300"
              title={t.settings}
            >
              <Settings size={22} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      )}

      {/* Global Header - Simplified/Restored */}
      {/* Hide Header on Dashboard AND Root Pens View (My Barns List) */}
      {activeTab !== 'dashboard' && !(activeTab === 'pens' && !selectedGroupId) && !(activeTab === 'pens' && selectedGroupId && barnTab !== 'pens') && (
        <div className="bg-paper/80 backdrop-blur-xl p-4 shadow-sm border-b border-paper-edge/60 sticky top-safe z-30 mb-0 animate-fade-in-down dark:bg-slate-950/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {activeTab === 'pens' && selectedGroupId ? (
                <button
                  onClick={() => {
                    if (selectedPenId) { setSelectedPenId(null); setSectionSearchQuery(''); }
                    else { setSelectedGroupId(null); }
                  }}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-white border border-gray-200 hover:border-brand-500 text-gray-600 transition dark:bg-slate-900 dark:border-slate-700 dark:text-gray-300"
                >
                  <ArrowRight size={20} className="rtl:rotate-180" />
                </button>
              ) : null}

              {selectedGroup ? (
                <div className="flex flex-col font-sans min-w-0">
                  {selectedPen ? (
                    <div className="flex items-center gap-2">
                      <h1 className="text-sm sm:text-base font-black text-brand-900 dark:text-gray-100 leading-tight">
                        {selectedPen.name}
                      </h1>
                      <span className="bg-brand-500/10 text-brand-500 text-[11px] sm:text-xs font-black px-1.5 py-0.5 rounded-lg dark:bg-orange-500/10 dark:text-orange-400">
                        {displayedSheep.length} {tr("رأس")}
                      </span>
                    </div>
                  ) : (
                    <>
                      <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100 leading-tight truncate">
                        {selectedGroup.name}
                      </h1>
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-0.5">
                        {tr("عدد الأقسام:")} {pens.filter(p => p.parentId === selectedGroupId).length}
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <h1 className="text-xl font-bold text-brand-900 flex items-center gap-3 dark:text-gray-100">
                  {t.myBarns}
                </h1>
              )}
            </div>

            {/* Global Header Actions (Moved from inner header) */}
            <div className="flex items-center gap-2 shrink-0">
              {activeTab === 'pens' && selectedGroupId && (
                <>
                  {selectedPen && (
                    <>
                      {/* Edit Section Button */}
                      {can('canEditPens') && (
                        <button
                          onClick={() => { setEditingPen(selectedPen); setIsAddingGroup(false); setIsModalOpen(true); }}
                          className="flex items-center gap-1.5 px-3 h-9 bg-white text-gray-700 rounded-xl text-sm font-semibold border border-gray-200 hover:border-brand-500 hover:text-brand-600 transition dark:bg-slate-900 dark:border-slate-700 dark:text-gray-200 whitespace-nowrap"
                          title={tr("تعديل القسم")}
                        >
                          <Edit size={12} /> {tr("تعديل")}
                        </button>
                      )}
                      {/* Delete Section Button */}
                      {can('canDeletePens', selectedPen.id) && (
                        <button
                          onClick={() => handleDeletePen(selectedPen.id, false)}
                          className="flex items-center justify-center w-9 h-9 bg-white text-red-500 rounded-xl border border-gray-200 hover:bg-red-50 hover:border-red-200 transition dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-red-950/30"
                          title={tr("حذف القسم")}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </>
                  )}
                  {can('canAddPens') && !selectedPenId && <button onClick={openAddSectionModal} className="flex items-center gap-1 px-3 h-9 bg-white text-brand-700 rounded-xl text-sm font-semibold border border-gray-200 hover:border-brand-500 transition dark:bg-slate-900 dark:border-slate-700 dark:text-orange-300 whitespace-nowrap"><Plus size={15} strokeWidth={2.5} /> {tr("قسم")}</button>}
                  {can('canAddAnimals') && !selectedPenId && <button onClick={() => openNewSheepModal(undefined)} className="flex items-center gap-1 px-3 h-9 bg-brand-600 text-white rounded-xl text-sm font-semibold shadow-brand hover:bg-brand-700 transition dark:bg-orange-500 dark:text-slate-950 whitespace-nowrap"><Sym name="add-sheep" size={18} /> {t.head}</button>}
                  {!selectedPenId && can('canUseChat') && (
                    <button
                      onClick={() => setIsChatOpen(true)}
                      className="relative flex items-center justify-center w-9 h-9 bg-white text-gray-600 rounded-xl border border-gray-200 hover:border-brand-500 hover:text-brand-600 transition dark:bg-slate-900 dark:border-slate-700 dark:text-gray-300"
                      title={tr("رسايل")}
                    >
                      <Sym name="chat" size={20} />
                      {unreadChatCount > 0 && (
                        <span className="absolute -top-1 -start-1 flex h-4 w-4">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 text-white text-[11px] items-center justify-center font-bold">
                            {unreadChatCount > 9 ? '9+' : unreadChatCount}
                          </span>
                        </span>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto pb-24 relative premium-gradient">
        <div className="max-w-7xl mx-auto w-full h-full flex flex-col">
        {/* Dashboard View */}
        {activeTab === 'dashboard' && (
          <div className="p-4 md:p-8 animate-fade-in">
             <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 dark:bg-slate-900 dark:border-slate-800">
               <h2 className="text-2xl font-bold mb-4">{t.farmSummary}</h2>
               {/* Dashboard content was implied but activeTab dashboard logic is minimal here */}
               <p className="text-gray-500">{tr("نظرة عامة على المزرعة...")}</p>
             </div>
          </div>
        )}

        {/* Pens / Barns View */}
        {activeTab === 'pens' && (
          <div className="p-4 md:p-8 space-y-6 animate-fade-in h-fit min-h-full flex flex-col">
            {!selectedGroupId ? (
              /* Root View (Barns List) */
              <div className="flex-1 flex flex-col min-h-0">
                <header className="flex items-start justify-between gap-3 mb-5 animate-slide-up" dir={isEnglish ? 'ltr' : 'rtl'}>
                  <div className="min-w-0">
                    <p className="text-sm text-gray-500 dark:text-gray-400 font-medium truncate">{tr("أهلاً")} {currentUser?.name || ''}</p>
                    <h2 className="mt-0.5 text-3xl font-bold text-gray-900 dark:text-gray-100">{t.myBarns}</h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setIsSettingsOpen(true)}
                      className="w-11 h-11 rounded-2xl bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-600 hover:border-brand-400 hover:text-brand-600 transition dark:bg-slate-900 dark:border-slate-800 dark:text-gray-300"
                      title={t.settings}
                    >
                      <Settings size={20} />
                    </button>
                    <button
                      onClick={handleLogout}
                      className="w-11 h-11 rounded-2xl bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-600 hover:border-red-300 hover:text-red-500 transition dark:bg-slate-900 dark:border-slate-800 dark:text-gray-300"
                      title={t.logout}
                    >
                      <LogOut size={20} />
                    </button>
                  </div>
                </header>

                 {/* Section Filtering & Custom Reordering Controls (Root View) */}
                 <div className="flex items-center justify-between mb-4 gap-2" dir={isEnglish ? 'ltr' : 'rtl'}>
                   {/* Search/Filter Barns Dropdown */}
                   <div className="relative flex-1" ref={barnFilterRef}>
                     <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none z-10" />
                     <button
                       type="button"
                       onClick={() => setIsBarnFilterDropdownOpen(!isBarnFilterDropdownOpen)}
                       className="w-full ps-9 pe-4 h-11 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl text-sm font-semibold outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 shadow-sm flex items-center justify-between text-start cursor-pointer text-gray-700 dark:text-gray-200"
                     >
                       <span>{barnSearchQuery || tr("كل الحظائر")}</span>
                       <div className="text-gray-400 w-3 h-3 flex items-center justify-center text-xs">
                         ▼
                       </div>
                     </button>

                     {isBarnFilterDropdownOpen && (
                       <div className="absolute top-full start-0 end-0 mt-1.5 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl shadow-2xl z-50 max-h-48 overflow-y-auto custom-scrollbar animate-scale-in">
                         <div className="p-2 space-y-1">
                           <button
                             type="button"
                             onClick={() => {
                               setBarnSearchQuery('');
                               setIsBarnFilterDropdownOpen(false);
                             }}
                             className={`w-full text-start px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                               barnSearchQuery === ''
                                 ? 'bg-brand-500 text-white shadow-md'
                                 : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                             }`}
                           >
                             {tr("كل الحظائر")}
                           </button>
                           {displayedPens.map((p) => (
                             <button
                               key={p.id}
                               type="button"
                               onClick={() => {
                                 setBarnSearchQuery(p.name);
                                 setIsBarnFilterDropdownOpen(false);
                               }}
                               className={`w-full text-start px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                                 barnSearchQuery === p.name
                                   ? 'bg-brand-500 text-white shadow-md'
                                   : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800'
                               }`}
                             >
                               {p.name}
                             </button>
                           ))}
                         </div>
                       </div>
                     )}
                   </div>

                   {/* Reorder Button */}
                   {can('canReorderPens') && (
                     <button
                       onClick={() => setIsReorderPensOpen(true)}
                       className="flex items-center gap-1.5 px-3.5 h-11 bg-white text-brand-700 rounded-2xl text-sm font-semibold border border-gray-200 hover:border-brand-500 hover:text-brand-600 transition-all dark:bg-slate-900 dark:border-slate-800 dark:text-orange-400 whitespace-nowrap shadow-sm"
                       title={tr("إعادة ترتيب الحظائر")}
                     >
                       <ArrowUpDown size={15} />
                       <span>{tr("ترتيب الحظائر")}</span>
                     </button>
                   )}
                 </div>

                  <div className="flex-1">
                   <div className="stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-8">
                     {(() => {
                       const filteredBarns = displayedPens
                         .filter(pen => pen.name.toLowerCase().includes(barnSearchQuery.toLowerCase()))
                         .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
                       return filteredBarns.map((pen) => {
                         const sectionsCount = pens.filter(p => p.parentId === pen.id && !p.isExclusion).length;
                         return (
                           <div key={pen.id} className="hover-glow transition-all">
                              <SwipeableBarnCard onEdit={() => openEditModal(pen)} canEdit={can('canEditBarns')} canDelete={can('canDeleteBarns')}
                               name={pen.name}
                               sectionsCount={sectionsCount}
                               onClick={() => enterGroup(pen.id)}
                               onDelete={() => handleDeletePen(pen.id, true)}
                             />
                           </div>
                         );
                       });
                     })()}
                   </div>
                 </div>

                {/* Square FAB for Add Barn - Restricted to Owners/Permission */}
                {can('canAddBarns') && (
                  <div className="fixed bottom-safe-6 end-5 md:end-12 z-[100] pointer-events-none">
                    <button
                      onClick={openAddBarnModal}
                      className="pointer-events-auto h-14 ps-5 pe-6 gap-2 bg-brand-600 text-white rounded-2xl shadow-brand flex items-center justify-center font-bold hover:bg-brand-700 transition-all dark:bg-orange-500 dark:text-slate-950"
                      title={t.addBarn}
                    >
                      <Sym name="add-barn" size={26} />
                      <span>{t.addBarn}</span>
                    </button>
                  </div>
                )}

                <p className="text-center text-xs text-gray-400 dark:text-slate-600 font-medium pb-24">{tr("من تطوير JokeR_β")}</p>
              </div>
            ) : (
              /* Inside Barn View */
              <div className="flex-1 flex flex-col min-h-0 relative">
                {barnTab === 'pens' && (
                  <div className="flex-1 flex flex-col overflow-hidden animate-fade-in">
                    <div className="flex-1 overflow-y-auto pb-40 pt-4">
                      {/* Barn box: every section in a row you swipe sideways, then reorder / filter */}
                      {!selectedPenId && selectedGroupId && (
                        <section className="home-hero relative overflow-hidden rounded-sheet text-white mx-4 md:mx-8 mb-4 shadow-lg animate-slide-up" dir={isEnglish ? 'ltr' : 'rtl'}>
                          <div className="home-hero-glow" aria-hidden="true" />
                          <div className="relative flex items-center justify-between px-4 pt-4">
                            <h3 className="text-sm font-bold text-white/90 flex items-center gap-1.5">
                              <Warehouse size={16} className="text-orange-200" />
                              {t.sections}
                            </h3>
                            <span className="text-xs text-white/60">{tr("اسحب لرؤية الكل")}</span>
                          </div>

                          {/* Sections row */}
                          <div className="relative flex gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory px-4 pt-3 pb-1 scroll-px-4">
                            {displayedPens
                              .slice()
                              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                              .map((pen, i) => {
                                const count = allSheep.filter(x => x.penId === pen.id).length;
                                return (
                                  <button
                                    type="button"
                                    key={pen.id}
                                    onClick={() => { setSelectedPenId(pen.id); setSectionSearchQuery(pen.name); }}
                                    className="section-chip snap-start shrink-0 min-w-[7.5rem] max-w-[10rem] text-start rounded-2xl px-3.5 py-3 bg-white/10 border border-white/15 hover:bg-white/20 transition"
                                    style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                                  >
                                    <span className={`block text-sm font-semibold truncate ${count > 0 ? 'text-white' : 'text-white/55'}`}>{pen.name}</span>
                                    <span className={`block mt-1 text-xs ${count > 0 ? 'text-orange-200' : 'text-white/40'}`}>
                                      {count > 0 ? `${count} ${t.head}` : tr("فارغ")}
                                    </span>
                                  </button>
                                );
                              })}
                            {displayedPens.length === 0 && (
                              <p className="text-sm text-white/60 py-3">{tr("لا يوجد أقسام")}</p>
                            )}
                          </div>

                          {/* Reorder + filter */}
                          <div className="relative grid grid-cols-2 gap-2 px-4 pt-2 pb-4">
                            {can('canReorderPens') ? (
                              <button
                                onClick={() => setIsReorderPensOpen(true)}
                                className="flex items-center justify-center gap-1.5 h-10 rounded-2xl bg-white/10 border border-white/15 text-sm font-semibold text-white hover:bg-white/20 transition whitespace-nowrap"
                                title={tr("إعادة ترتيب الأقسام")}
                              >
                                <ArrowUpDown size={14} />
                                <span>{tr("ترتيب الأقسام")}</span>
                              </button>
                            ) : <span />}
                            <button
                              onClick={() => setIsAnimalFilterOpen(!isAnimalFilterOpen)}
                              className={`flex items-center justify-center gap-1.5 h-10 rounded-2xl text-sm font-semibold transition whitespace-nowrap border ${
                                isAnimalFilterOpen || isAnimalSearchActive
                                  ? 'bg-white text-brand-800 border-white dark:bg-white dark:text-brand-800'
                                  : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                              } ${can('canReorderPens') ? '' : 'col-span-2'}`}
                              title={tr("بحث وتصفية الحيوانات")}
                            >
                              <Filter size={14} />
                              <span>{tr("تصفية الحيوانات")}</span>
                              {isAnimalSearchActive && (
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse inline-block ms-0.5" />
                              )}
                            </button>
                          </div>
                        </section>
                      )}


                      {!selectedPenId && isAnimalFilterOpen && (
                        <div className="bg-white dark:bg-slate-900 rounded-sheet shadow-md border border-gray-100 dark:border-slate-800 mx-4 md:mx-8 mb-5 p-4 animate-fade-in-down" dir={isEnglish ? 'ltr' : 'rtl'}>
                          <div className="flex items-center justify-between mb-3.5">
                            <h4 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                              <span className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 dark:bg-orange-400/10 dark:text-orange-400 flex items-center justify-center"><Filter size={16} /></span>
                              {tr("البحث والتصفية في الحظيرة")}
                            </h4>
                            <button type="button" onClick={() => setIsAnimalFilterOpen(false)} className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800">
                              <X size={18} />
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-2.5 text-start">
                            {/* Search by Number */}
                            <div className="relative col-span-3">
                              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">{tr("رقم الحيوان")}</label>
                              <div className="relative">
                                <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
                                <input
                                  type="text"
                                  placeholder={tr("رقم الحيوان...")}
                                  value={tempSearchNumber}
                                  onChange={(e) => setTempSearchNumber(e.target.value)}
                                  className="w-full h-11 ps-10 pe-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition-all dark:text-white"
                                />
                              </div>
                            </div>

                            {/* Search by Color */}
                            <div className="min-w-0">
                              <CustomSelect
                                label={tr("اللون")}
                                modalTitle={tr("كل الألوان")}
                                value={tempSearchColor}
                                onChange={(val) => setTempSearchColor(val)}
                                textSize="text-xs"
                                placeholder={tr("الكل")}
                                options={(() => {
                                  const baseColors: Option[] = [
                                    { value: 'all', label: tr("الكل") },
                                    { value: '#10B981', label: tr("أخضر"), color: '#10B981' },
                                    { value: '#3B82F6', label: tr("أزرق"), color: '#3B82F6' },
                                    { value: '#EC4899', label: tr("وردي"), color: '#EC4899' },
                                    { value: '#EF4444', label: tr("أحمر"), color: '#EF4444' },
                                    { value: '#FACC15', label: tr("أصفر"), color: '#FACC15' },
                                    { value: '#F59E0B', label: tr("برتقالي"), color: '#F59E0B' },
                                    { value: '#8B5CF6', label: tr("بنفسجي"), color: '#8B5CF6' },
                                    { value: '#6366F1', label: tr("نيلي"), color: '#6366F1' },

                                  ];
                                  const extraColors = Array.from(new Set(displayedSheep.map(s => s.tagColor).filter(c => c && c !== 'none'))) as string[];
                                  extraColors.forEach(c => {
                                    if (c && !baseColors.some(bc => bc.value === c)) {
                                      baseColors.push({
                                        value: c,
                                        label: colorNames[c] || c,
                                        color: c
                                      });
                                    }
                                  });
                                  return baseColors;
                                })()}
                              />
                            </div>

                            {/* Search by Type */}
                            <div className="min-w-0">
                              <CustomSelect
                                label={tr("النوع")}
                                modalTitle={tr("كل الأنواع")}
                                value={tempSearchType}
                                onChange={(val) => setTempSearchType(val)}
                                textSize="text-xs"
                                placeholder={tr("الكل")}
                                options={(() => {
                                  const defaultTypes = ['حري', 'نعيمي', 'نجدي', 'سواكني', 'ماعز', 'أخرى'];
                                  const presentTypes = displayedSheep.map(s => s.type).filter(Boolean);
                                  const allTypes = Array.from(new Set([...defaultTypes, ...presentTypes]));
                                  return [
                                    { value: 'all', label: tr("الكل") },
                                    ...allTypes.map(t => ({ value: t, label: t }))
                                  ];
                                })()}
                              />
                            </div>

                            {/* Search by Age */}
                            <div className="min-w-0">
                              <CustomSelect
                                label={tr("العمر")}
                                modalTitle={tr("كل الأعمار")}
                                value={tempSearchAge}
                                onChange={(val) => setTempSearchAge(val)}
                                textSize="text-xs"
                                placeholder={tr("الكل")}
                                options={(() => {
                                  const defaultAges = ['طفل', 'جذع', 'ثني', 'رباع', 'سداس', 'تام'];
                                  const presentAges = displayedSheep.map(s => getAnimalAgeLabel(s.birthDate, s.type, s.gender)).filter(Boolean);
                                  const allAges = Array.from(new Set([...defaultAges, ...presentAges]));
                                  return [
                                    { value: 'all', label: tr("الكل") },
                                    ...allAges.map(a => ({ value: a, label: a }))
                                  ];
                                })()}
                              />
                            </div>

                            {/* Search by Gender - Radio Dots */}
                            <div className="col-span-3">
                              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">{tr("الجنس")}</label>
                              <div className="flex items-center gap-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
                                <button
                                  type="button"
                                  onClick={() => setTempSearchGender('all')}
                                  className={`flex-1 h-9 px-1.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                                    tempSearchGender === 'all'
                                      ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-700 dark:text-orange-300'
                                      : 'text-gray-500 dark:text-gray-400'
                                  }`}
                                >
                                                                    <span>{tr("الكل")}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTempSearchGender('male')}
                                  className={`flex-1 h-9 px-1.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                                    tempSearchGender === 'male'
                                      ? 'bg-white text-sky-700 shadow-sm dark:bg-slate-700 dark:text-sky-300'
                                      : 'text-gray-500 dark:text-gray-400'
                                  }`}
                                >
                                  <span className={`w-2 h-2 rounded-full ${tempSearchGender === 'male' ? 'bg-sky-500' : 'bg-sky-300'}`} />
                                  <span>{tr("ذكر")}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTempSearchGender('female')}
                                  className={`flex-1 h-9 px-1.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                                    tempSearchGender === 'female'
                                      ? 'bg-white text-rose-600 shadow-sm dark:bg-slate-700 dark:text-rose-300'
                                      : 'text-gray-500 dark:text-gray-400'
                                  }`}
                                >
                                  <span className={`w-2 h-2 rounded-full ${tempSearchGender === 'female' ? 'bg-rose-500' : 'bg-rose-300'}`} />
                                  <span>{tr("أنثى")}</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 mt-4">
                            <button
                              type="button"
                              onClick={() => {
                                setTempSearchNumber('');
                                setTempSearchType('all');
                                setTempSearchColor('all');
                                setTempSearchAge('all');
                                setTempSearchGender('all');
                                setSheepSearchNumber('');
                                setSheepSearchType('all');
                                setSheepSearchColor('all');
                                setSheepSearchAge('all');
                                setSheepSearchGender('all');
                                setIsAnimalFilterOpen(false);
                              }}
                              className="h-11 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-bold transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-gray-300 cursor-pointer"
                            >
                              {tr("الغاء")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSheepSearchNumber(tempSearchNumber);
                                setSheepSearchType(tempSearchType);
                                setSheepSearchColor(tempSearchColor);
                                setSheepSearchAge(tempSearchAge);
                                setSheepSearchGender(tempSearchGender);
                                setIsAnimalFilterOpen(false);
                              }}
                              className="col-span-2 h-11 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-bold transition shadow-brand dark:bg-orange-500 dark:text-slate-950 cursor-pointer"
                            >
                              <Search size={16} />
                              {tr("بحث")}
                            </button>
                          </div>
                        </div>
                      )}


                      {/* Display Animal Search Results if active (instead of section cards) */}
                      {!selectedPenId && isAnimalSearchActive && (
                        <div className="px-4 md:px-8 pb-10">
                          <div className="bg-white/80 rounded-sheet shadow-sm border border-gray-100 p-6 dark:bg-slate-900 animate-slide-up">
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-4" dir={isEnglish ? 'ltr' : 'rtl'}>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-black text-brand-900 dark:text-gray-100 whitespace-nowrap">
                                  {tr("نتائج البحث عن الحيوان")}
                                </h3>
                                <span className="inline-flex items-center gap-1 text-xs font-bold bg-brand-500/10 text-brand-500 px-2.5 py-1 rounded-xl dark:bg-orange-500/10 dark:text-orange-400 whitespace-nowrap shrink-0">
                                  {filteredSheepList.length} {tr("رأس")}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {/* زر إلغاء التصفية */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTempSearchNumber('');
                                    setTempSearchType('all');
                                    setTempSearchColor('all');
                                    setTempSearchAge('all');
                                    setSheepSearchNumber('');
                                    setSheepSearchType('all');
                                    setSheepSearchColor('all');
                                    setSheepSearchAge('all');
                                    setIsAnimalFilterOpen(false);
                                    setIsBulkSelectMode(false);
                                    setSelectedBulkIds(new Set());
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-xl transition dark:bg-red-950/40 dark:text-red-400 cursor-pointer shadow-sm border border-red-100 dark:border-red-900/30 whitespace-nowrap shrink-0 active:scale-95"
                                >
                                  <X size={14} />
                                  <span>{tr("إلغاء التصفية")}</span>
                                </button>
                                {isBulkSelectMode ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsBulkSelectMode(false);
                                        setSelectedBulkIds(new Set());
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 dark:bg-slate-800 dark:text-gray-300 text-xs font-bold rounded-xl transition whitespace-nowrap active:scale-95"
                                    >
                                      <X size={14} />
                                      <span>{tr("إلغاء التحديد")}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={selectedFilteredSheep.length === 0}
                                      onClick={() => {
                                        setBulkMoveFilteredIds(selectedFilteredSheep.map(s => s.id));
                                        setIsMoveModalOpen(true);
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-500/10 hover:bg-brand-500/20 disabled:opacity-50 disabled:cursor-not-allowed text-brand-500 dark:text-orange-400 text-xs font-bold rounded-xl transition cursor-pointer shadow-sm border border-brand-500/20 dark:border-orange-800/30 whitespace-nowrap active:scale-95"
                                    >
                                      <ArrowRightLeft size={13} />
                                      <span>{tr("نقل المحدد (")}{selectedFilteredSheep.length})</span>
                                    </button>
                                  </>
                                ) : filteredSheepList.length > 0 && canActOnAnimal && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedBulkIds(new Set());
                                      setIsBulkSelectMode(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-500/10 hover:bg-brand-500/20 text-brand-500 dark:text-orange-400 text-xs font-bold rounded-xl transition cursor-pointer shadow-sm border border-brand-500/20 dark:border-orange-800/30 whitespace-nowrap active:scale-95"
                                  >
                                    <ArrowRightLeft size={13} />
                                    <span>{tr("نقل جماعي")}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {isBulkSelectMode && (
                              <p className="mb-4 text-xs font-bold text-gray-500 dark:text-gray-400">
                                {tr("اختر الحيوانات التي تريد نقلها، ثم اضغط «نقل المحدد».")}
                              </p>
                            )}

                            {filteredSheepList.length > 0 ? (
                              <div className={`stagger grid ${ (selectedGroup?.animalType === 'chickens' || selectedGroup?.animalType === 'pigeons') ? 'grid-cols-1 md:grid-cols-2 gap-4' : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2' }`}>
                                {(selectedGroup?.animalType === 'chickens' || selectedGroup?.animalType === 'pigeons') && !isBulkSelectMode ? (
                                   Object.values(filteredSheepList.reduce((acc, s) => {
                                      const key = `${s.type}-${s.tagColor || 'none'}`;
                                      if (!acc[key]) acc[key] = { type: s.type, tagColor: s.tagColor, male: 0, female: 0 };
                                      if (s.gender === 'male') acc[key].male++; else acc[key].female++;
                                      return acc;
                                    }, {} as any)).map((group: any, idx) => (
                                      <div key={idx} className="bg-white border border-gray-100 rounded-2xl p-4 dark:bg-slate-900">
                                         <div className="flex items-center justify-between mb-4">
                                           <div className="flex items-center gap-3">
                                             <div className="w-10 h-10 rounded-full flex items-center justify-center shadow-sm" style={{ backgroundColor: group.tagColor || '#D7CCC8' }}><Dna size={18} className="text-white" /></div>
                                             <h3 className="font-bold text-gray-800 dark:text-gray-100">{tr(group.type)}</h3>
                                           </div>
                                           <span className="text-xs font-black bg-brand-500 text-white px-2 py-1 rounded-lg">{group.male + group.female} {tr(currentMetadata.headLabel)}</span>
                                         </div>
                                         <div className="grid grid-cols-2 gap-2 text-center">
                                           <div className="bg-blue-50/50 p-2 rounded-xl"><span className="text-xs block">{tr("ذكور")}</span><span className="font-black text-blue-700">{group.male}</span></div>
                                           <div className="bg-pink-50/50 p-2 rounded-xl"><span className="text-xs block">{tr("إناث")}</span><span className="font-black text-pink-700">{group.female}</span></div>
                                         </div>
                                      </div>
                                    )))
                                  : (
                                   filteredSheepList.map(sheep => renderSheepRow(sheep, true))
                                 )}
                              </div>
                            ) : (
                              <div className="text-center py-12 text-gray-400 dark:text-slate-700 font-bold text-[12.5px]">
                                {tr("لا توجد نتائج مطابقة لبحثك في هذه الحظيرة")}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Inside Section View (ONLY shown when selectedPenId is set, clean with no filters) */}
                      {selectedPenId && (
                        <div className="px-4 md:px-8 mt-2">
                          <div className="bg-white/80 rounded-sheet shadow-sm border border-gray-100 p-6 dark:bg-slate-900 animate-slide-up">
                            {displayedSheep.length > 0 ? (
                              <div className={`grid ${ (selectedGroup?.animalType === 'chickens' || selectedGroup?.animalType === 'pigeons') ? 'grid-cols-1 md:grid-cols-2 gap-4' : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2' }`}>
                                {(selectedGroup?.animalType === 'chickens' || selectedGroup?.animalType === 'pigeons') ? (
                                   Object.values(displayedSheep.reduce((acc, s) => {
                                      const key = `${s.type}-${s.tagColor || 'none'}`;
                                      if (!acc[key]) acc[key] = { type: s.type, tagColor: s.tagColor, male: 0, female: 0 };
                                      if (s.gender === 'male') acc[key].male++; else acc[key].female++;
                                      return acc;
                                    }, {} as any)).map((group: any, idx) => (
                                      <div key={idx} className="bg-white border border-gray-100 rounded-2xl p-4 dark:bg-slate-900">
                                         <div className="flex items-center justify-between mb-4">
                                           <div className="flex items-center gap-3">
                                             <div className="w-10 h-10 rounded-full flex items-center justify-center shadow-sm" style={{ backgroundColor: group.tagColor || '#D7CCC8' }}><Dna size={18} className="text-white" /></div>
                                             <h3 className="font-bold text-gray-800 dark:text-gray-100">{tr(group.type)}</h3>
                                           </div>
                                           <span className="text-xs font-black bg-brand-500 text-white px-2 py-1 rounded-lg">{group.male + group.female} {tr(currentMetadata.headLabel)}</span>
                                         </div>
                                         <div className="grid grid-cols-2 gap-2 text-center">
                                           <div className="bg-blue-50/50 p-2 rounded-xl"><span className="text-xs block">{tr("ذكور")}</span><span className="font-black text-blue-700">{group.male}</span></div>
                                           <div className="bg-pink-50/50 p-2 rounded-xl"><span className="text-xs block">{tr("إناث")}</span><span className="font-black text-pink-700">{group.female}</span></div>
                                         </div>
                                      </div>
                                    )))
                                  : (
                                   displayedSheep.map((sheep) => renderSheepRow(sheep))
                                 )}
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center py-16 text-gray-500 dark:text-gray-500">
                                <Warehouse size={48} className="text-gray-300 dark:text-slate-700 mb-3" />
                                <p className="font-black text-xs text-gray-500 dark:text-gray-400">{tr("هذا القسم فارغ، لا توجد به حيوانات حالياً")}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {displayedPens.length > 0 && !selectedPenId && (() => {
                        const barnAnimals = allSheep.filter(s => {
                          const pen = pens.find(p => p.id === s.penId);
                          return (pen?.parentId === selectedGroupId || pen?.id === selectedGroupId) && !s.penId?.includes('mortality');
                        });
                        const total = barnAnimals.length;
                        if (total === 0) return null;

                        const typeCounts = barnAnimals.reduce((acc, s) => {
                          const key = s.type; // Removed tagColor from key as requested
                          acc[key] = (acc[key] || 0) + 1;
                          return acc;
                        }, {} as Record<string, number>);

                        const chartData = Object.entries(typeCounts).map(([name, value]) => ({
                          name, value, color: barnAnimals.find(s => s.type === name)?.tagColor || '#D7CCC8'
                        }));

                        return (
                          <>
                             {can('canViewProduction') && (
                              <div className="mt-8 space-y-3 px-4 md:px-8">
                                <div className="flex justify-between items-center mb-1">
                                  <h3 className="text-xs font-black text-brand-900 dark:text-gray-100 text-start uppercase tracking-[0.2em]">{t.typeStats}</h3>
                                  <button
                                    onClick={() => setIsTypeAgeStatsOpen(true)}
                                    className="text-xs font-semibold text-brand-700 dark:text-orange-300 select-none bg-brand-50 dark:bg-orange-400/10 px-3 min-h-[36px] rounded-xl cursor-pointer transition-colors"
                                  >
                                    {tr("عرض تفاصيل الأعمار")}
                                  </button>
                                </div>
                                {(() => {
                                  const hex = (c?: string) => (c && c.startsWith('#') ? c : c === 'yellow' ? '#FDD835' : c === 'red' ? '#E53935' : '#A1887F');
                                  const rows = chartData.map(d => {
                                    return {
                                      name: d.name, value: Number(d.value), color: hex(d.color),
                                      pct: Math.round((Number(d.value) * 100) / Number(total)),
                                    };
                                  }).sort((a, b) => b.value - a.value);
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => setIsTypeAgeStatsOpen(true)}
                                      title={tr("عرض تفاصيل الأعمار")}
                                      className="w-full text-start bg-white/90 rounded-card px-4 py-3.5 shadow-sm border border-gray-100 dark:bg-slate-900 dark:border-slate-800 backdrop-blur-md space-y-2.5"
                                    >
                                      {/* one bar per type, longest = the biggest type */}
                                      {rows.map(r => (
                                        <div key={r.name} className="flex items-center gap-3">
                                          <span className="w-14 shrink-0 text-xs font-bold text-gray-700 dark:text-gray-300 truncate">{r.name}</span>
                                          <div className="flex-1 h-2.5 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
                                            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(r.value / rows[0].value) * 100}%`, backgroundColor: r.color }} />
                                          </div>
                                          <span className="w-16 shrink-0 flex items-baseline justify-end gap-1.5 text-xs tabular-nums">
                                            <b className="font-black text-gray-900 dark:text-white">{r.value}</b>
                                            <span className="text-[11px] text-gray-400 font-bold">{r.pct}%</span>
                                          </span>
                                        </div>
                                      ))}
                                    </button>
                                  );
                                })()}
                              </div>
                            )}

                              {/* Recent Events Section (Inside Barn View) - Under Type Stats */}
                              {can('canViewEvents') && (
                                <div className="mt-8 px-4 md:px-8 animate-fade-in">
                                  <div className="bg-white/95 rounded-card p-5 shadow-sm border border-gray-100 dark:bg-slate-900 dark:border-slate-800 backdrop-blur-md">
                                    <div className="flex justify-between items-center mb-6">
                                      <button onClick={() => setIsRecentsOpen(true)} className="text-xs font-semibold text-gray-500 hover:text-brand-600 flex items-center gap-1 bg-gray-50 px-3 min-h-[36px] rounded-xl transition dark:bg-slate-800 dark:text-gray-300">
                                        {tr("سجل كامل")} <ChevronLeft size={10} className="rotate-180" />
                                      </button>

                                      <div className="flex items-center gap-2">
                                        <h3 className="font-black text-sm text-gray-800 dark:text-gray-100">{tr("الأحداث الأخيرة")}</h3>
                                        <div className="p-1.5 bg-pink-50 text-pink-700 rounded-lg dark:bg-pink-900/20"><Calendar size={14} /></div>
                                      </div>
                                    </div>

                                    {(() => {
                                      const barnLogs = getBarnRelevantLogs(selectedGroupId);
                                      if (barnLogs.length === 0) {
                                        return <div className="text-center py-6 text-gray-300 font-bold text-xs">{tr("لا توجد أحداث مسجلة بالحظيرة")}</div>;
                                      }
                                      return (
                                        <div className="relative ps-3 space-y-5 before:absolute before:start-[15px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gray-100 dark:before:bg-slate-800">
                                          {barnLogs.slice(0, 5).map(log => {
                                          // Determine dot color based on action type
                                          let dotColor = 'bg-slate-400 border-slate-200';
                                          if (log.action.includes('سجل طبي') || log.action.includes('تلقيح') || log.action.includes('تحصين') || log.action.includes('علاج') || log.action.includes('شفاء') || log.action.includes('صحة')) {
                                            dotColor = 'bg-purple-500 border-purple-200';
                                          } else if (log.action.includes('مولود')) {
                        dotColor = 'bg-pink-500 border-pink-200';
                      } else if (log.action.includes('إضافة') || log.action.includes('تسجيل')) {
                                            dotColor = 'bg-emerald-500 border-emerald-200';
                                          } else if (log.action.includes('نقل') || log.action.includes('تحديث') || log.action.includes('تعديل')) {
                                            dotColor = 'bg-orange-500 border-orange-200';
                                          } else if (log.action.includes('حذف') || log.action.includes('استبعاد') || log.action.includes('وفاة')) {
                                            dotColor = 'bg-red-500 border-red-200';
                                          }

                                          const isExpanded = expandedActivityId === log.id;

                                           return (
                                             <div key={log.id} className="relative flex flex-col animate-scale-in">
                                               <div className="flex items-start justify-between gap-4 ps-6">
                                                 {/* Dot marker */}
                                                 <div className={`absolute start-[9px] top-1.5 w-3.5 h-3.5 rounded-full border-4 border-paper dark:border-slate-900 ${dotColor} shadow-sm shrink-0`} />

                                                 {/* Right content: Action details */}
                                                 <div className="flex-1 text-start min-w-0 ps-1">
                                                   <h4 className="font-extrabold text-xs text-gray-800 dark:text-gray-100 leading-snug">
                                                     {tr(log.action)}
                                                   </h4>
                                                   <p className="text-xs text-gray-400 font-bold mt-0.5 flex items-center justify-start gap-1 leading-relaxed">
                                                     {(() => {
                                                       const s_item = log.serialNumber ? (allSheep.find(s => s.serialNumber === log.serialNumber && s.tagColor === (log.tagColor || undefined)) || allSheep.find(s => s.serialNumber === log.serialNumber)) : null;
                                                        const tagCol = log.tagColor || s_item?.tagColor;
                                                       if (!tagCol) return null;
                                                       return (
                                                         <span className="flex flex-col items-center justify-center shrink-0 ms-1 me-0.5">
                                                           <span
                                                             className="w-2.5 h-2.5 rounded-full inline-block border border-white dark:border-slate-900 shadow-sm shrink-0"
                                                             style={{ backgroundColor: tagCol }}
                                                           />
                                                           <span className="text-[10px] text-gray-400 font-black mt-0.5 leading-none">
                                                             {colorNames[tagCol] || ''}
                                                           </span>
                                                         </span>
                                                       );
                                                     })()}
                                                     <span className="truncate">{log.detail || tr("تحديث بيانات الحلال")}</span>
                                                   </p>
                                                 </div>

                                                 {/* Left content: Date & Show details button */}
                                                 <div className="text-end flex flex-col items-start shrink-0">
                                                   <span className="text-[11px] font-extrabold text-gray-400 leading-none">
                                                     {new Date(log.timestamp).toLocaleDateString(appLocale, { numberingSystem: 'latn' })}
                                                   </span>
                                                   <button
                                                     onClick={() => setExpandedActivityId(isExpanded ? null : log.id)}
                                                     className="text-xs font-semibold text-brand-600 dark:text-orange-400 transition-colors cursor-pointer hover:underline bg-transparent border-0 py-2 -my-1"
                                                   >
                                                     {isExpanded ? tr("إخفاء التفاصيل") : tr("عرض التفاصيل")}
                                                   </button>
                                                 </div>
                                               </div>

                                               {/* Accordion dropdown content */}
                                               {isExpanded && (
                                                 <div className="ms-6 me-2 mt-2">{renderLogDetails(log)}</div>
                                               )}
                                             </div>
                                              );
                                           })}
                                      </div>
                                     );
                                    })()}
                                  </div>
                                </div>
                              )}
                          </>
                        );
                      })() }
                    </div>
                  </div>
                )}

                {/* Sub-Tabs for Feed, Vaccines, Expenses */}
                {barnTab === 'feed' && can('canViewFeed') && <div className="max-w-5xl mx-auto pt-4 pb-24 px-4 animate-fade-in"><FeedManager items={feedItems} onUpdate={handleUpdateFeed} penId={selectedGroupId} animalType={selectedGroup?.animalType} onAddExpense={handleSaveExpense} canEdit={can('canEditFeed')} currentUser={currentUser} onShowAlert={showAlert} onShowConfirm={showConfirm} /></div>}
                {barnTab === 'alerts' && canSeeAlerts && <div className="w-full min-w-0 max-w-2xl mx-auto pt-4 pb-28 px-4 animate-fade-in"><AlertsCenter alerts={barnAlerts} archive={alertArchive} canArchive={canArchiveAlerts} onArchive={handleArchiveAlert} onRestore={handleRestoreAlert} onOpenAnimal={openAnimalFromAlert} /></div>}
                {barnTab === 'vaccines' && can('canViewVaccines') && <div className="max-w-2xl mx-auto pt-4 pb-24 px-4 animate-fade-in flex justify-center"><VaccinationGuide sheepList={barnSheep} animalType={selectedGroup?.animalType} language={appLanguage} /></div>}
                {barnTab === 'expenses' && (can('canViewFinance') || can('canAddExpenses') || can('canAddSales')) && <div className="max-w-5xl mx-auto pt-4 pb-24 px-4 animate-fade-in"><FinanceManager penId={selectedGroupId!} expenses={expenses} sales={sales} animals={displayedSheep} animalType={selectedGroup?.animalType} onSaveExpense={handleSaveExpense} onSaveSale={handleSaveSale} onDeleteExpense={handleDeleteExpense} onDeleteSale={handleDeleteSale} canAdd={can('canAddExpenses')} canAddSale={can('canAddSales')} canView={can('canViewFinance')} canDelete={can('canDeleteExpenses')} onShowAlert={showAlert} onShowConfirm={showConfirm} /></div>}

                {/* Barn Secondary Navigation */}
                <div className="fixed bottom-safe-6 end-0 start-0 z-50 flex justify-center pointer-events-none">
                   {(() => {
                     const tabs: React.ReactNode[] = [
                       ((can('canViewFinance') || can('canAddExpenses') || can('canAddSales')) && <button onClick={() => setBarnTab('expenses')} className={`nav-tab ${barnTab === 'expenses' ? 'is-active' : ''}`}><Sym name="coins" size={26} /><span className="text-xs font-bold">{t.financials}</span></button>),
                       (can('canViewVaccines') && <button onClick={() => setBarnTab('vaccines')} className={`nav-tab ${barnTab === 'vaccines' ? 'is-active' : ''}`}><Sym name="vaccine" size={26} /><span className="text-xs font-bold">{t.vaccination}</span></button>),
                       (can('canViewFeed') && <button onClick={() => setBarnTab('feed')} className={`nav-tab relative ${barnTab === 'feed' ? 'is-active' : ''}`}>
                        <div className="relative">
                          <Sym name="feed" size={26} />
                          {isAnyFeedLowOrEmpty && (
                            <span className="absolute -top-1.5 -start-1.5 flex h-3.5 w-3.5 z-10">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500 border border-white dark:border-slate-900"></span>
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold">{t.stock}</span>
                      </button>),
                       (canSeeAlerts && <button onClick={() => setBarnTab('alerts')} className={`nav-tab relative ${barnTab === 'alerts' ? 'is-active' : ''}`}>
                        <div className="relative">
                          <Sym name="bell" size={26} className={urgentAlertCount > 0 && barnTab !== 'alerts' ? 'animate-bounce-subtle' : ''} />
                          {activeAlerts.length > 0 && (
                            <span className={`absolute -top-1.5 -start-2 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black text-white flex items-center justify-center border-2 border-white dark:border-slate-900 ${urgentAlertCount > 0 ? 'bg-red-500' : 'bg-amber-500'}`}>
                              {(urgentAlertCount || activeAlerts.length) > 99 ? '99+' : (urgentAlertCount || activeAlerts.length)}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold">{tr("التنبيهات")}</span>
                      </button>),
                       (<button onClick={() => setBarnTab('pens')} className={`nav-tab ${barnTab === 'pens' ? 'is-active' : ''}`}><Warehouse size={24} /><span className="text-xs font-bold">{t.sections}</span></button>),
                     ].filter(Boolean).map((el, i) => <React.Fragment key={i}>{el}</React.Fragment>);
                     const half = Math.ceil(tabs.length / 2);
                     const per = Math.max(half, 1);
                     const cell = (el: React.ReactNode, i: number) => (
                       <div key={i} className="flex justify-center" style={{ width: `${100 / per}%` }}>{el}</div>
                     );
                     return (
                       <div className="relative w-[94%] max-w-md pointer-events-auto animate-slide-up">
                         <div className="h-[68px] bg-white/95 backdrop-blur-xl border border-gray-200/70 rounded-[26px] shadow-[0_10px_30px_-8px_rgba(0,0,0,0.25)] flex items-center px-1.5 dark:bg-slate-900/95 dark:border-slate-800 [&_.nav-tab]:w-full [&_.nav-tab]:px-0 [&_.nav-tab]:py-1.5 [&_.nav-tab]:gap-0.5 [&_.nav-tab>span]:text-[10.5px] [&_.nav-tab>span]:whitespace-nowrap">
                           <div className="flex-1 flex items-center justify-center min-w-0">{tabs.slice(0, half).map(cell)}</div>
                           <div className="w-[70px] shrink-0 flex items-center justify-center">
                             <button
                               onClick={() => setIsDashboardOpen(true)}
                               aria-label={tr("ملخص المزرعة")}
                               className="group w-[54px] h-[54px] rounded-[20px] bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-brand flex items-center justify-center transition-transform duration-300 ease-spring active:scale-95 dark:from-orange-400 dark:to-orange-600 dark:text-slate-950"
                             >
                               <LayoutGrid size={24} strokeWidth={2.4} className="transition-transform duration-300 group-hover:rotate-90" />
                             </button>
                           </div>
                           <div className="flex-1 flex items-center justify-center min-w-0">{tabs.slice(half).map((el, i) => cell(el, i + 100))}</div>
                         </div>
                       </div>
                     );
                   })()}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sheep List View - Integrated into Barn view */}
        {activeTab === 'sheepList' && false && selectedPen && (
          <div className="p-4 md:p-8 space-y-6 animate-fade-in h-[calc(100vh-64px)] overflow-y-auto">
             {/* Filter Bar */}
             {displayedSheep.length > 0 && (
               <div className="bg-white/95 border border-gray-200/10 rounded-3xl p-4 shadow-md dark:bg-slate-900 dark:border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-3 text-start">
                 {/* Animal Number Search */}
                 <div className="relative">
                   <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 w-3.5 h-3.5 pointer-events-none" />
                   <input
                     type="text"
                     placeholder={tr("رقم الحيوان...")}
                     value={sheepSearchNumber}
                     onChange={(e) => setSheepSearchNumber(e.target.value)}
                     className="w-full ps-8 pe-3 py-2 bg-gray-50/50 dark:bg-slate-800 border border-gray-200/50 dark:border-slate-700/60 rounded-2xl text-[12.5px] font-bold focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none transition-all dark:text-white"
                   />
                 </div>

                 {/* Animal Type Filter */}
                 <div>
                   <select
                     value={sheepSearchType}
                     onChange={(e) => setSheepSearchType(e.target.value)}
                     className="w-full px-3 py-2 bg-gray-50/50 dark:bg-slate-800 border border-gray-200/50 dark:border-slate-700/60 rounded-2xl text-[12.5px] font-bold focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none transition-all dark:text-white cursor-pointer"
                   >
                     <option value="all">{tr("كل الأنواع")}</option>
                     {Array.from(new Set(displayedSheep.map(s => s.type)))
                       .filter(Boolean)
                       .map(type => (
                         <option key={type} value={type}>{type}</option>
                       ))}
                   </select>
                 </div>

                 {/* Tag Color Filter */}
                 <div>
                   <select
                     value={sheepSearchColor}
                     onChange={(e) => setSheepSearchColor(e.target.value)}
                     className="w-full px-3 py-2 bg-gray-50/50 dark:bg-slate-800 border border-gray-200/50 dark:border-slate-700/60 rounded-2xl text-[12.5px] font-bold focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none transition-all dark:text-white cursor-pointer"
                   >
                     <option value="all">{tr("كل الألوان")}</option>
                     {Array.from(new Set(displayedSheep.map(s => s.tagColor || 'none')))
                       .map((color: any) => (
                         <option key={color} value={color}>
                           {colorNames[color] || color}
                         </option>
                       ))}
                   </select>
                 </div>

                 {/* Age Classification Filter */}
                 <div>
                   <select
                     value={sheepSearchAge}
                     onChange={(e) => setSheepSearchAge(e.target.value)}
                     className="w-full px-3 py-2 bg-gray-50/50 dark:bg-slate-800 border border-gray-200/50 dark:border-slate-700/60 rounded-2xl text-[12.5px] font-bold focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none transition-all dark:text-white cursor-pointer"
                   >
                     <option value="all">{tr("كل الأعمار")}</option>
                     {Array.from(new Set(displayedSheep.map(s => getAnimalAgeLabel(s.birthDate, s.type, s.gender))))
                       .filter(Boolean)
                       .map(age => (
                         <option key={age} value={age}>{age}</option>
                       ))}
                   </select>
                 </div>
               </div>
             )}

             <div className="bg-white/80 rounded-sheet shadow-sm border border-gray-100 p-6 dark:bg-slate-900">
                {displayedSheep.length > 0 ? (
                  <div className={`grid ${ (selectedGroup?.animalType === 'chickens' || selectedGroup?.animalType === 'pigeons') ? 'grid-cols-1 md:grid-cols-2 gap-4' : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2' }`}>
                    {(selectedGroup?.animalType === 'chickens' || selectedGroup?.animalType === 'pigeons') ? (
                       Object.values(displayedSheep.reduce((acc, s) => {
                          const key = `${s.type}-${s.tagColor || 'none'}`;
                          if (!acc[key]) acc[key] = { type: s.type, tagColor: s.tagColor, male: 0, female: 0 };
                          if (s.gender === 'male') acc[key].male++; else acc[key].female++;
                          return acc;
                        }, {} as any)).map((group: any, idx) => (
                          <div key={idx} className="bg-white border border-gray-100 rounded-2xl p-4 dark:bg-slate-900">
                             <div className="flex items-center justify-between mb-4">
                               <div className="flex items-center gap-3">
                                 <div className="w-10 h-10 rounded-full flex items-center justify-center shadow-sm" style={{ backgroundColor: group.tagColor || '#D7CCC8' }}><Dna size={18} className="text-white" /></div>
                                 <h3 className="font-bold text-gray-800 dark:text-gray-100">{tr(group.type)}</h3>
                               </div>
                               <span className="text-xs font-black bg-brand-500 text-white px-2 py-1 rounded-lg">{group.male + group.female} {tr(currentMetadata.headLabel)}</span>
                             </div>
                             <div className="grid grid-cols-2 gap-2 text-center">
                               <div className="bg-blue-50/50 p-2 rounded-xl"><span className="text-xs block">{tr("ذكور")}</span><span className="font-black text-blue-700">{group.male}</span></div>
                               <div className="bg-pink-50/50 p-2 rounded-xl"><span className="text-xs block">{tr("إناث")}</span><span className="font-black text-pink-700">{group.female}</span></div>
                             </div>
                          </div>
                       ))
                    ) : (
                      displayedSheep.map(sheep => renderSheepRow(sheep))
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 text-gray-400 opacity-20"><Warehouse size={64} /><p className="font-bold">{tr("لا توجد بيانات")}</p></div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Dashboard Summary Modal - Restored and Restricted */}
      {isDashboardOpen && (
        <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
          <div className="bg-paper w-full max-w-sm h-[85vh] supports-[height:100dvh]:h-[85dvh] rounded-sheet shadow-2xl overflow-hidden flex flex-col relative border border-paper-edge animate-scale-in dark:bg-slate-950 dark:border-slate-800">
            {/* Header */}
            <div className="home-hero px-5 py-4 mb-5 flex justify-between items-center text-white no-print">
              <button
                onClick={() => setIsDashboardOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition"
              >
                <X size={20} />
              </button>

              <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
                <LayoutGrid className="text-orange-200" size={22} />
                {t.farmSummary}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-8 space-y-5 custom-scrollbar">
              {/* Grid Menu */}
              <div className="grid grid-cols-2 gap-4">
                {[
                  { id: 'feed', label: tr("إدارة الأعلاف"), icon: SYM_FEED, color: 'text-brand-600 bg-brand-50', allowed: can('canViewReports'), onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setReportsInitialTab('feed'); setIsReportsModalOpen(true); } },
                  { id: 'health', label: tr("الحالة الصحية"), icon: SYM_SICK, color: 'text-brand-600 bg-brand-50', allowed: can('canViewReports'), onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setReportsInitialTab('health'); setIsReportsModalOpen(true); } },
                  { id: 'sales', label: tr("المبيعات"), icon: SYM_COINS, color: 'text-brand-600 bg-brand-50', allowed: can('canViewFinance'), onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setReportsInitialTab('sales'); setIsReportsModalOpen(true); } },
                  { id: 'finance', label: tr("المصاريف"), icon: SYM_EXPENSE, color: 'text-brand-600 bg-brand-50', allowed: can('canViewFinance'), onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setReportsInitialTab('financial'); setIsReportsModalOpen(true); } },
                  { id: 'excluded', label: tr("المستبعدة"), icon: SYM_DEAD, color: 'text-red-600 bg-red-50', allowed: can('canViewDeaths'), onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setIsDeathsModalOpen(true); } },
                  { id: 'production', label: tr("سجل الإنتاج"), icon: BarChart3, color: 'text-brand-600 bg-brand-50', allowed: can('canViewProduction'), onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setIsStatsModalOpen(true); } },
                  { id: 'workers', label: tr("إدارة العمال"), icon: SYM_WORKER, color: 'text-brand-500 bg-brand-500/10', allowed: isOwner, onClick: () => { setIsDashboardOpen(false); setReturnToDashboard(true); setIsWorkerManageOpen(true); } },
                  { id: 'chat', label: tr("المحادثات"), icon: SYM_CHAT, color: 'text-brand-600 bg-brand-50', allowed: can('canUseChat'), onClick: () => { setIsDashboardOpen(false); setIsChatOpen(true); } },
                ].filter(item => item.allowed).map(item => (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all dark:bg-slate-900 dark:border-slate-800 h-[5.6rem]"
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.color} dark:bg-white/5`}>
                      <item.icon size={18} />
                    </div>
                    <span className="font-bold text-xs text-gray-700 dark:text-gray-200">{item.label}</span>
                  </button>
                ))}
              </div>

              {/* Recent Worker Activities Card (Timeline Style) - Only for owner */}
              {isOwner && <div className="bg-white border border-gray-100 rounded-card p-5 shadow-sm space-y-4 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <button
                    onClick={async () => {
                      setIsDashboardOpen(false);
                      setReturnToDashboard(true);
                      if (currentUser) {
                        try {
                          await updateDoc(doc(db, 'users', currentUser.id), { lastSeenEventsTime: Date.now() });
                        } catch (e) { console.error(e); }
                      }
                      setIsWorkerActivityOpen(true);
                    }}
                    className="px-3 py-1.5 bg-paper-tint hover:bg-paper-edge dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-orange-300 text-brand-500 font-bold text-xs rounded-full transition-colors flex items-center gap-1"
                  >
                    {tr("عرض الكل")} &lsaquo;
                  </button>

                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-sm text-brand-900 dark:text-gray-100">{tr("سجل العمال")}</h3>
                    <History size={16} className="text-brand-500" />
                  </div>
                </div>

                <div className="relative ps-3 space-y-5 before:absolute before:start-[15px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gray-100 dark:before:bg-slate-800">
                  {(() => {
                    const workerActivities = getBarnRelevantLogs(selectedGroupId).filter(log => {
                      if (log.userRole) return log.userRole === 'worker';
                      const u = users.find(user => user.id === log.userId || user.name === log.userName);
                      if (u) return u.role === 'worker';
                      return log.userName !== 'المالك' && log.userId !== currentUser?.id;
                    });

                    if (workerActivities.length === 0) {
                      return (
                        <div className="text-center py-8 text-gray-300 font-bold text-xs">{tr("لا توجد أنشطة عمال مسجلة")}</div>
                      );
                    }

                    return workerActivities.slice(0, 5).map(log => {
                      // Determine dot color based on action type
                      let dotColor = 'bg-slate-400 border-slate-200';
                      if (log.action.includes('سجل طبي') || log.action.includes('تلقيح') || log.action.includes('تحصين') || log.action.includes('علاج') || log.action.includes('شفاء') || log.action.includes('صحة')) {
                        dotColor = 'bg-purple-500 border-purple-200';
                      } else if (log.action.includes('مولود')) {
                        dotColor = 'bg-pink-500 border-pink-200';
                      } else if (log.action.includes('إضافة') || log.action.includes('تسجيل')) {
                        dotColor = 'bg-emerald-500 border-emerald-200';
                      } else if (log.action.includes('نقل') || log.action.includes('تحديث') || log.action.includes('تعديل')) {
                        dotColor = 'bg-orange-500 border-orange-200';
                      } else if (log.action.includes('حذف') || log.action.includes('استبعاد') || log.action.includes('وفاة')) {
                        dotColor = 'bg-red-500 border-red-200';
                      }

                      const isExpanded = expandedActivityId === log.id;

                      return (
                        <div key={log.id} className="relative flex flex-col animate-scale-in">
                          <div className="flex items-start justify-between gap-4 ps-6">
                            {/* Dot marker */}
                            <div className={`absolute start-[9px] top-1.5 w-3.5 h-3.5 rounded-full border-4 border-paper dark:border-slate-950 ${dotColor} shadow-sm shrink-0`} />

                            {/* Right content: Action details */}
                            <div className="flex-1 text-start min-w-0 ps-1">
                              <h4 className="font-extrabold text-xs text-gray-800 dark:text-gray-100 leading-snug">
                                {log.userName}: {tr(log.action)}
                              </h4>
                              <p className="text-xs text-gray-400 font-bold mt-0.5 flex items-center justify-start gap-1 leading-relaxed">
                                {(() => {
                                  const s_item = log.serialNumber ? (allSheep.find(s => s.serialNumber === log.serialNumber && s.tagColor === (log.tagColor || undefined)) || allSheep.find(s => s.serialNumber === log.serialNumber)) : null;
                                                        const tagCol = log.tagColor || s_item?.tagColor;
                                  if (!tagCol) return null;
                                  return (
                                    <span className="flex flex-col items-center justify-center shrink-0 ms-1 me-0.5">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full inline-block border border-white dark:border-slate-900 shadow-sm shrink-0"
                                        style={{ backgroundColor: tagCol }}
                                      />
                                      <span className="text-[10px] text-gray-400 font-black mt-0.5 leading-none">
                                        {colorNames[tagCol] || ''}
                                      </span>
                                    </span>
                                  );
                                })()}
                                <span className="truncate">{log.detail || tr("تحديث بيانات الحظيرة")}</span>
                              </p>
                            </div>

                            {/* Left content: Date & Show details button */}
                            <div className="text-end flex flex-col items-start shrink-0">
                              <span className="text-[11px] font-extrabold text-gray-400 leading-none">
                                {new Date(log.timestamp).toLocaleDateString('en-GB')}
                              </span>
                              <button
                                onClick={() => setExpandedActivityId(isExpanded ? null : log.id)}
                                className="text-xs font-semibold text-brand-600 dark:text-orange-400 transition-colors cursor-pointer hover:underline bg-transparent border-0 py-2 -my-1"
                              >
                                {isExpanded ? tr("إخفاء التفاصيل") : tr("عرض التفاصيل")}
                              </button>
                            </div>
                          </div>

                          {/* Accordion dropdown content */}
                          {isExpanded && (
                            <div className="ms-6 me-2 mt-2 p-3 bg-orange-50/50 dark:bg-slate-800/50 rounded-2xl border border-orange-100/30 dark:border-slate-800 text-xs font-bold text-gray-600 dark:text-gray-300 space-y-1.5 animate-slide-up text-start">
                              <div><span className="text-gray-400">{tr("العامل:")} </span>{log.userName}</div>
                              <div><span className="text-gray-400">{tr("الإجراء:")} </span>{tr(log.action)}</div>
                              <div><span className="text-gray-400">{tr("التفاصيل:")} </span>{log.detail || tr("تحديث بيانات")}</div>

                              <div><span className="text-gray-400">{tr("التاريخ:")} </span>{new Date(log.timestamp).toLocaleString(appLocale, { numberingSystem: 'latn' })}</div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>}

            </div>
          </div>
        </div>
      )}

      {/* Recent Events Full Modal */}
      {isRecentsOpen && (
        <div className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-paper w-full max-w-lg h-[80vh] supports-[height:100dvh]:h-[80dvh] rounded-card shadow-2xl overflow-hidden flex flex-col">
            <div className="p-5 border-b border-gray-100 bg-white dark:bg-slate-900 dark:border-slate-800">
              <div className="home-hero -mx-5 -mt-5 mb-4 px-5 py-4 flex justify-between items-center text-white">
                <h3 className="font-bold text-lg text-white flex items-center gap-2">
                  <Calendar className="text-orange-200" size={20} />
                  {tr("سجل الأحداث")}
                </h3>
                <button onClick={() => {
                  setIsRecentsOpen(false);
                  if (returnToDashboard) {
                    setIsDashboardOpen(true);
                    setReturnToDashboard(false);
                  }
                  setCustomDateRange({ start: '', end: '' }); // Reset date filter
                  setExpandedEventId(null);
                }} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
                  <X size={20} />
                </button>
              </div>

              {/* Filters */}
              <div className="space-y-1.5">
                {/* Custom Date Range Filter */}
                <div className="flex items-center gap-1 mb-1 bg-gray-50 p-1 rounded-lg border border-gray-100" dir={isEnglish ? 'ltr' : 'rtl'}>
                  <div className="flex items-center gap-1 flex-1">
                    <span className="text-[10px] font-black text-gray-400 shrink-0">{t.dateFrom}</span>
                    <input
                      type="date"
                      value={customDateRange.start}
                      onChange={(e) => setCustomDateRange(prev => ({ ...prev, start: e.target.value }))}
                      className="w-full bg-white border border-gray-200 rounded-md px-1 py-0.5 text-[11px] outline-none focus:border-brand-500 font-bold"
                    />
                  </div>
                  <div className="flex items-center gap-1 flex-1">
                    <span className="text-[10px] font-black text-gray-400 shrink-0">{t.dateTo}</span>
                    <input
                      type="date"
                      value={customDateRange.end}
                      onChange={(e) => setCustomDateRange(prev => ({ ...prev, end: e.target.value }))}
                      className="w-full bg-white border border-gray-200 rounded-md px-1 py-0.5 text-[11px] outline-none focus:border-brand-500 font-bold"
                    />
                  </div>
                  {(customDateRange.start || customDateRange.end) && (
                    <button
                      onClick={() => setCustomDateRange({ start: '', end: '' })}
                      className="p-0.5 text-red-500 hover:bg-red-50 rounded transition shrink-0"
                      title={t.clearDate}
                    >
                      <X size={10} />
                    </button>
                  )}
                </div>

                {/* Date Filter (Top Row) */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5" dir={isEnglish ? 'ltr' : 'rtl'}>
                  {[
                    { id: 'today', label: tr("اليوم") },
                    { id: 'week', label: tr("الأسبوع") },
                    { id: 'month', label: tr("الشهر") },
                    { id: 'year', label: tr("السنة") },
                    { id: 'all', label: tr("الكل") },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setRecentsDateFilter(f.id as any)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-black whitespace-nowrap transition ${recentsDateFilter === f.id ? 'bg-brand-500 text-white shadow-sm' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Type Filter (Second Row) */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5" dir={isEnglish ? 'ltr' : 'rtl'}>
                  {[
                    { id: 'all', label: tr("كافة الأحداث"), icon: LayoutGrid },
                    { id: 'edit', label: tr("تعديلات"), icon: Edit },
                    { id: 'birth', label: tr("ولادات/إضافة"), icon: SYM_ADD },
                    { id: 'death', label: tr("استبعاد/وفيات"), icon: Skull },
                    { id: 'medical', label: tr("علاجات/تحصين"), icon: Syringe },
                    { id: 'expense', label: tr("مصروفات"), icon: Wallet },
                    { id: 'feed', label: tr("إضافة مخزون"), icon: Wheat },
                    { id: 'feed_update', label: tr("تحديث الاستهلاك"), icon: SYM_FEED },
                    { id: 'transfer', label: tr("نقل"), icon: ArrowRightLeft },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setRecentsTypeFilter(f.id as any)}
                      className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-black whitespace-nowrap transition border ${recentsTypeFilter === f.id ? 'bg-brand-500/10 text-brand-500 border-brand-500/30' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'}`}
                    >
                      {f.icon && <f.icon size={9} />}
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {(() => {
                const now = new Date();
                const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const startOfWeek = new Date(now); startOfWeek.setDate(now.getDate() - 7);
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                const startOfYear = new Date(now.getFullYear(), 0, 1);

                const checkDate = (dateStr: string) => {
                  const d = new Date(dateStr);
                  // Custom Range Priority
                  if (customDateRange.start && customDateRange.end) {
                    const start = new Date(customDateRange.start);
                    const end = new Date(customDateRange.end);
                    // Set end date to end of day
                    end.setHours(23, 59, 59, 999);
                    return d >= start && d <= end;
                  }

                  if (recentsDateFilter === 'all') return true;
                  if (recentsDateFilter === 'today') return d >= startOfToday;
                  if (recentsDateFilter === 'week') return d >= startOfWeek;
                  if (recentsDateFilter === 'month') return d >= startOfMonth;
                  if (recentsDateFilter === 'year') return d >= startOfYear;
                  return true;
                };

                // Isolate Data by Barn
                const relevantSheep = selectedGroupId
                // Isolate Data by Barn
                const relevantLogs = getBarnRelevantLogs(selectedGroupId);

                const allEvents = relevantLogs.map(log => {
                  let type = 'other';
                  let icon: React.ElementType = Calendar;
                  let color = 'text-gray-600 bg-gray-50';

                  if (log.action.includes('إضافة حظيرة') || log.action.includes('حظيرة')) {
                    type = 'other';
                    icon = Warehouse;
                    color = 'text-emerald-600 bg-emerald-50';
                  } else if (log.action.includes('تحديث الاستهلاك')) {
                    type = 'feed_update';
                    icon = SYM_FEED;
                    color = 'text-orange-600 bg-orange-50';
                  } else if (log.action.includes('مخزون') || log.action.includes('أعلاف') || log.action.includes('حبوب') || log.action.includes('صنف')) {
                    type = 'feed';
                    icon = SYM_FEED;
                    color = 'text-orange-600 bg-orange-50';
                  } else if (log.action.includes('نقل')) {
                    type = 'transfer';
                    icon = SYM_MOVE;
                    color = 'text-indigo-600 bg-indigo-50';
                  } else if (log.action.includes('مولود')) {
                    type = 'birth';
                    icon = SYM_NEWBORN;
                    color = 'text-pink-600 bg-pink-50';
                  } else if (log.action.includes('إضافة') || log.action.includes('ولادة')) {
                    type = 'birth';
                    icon = log.action.includes('ولادة') ? SYM_BIRTH : SYM_ADD;
                    color = log.action.includes('ولادة') ? 'text-teal-600 bg-teal-50' : 'text-emerald-600 bg-emerald-50';
                  } else if (log.action.includes('حذف') || log.action.includes('استبعاد') || log.action.includes('وفاة') || log.action.includes('نفوق')) {
                    type = 'death';
                    icon = SYM_DEAD;
                    color = 'text-red-600 bg-red-50';
                  } else if (log.action.includes('علاج') || log.action.includes('تحصين') || log.action.includes('تلقيح') || log.action.includes('طبي')) {
                    type = 'medical';
                    icon = SYM_VACCINE;
                    color = 'text-purple-600 bg-purple-50';
                  } else if (log.action.includes('مصروف') || log.action.includes('مبيعات') || log.action.includes('شراء') || log.action.includes('بيع') || log.action.includes('مالي')) {
                    type = 'expense';
                    icon = SYM_COINS;
                    color = 'text-blue-600 bg-blue-50';
                  } else if (log.action.includes('تعديل') || log.action.includes('تحديث')) {
                    type = 'edit';
                    icon = SYM_EDIT;
                    color = 'text-amber-600 bg-amber-50';
                  } else if (log.action.includes('إجهاض') || log.action.includes('إلغاء')) {
                    type = 'other';
                    icon = X;
                    color = 'text-red-600 bg-red-50';
                  }

                  const sheep = log.serialNumber
                    ? (allSheep.find(s => s.serialNumber === log.serialNumber && s.tagColor === (log.tagColor || undefined))
                       || allSheep.find(s => s.serialNumber === log.serialNumber)
                       || allSheep.find(s => s.id === log.serialNumber))
                    : null;
                  const logTagColor = log.tagColor || sheep?.tagColor;
                  const sheepType = sheep?.type;

                  return {
                    id: log.id,
                    type,
                    date: log.timestamp,
                    title: log.action,
                    subtitle: (
                      <span className="flex items-center gap-1.5 flex-wrap mt-1">
                        {log.serialNumber ? (
                          <span className="bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-gray-300 px-1.5 py-0.5 rounded-md text-xs font-black border border-gray-200 dark:border-slate-700 shadow-sm shrink-0">
                            #{log.serialNumber}
                          </span>
                        ) : null}
                        {logTagColor && (
                          <span className="inline-flex flex-col items-center gap-0.5 bg-gray-50 dark:bg-slate-800/50 px-1.5 py-0.5 rounded-md border border-gray-100 dark:border-slate-700 shrink-0">
                            <span
                              className="w-2 h-2 rounded-full inline-block border border-white dark:border-slate-800 shadow-sm"
                              style={{ backgroundColor: logTagColor }}
                            />
                            <span className="text-[10px] text-gray-400 font-black leading-none">{colorNames[logTagColor] || tr("ملون")}</span>
                          </span>
                        )}
                        {sheepType && (
                          <span className="bg-orange-50 text-orange-700 dark:bg-orange-950/20 dark:text-orange-400 px-1.5 py-0.5 rounded-md text-[11px] font-black border border-orange-100/50 dark:border-orange-900/30 shrink-0">
                            {sheepType}
                          </span>
                        )}
                        {can('canViewActivity') && (
                          <span className="text-[11px] text-gray-400">{tr("بواسطة:")} <span className="font-extrabold text-gray-600 dark:text-gray-300">{log.userName}</span></span>
                        )}
                      </span>
                    ),
                    icon,
                    color,
                    details: renderLogDetails(log)
                  };
                })
                .filter(e => checkDate(e.date))
                .filter(e => recentsTypeFilter === 'all' || e.type === recentsTypeFilter)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .slice(0, 100);

                if (allEvents.length === 0) return (
                  <div className="text-center py-20 flex flex-col items-center justify-center opacity-50">
                    <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4 text-gray-400">
                      <Filter size={32} />
                    </div>
                    <p className="text-gray-400 font-bold">{tr("لا توجد نتائج لهذا التصنيف")}</p>
                  </div>
                );

                return allEvents.map((event, idx) => (
                  <div key={`${event.id}_${idx}`} className="flex flex-col bg-white p-4 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition">
                    <div className="flex items-start justify-between w-full">
                       {/* Icon and Titles */}
                       <div className="flex items-start gap-4">
                         <div className={`p-3 rounded-xl ${event.color} shrink-0`}>
                           <event.icon size={20} />
                         </div>
                         <div className="pt-1">
                           <h4 className="font-bold text-gray-800 text-sm mb-1">{event.title}</h4>
                           <div className="text-xs text-gray-500">{event.subtitle}</div>
                         </div>
                       </div>

                       {/* Date Pill */}
                       <div className="bg-gray-50 px-2 py-1.5 rounded-xl flex flex-col items-center shrink-0">
                         <span className="text-[11px] font-bold text-gray-400" dir="ltr">{new Date(event.date).toLocaleDateString('en-GB')}</span>
                         <span className="text-[10px] font-medium text-gray-400 mt-0.5">{new Date(event.date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                       </div>
                    </div>

                    {/* Expanded Details */}
                    {expandedEventId === event.id && event.details && (
                      <div className="mt-4 bg-gray-50 dark:bg-slate-900 rounded-xl p-3 border border-gray-100 dark:border-slate-800">
                        {event.details}
                      </div>
                    )}

                    {/* Toggle Button */}
                    {event.details && (
                      <button
                        onClick={() => setExpandedEventId(expandedEventId === event.id ? null : event.id)}
                        className="mt-3 self-start text-xs font-bold text-orange-500 hover:text-orange-600 transition"
                      >
                         {expandedEventId === event.id ? tr("إخفاء التفاصيل") : tr("عرض التفاصيل")}
                      </button>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Action Menu (Top Right Dropdown) */}
      {
        isActionMenuOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-end p-4 bg-black/20 backdrop-blur-sm" onClick={() => setIsActionMenu(false)}>
            <div className="bg-white w-64 mt-12 rounded-2xl shadow-xl border border-gray-100 overflow-hidden animate-scale-in" dir={isEnglish ? 'ltr' : 'rtl'} onClick={e => e.stopPropagation()}>
              <div className="p-2 space-y-1">
                {can('canViewReports') && <button onClick={() => { setIsActionMenu(false); setIsReportsModalOpen(true); }} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl transition text-gray-700 font-bold text-sm">
                  <FileText size={18} className="text-teal-600" />
                  {tr("التقارير الشاملة")}
                </button>}
                {can('canViewProduction') && (
                  <button onClick={() => { setIsActionMenu(false); setIsStatsModalOpen(true); }} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl transition text-gray-700 font-bold text-sm">
                    <Activity size={18} className="text-purple-600" />
                    {tr("سجل الانتاج و الاحصائيات")}
                  </button>
                )}
                <div className="h-px bg-gray-100 my-1"></div>
                <button onClick={() => { setIsActionMenu(false); setIsDashboardOpen(true); }} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl transition text-gray-700 font-bold text-sm">
                  <LayoutDashboard size={18} className="text-orange-600" />
                  {tr("لوحة التحكم")}
                </button>
                {can('canAddBarns') && <button onClick={() => { setIsActionMenu(false); openAddBarnModal(); }} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl transition text-gray-700 font-bold text-sm">
                  <Sym name="add-barn" size={20} className="text-gray-600" />
                  {tr("إضافة حظيرة")}
                </button>}
              </div>
            </div>
          </div>
        )
      }

      {/* Modals */}
      {isStatsModalOpen && (
      <Suspense fallback={null}>
      <ProductionStats
        isOpen={isStatsModalOpen}
        onClose={() => {
          setIsStatsModalOpen(false);
          setProductionStatsInitialType(null);
          if (returnToDashboard) {
            setIsDashboardOpen(true);
            setReturnToDashboard(false);
          }
        }}
        allSheep={selectedGroupId ? barnSheep : allSheep}
        lineageSheep={allSheep}
        pens={selectedGroupId ? pens.filter(p => p.parentId === selectedGroupId || p.id === selectedGroupId) : pens}
        initialType={productionStatsInitialType}
      />
      </Suspense>
      )}
      {isReportsModalOpen && (
      <Suspense fallback={null}>
      <ReportsModal
        isOpen={isReportsModalOpen}
        onClose={() => {
          setIsReportsModalOpen(false);
          if (returnToDashboard) {
            setIsDashboardOpen(true);
            setReturnToDashboard(false);
          }
        }}
        allSheep={selectedGroupId ? barnSheep : allSheep}
        lineageSheep={allSheep}
        feedItems={selectedGroupId ? feedItems.filter(f => !f.penId || f.penId === selectedGroupId || pens.find(p => p.id === f.penId)?.parentId === selectedGroupId) : feedItems}
        expenses={selectedGroupId ? expenses.filter(e => e.penId === selectedGroupId || pens.find(p => p.id === e.penId)?.parentId === selectedGroupId) : expenses}
        sales={selectedGroupId ? sales.filter(s => s.penId === selectedGroupId || pens.find(p => p.id === s.penId)?.parentId === selectedGroupId) : sales}
        pens={selectedGroupId ? pens.filter(p => p.parentId === selectedGroupId || p.id === selectedGroupId) : pens}
        barnName={selectedGroupId ? pens.find(p => p.id === selectedGroupId)?.name : tr("المزرعة")}
        ownerName={selectedGroupId ? pens.find(p => p.id === selectedGroupId)?.ownerName || ownerName : ownerName}
        canViewFinance={can('canViewFinance')}
        canViewProduction={can('canViewProduction')}
        canViewDeaths={can('canViewDeaths')}
        onShowAlert={showAlert}
        onShowConfirm={showConfirm}
        initialReport={reportsInitialTab}
      />
      </Suspense>
      )}
      <PenModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSave={handleSavePen} initialData={editingPen} isGroupMode={isAddingGroup} />
      <ReorderPensModal isOpen={isReorderPensOpen} onClose={() => setIsReorderPensOpen(false)} pens={pens} selectedGroupId={selectedGroupId} onSave={handleReorderPens} />
      <SheepModal
        isOpen={isSheepModalOpen}
        canChangePen={can('canMoveAnimals')}
        onClose={() => {
          setIsSheepModalOpen(false);
          setNewbornPrefill(undefined);
          if (newbornSaveStartedRef.current) {
            newbornSaveStartedRef.current = false;
          } else if (pendingBirth) {
            showAlert('warning', tr("لم تُؤكَّد الولادة"), tr("ما تم تسجيل المولود، فبقيت الأم #{0} مضرع. أكّد الولادة مرة ثانية وسجّل المولود.", pendingBirth.mother.serialNumber));
            setPendingBirth(null);
          }
        }}
        onSave={async (data, expense) => {
          newbornSaveStartedRef.current = true; // set before the first await, so the onClose that follows sees it
          const birth = pendingBirth;
          const kids = Array.isArray(data) ? data : [data];
          // The newborn always belongs to the mother being confirmed.
          if (birth) kids.forEach(k => { k.motherId = birth.mother.id; });
          const saved = await handleSaveSheep(data, expense, birth ? { newbornOf: birth.mother } : undefined);
          if (birth && saved) await completePendingBirth(birth, kids);
          setPendingBirth(null);
          setNewbornPrefill(undefined);
        }}
        initialData={editingSheep}
        prefill={newbornPrefill}
        penId={selectedPenId || (selectedGroupId ? pens.find(p => p.parentId === selectedGroupId && p.isMain)?.id : '') || ''}
        animalType={selectedGroup?.animalType}
        existingSheep={allSheep}
        pens={pens}
        currentGroupId={selectedGroupId}
        language={appLanguage}
        onMarkAsSold={async (sheep, price, buyer, date) => {
          const sale: Sale = {
            id: generateId(),
            penId: sheep.penId,
            relatedAnimalId: sheep.serialNumber,
            title: tr("بيع حيوان #{0}", sheep.serialNumber),
            amount: price,
            buyer,
            date,
            createdAt: new Date().toISOString(),
            category: 'sheep'
          };
          await handleSaveSale(sale);
          // Delete/Exclude the sheep
          handleDeleteSheep(sheep.id, true);
        }}
        onMarkAsDead={async (sheep, reason, date) => {
          const deathId = generateId();
          const death: Death = {
            id: deathId,
            penId: sheep.penId,
            sheepId: sheep.id,
            serialNumber: sheep.serialNumber,
            type: sheep.type,
            gender: sheep.gender,
            reason,
            date,
            notes: `استبعاد من الحظيرة`,
            createdAt: new Date().toISOString()
          };
          await handleSaveDeath(death);
          // Instead of deletion, move to mortality pen
          if (ownerId) {
            await updateDoc(doc(db, 'farms', ownerId, 'sheep', sheep.id), {
              penId: 'mortality',
              exclusionDate: date
            });
          }
        }}
        onShowAlert={showAlert}
        onShowConfirm={showConfirm}
      />
      <MedicalModal
        isOpen={isMedicalModalOpen}
        onClose={() => { setIsMedicalModalOpen(false); backToCard(); }}
        sheep={allSheep.find(s => s.id === selectedSheepForAction?.id) || selectedSheepForAction}
        onAddRecord={handleAddMedicalRecord}
        onUpdateStatus={async (status) => {
          if (selectedSheepForAction && ownerId) {
            try {
              await updateDoc(doc(db, 'farms', ownerId, 'sheep', selectedSheepForAction.id), { status });
              const statusAr = status === 'healthy' ? 'سليم' : (status === 'sick' ? 'مريض' : 'تحت العلاج');
              logActivity('تحديث الحالة الصحية', `تم تحديث الحالة الصحية للحيوان #${selectedSheepForAction.serialNumber} إلى (${statusAr})`, selectedSheepForAction.serialNumber, selectedSheepForAction.tagColor);
            } catch (e) {
              console.error('Error updating sheep status:', e);
            }
          }
        }}
        defaultStatusOnSave={medicalModalOptions.defaultStatusOnSave}
        allowNoName={medicalModalOptions.allowNoName}
        defaultRecordType={medicalModalOptions.defaultRecordType}
      />
      <MoveSheepModal
        isOpen={isMoveModalOpen}
        onClose={() => {
          setIsMoveModalOpen(false);
          if (bulkMoveFilteredIds) {
            setBulkMoveFilteredIds(null);
            setIsBulkSelectMode(false);
            setSelectedBulkIds(new Set());
          }
          setReturnToCardId(null);
        }}
        onCancel={() => {
          setIsMoveModalOpen(false);
          if (bulkMoveFilteredIds) {
            setBulkMoveFilteredIds(null);
            setIsBulkSelectMode(false);
            setSelectedBulkIds(new Set());
          }
          backToCard();
        }}
        onMove={(targetPenId, reason) => handleMoveSheep(targetPenId, undefined, undefined, reason)}
        currentPenId={selectedPenId || ''}
        availablePens={availablePensForMove}
        breakdown={batchAction && batchAction.action === 'move' ? {
          male: displayedSheep.filter(s => s.type === batchAction.type && s.gender === 'male').length,
          female: displayedSheep.filter(s => s.type === batchAction.type && s.gender === 'female').length
        } : undefined}
      />
      {/* Detail View Modal */}
      {
        viewingSheep && (
          <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setViewingSheep(undefined)}>
            <div onClick={e => e.stopPropagation()} className="w-full max-w-sm">
              {renderDetailCard(viewingSheep)}
            </div>
          </div>
        )
      }

      {/* Reproduction Confirm Modal */}
      {reproductionConfirmState && (() => {
        const closeReproductionConfirmModal = () => {
          setReproductionConfirmState(null);
          setShowMiscarriageInput(false);
          setMiscarriageReason('');
        };

        return (
          <div className="modal-backdrop fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
            <div className="bg-paper rounded-card w-full max-w-sm shadow-2xl overflow-hidden border border-gray-100 dark:bg-slate-900 dark:border-slate-800">
              <div className="p-6 text-center">
                <div className="w-16 h-16 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-4 dark:bg-purple-900/30 dark:text-purple-400">
                  <Baby size={32} />
                </div>

                {showMiscarriageInput ? (
                  <div className="space-y-4 text-start animate-fade-in">
                    <h3 className="text-xl font-black text-gray-800 mb-2 dark:text-white text-center">{tr("إلغاء الحمل (إجهاض)")}</h3>
                    <p className="text-xs font-bold text-gray-500 mb-4 dark:text-gray-400 leading-relaxed text-center">
                      {tr("الرجاء كتابة سبب إلغاء الحمل أو الإجهاض لحفظ التغيير في السجل:")}
                    </p>
                    <textarea
                      value={miscarriageReason}
                      onChange={(e) => setMiscarriageReason(e.target.value)}
                      placeholder={tr("مثال: إجهاض تلقائي، حمل كاذب، حادث سقوط...")}
                      rows={3}
                      className="w-full p-4 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl outline-none focus:ring-2 focus:ring-red-500 transition-all font-bold text-sm text-start resize-none shadow-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          if (!miscarriageReason.trim()) {
                            showAlert('error', tr("خطأ"), tr("يجب كتابة سبب لإلغاء الحمل."));
                            return;
                          }
                          const { sheep } = reproductionConfirmState;
                          try {
                            await updateDoc(doc(db, 'farms', ownerId, 'sheep', sheep.id), {
                              reproductionStatus: 'empty',
                              pregnancyDate: null,
                              expectedBirthDate: null
                            });

                            setViewingSheep(prev => prev ? {
                              ...prev,
                              reproductionStatus: 'empty',
                              pregnancyDate: undefined,
                              expectedBirthDate: undefined
                            } : undefined);

                            await logActivity('إلغاء الحمل (إجهاض)', 'تم إلغاء الحمل للحيوان #' + sheep.serialNumber + ' - السبب: ' + miscarriageReason, sheep.serialNumber, sheep.tagColor);
                            closeReproductionConfirmModal();
                            showAlert('success', tr("تم إلغاء الحمل"), tr("تم إلغاء الحمل وتسجيل السبب بنجاح."));
                          } catch (e) { console.error(e); }
                        }}
                        className="flex-1 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs transition shadow-lg text-center"
                      >
                        {tr("تأكيد الإلغاء")}
                      </button>
                      <button
                        onClick={() => {
                          setShowMiscarriageInput(false);
                          setMiscarriageReason('');
                        }}
                        className="flex-1 py-3.5 rounded-xl bg-gray-100 text-gray-500 font-black text-xs hover:bg-gray-200 transition dark:bg-slate-800 dark:text-gray-400 dark:hover:bg-slate-700 text-center"
                      >
                        {tr("تراجع")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="text-xl font-black text-gray-800 mb-2 dark:text-white">{tr("تأكيد حالة الإنجاب")}</h3>
                    <p className="text-sm font-bold text-gray-500 mb-6 dark:text-gray-400 leading-relaxed">
                      {reproductionConfirmState.currentStatus === 'empty' ? tr("سيتم تغيير الحالة إلى (مضرع) لمدة 5 أشهر تقريباً.") :
                       reproductionConfirmState.currentStatus === 'pregnant' ? tr("سيتم تغيير الحالة إلى (أم) لبدء فترة حضانة الرضيع (3 أشهر).") :
                       tr("سيتم إعادة الحيوان إلى حالة (غير مضرع).")}
                    </p>

                    {(reproductionConfirmState.nextStatus === 'pregnant' || reproductionConfirmState.nextStatus === 'mother') && (
                      <div className="mb-5 text-start space-y-1">
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                          {reproductionConfirmState.nextStatus === 'pregnant' ? tr("تاريخ التلقيح / الحمل") : tr("تاريخ الولادة")}
                        </label>
                        <input
                          type="date"
                          value={reproductionDate}
                          onChange={(e) => setReproductionDate(e.target.value)}
                          max={new Date().toISOString().split('T')[0]}
                          className="w-full h-[40px] px-3 bg-white text-gray-900 border border-gray-200 rounded-xl focus:ring-1 focus:ring-purple-500 focus:bg-white outline-none transition-all font-bold text-center text-sm shadow-sm"
                        />
                      </div>
                    )}

                    <div className="flex flex-col gap-3">
                      <button
                        onClick={async () => {
                          const { sheep, nextStatus, expectedDurationDays } = reproductionConfirmState;
                          if (nextStatus === 'mother') {
                            // A birth is confirmed by registering the newborn; the mother changes only after it is saved.
                            setPendingBirth({ mother: sheep, date: reproductionDate });
                            setNewbornPrefill({ motherId: sheep.id, birthDate: reproductionDate, type: sheep.type, penId: sheep.penId, motherSerial: sheep.serialNumber, requiredBirth: true });
                            setViewingSheep(undefined);
                            setEditingSheep(undefined);
                            closeReproductionConfirmModal();
                            setIsSheepModalOpen(true);
                            return;
                          }
                          try {
                            let updates: any = { reproductionStatus: nextStatus };
                            const selDate = new Date(reproductionDate);
                            if (nextStatus === 'pregnant') {
                              updates.pregnancyDate = selDate.toISOString();
                              updates.expectedBirthDate = new Date(selDate.getTime() + expectedDurationDays * 24 * 60 * 60 * 1000).toISOString();
                            } else if (nextStatus === 'mother') {
                              updates.lactationStartDate = selDate.toISOString();
                              updates.lastBirthDate = selDate.toISOString();
                            } else if (nextStatus === 'empty') {
                              updates.lactationStartDate = null;
                              updates.pregnancyDate = null;
                              updates.expectedBirthDate = null;
                              updates.weaningDate = new Date().toISOString();
                            }

                            await updateDoc(doc(db, 'farms', ownerId, 'sheep', sheep.id), updates);
                            setViewingSheep(prev => prev ? { ...prev, ...updates } : undefined);

                            if (nextStatus === 'pregnant') {
                              logActivity('تأكيد حمل', `تم تسجيل حالة حمل للحيوان #${sheep.serialNumber}`, sheep.serialNumber, sheep.tagColor);
                            } else if (nextStatus === 'empty') {
                              logActivity('فطام / إنهاء حضانة', `تم إنهاء حضانة ونقل الأنثى #${sheep.serialNumber} للحالة العادية`, sheep.serialNumber, sheep.tagColor);
                            }

                            closeReproductionConfirmModal();
                          } catch (e) { console.error(e); }
                        }}
                        className="w-full py-3.5 rounded-2xl bg-brand-600 text-white font-bold text-sm hover:bg-brand-700 transition shadow-brand dark:bg-orange-500 dark:text-slate-950"
                      >
                        {reproductionConfirmState.nextStatus === 'mother' ? tr("التالي: سجّل المولود") : tr("تأكيد")} {reproductionConfirmState.nextStatus === 'pregnant' ? tr("الحمل") : reproductionConfirmState.nextStatus === 'mother' ? '' : tr("إنهاء الحضانة")}
                      </button>

                      {reproductionConfirmState.currentStatus === 'pregnant' && (
                        <button
                          onClick={() => setShowMiscarriageInput(true)}
                          className="w-full py-4 rounded-2xl bg-red-50 text-red-700 border border-red-200 font-black text-sm hover:bg-red-100 transition dark:bg-red-900/20 dark:border-red-900 dark:text-red-400"
                        >
                          {tr("إلغاء الحمل (إجهاض / حمل كاذب)")}
                        </button>
                      )}

                      <button
                        onClick={closeReproductionConfirmModal}
                        className="w-full py-4 rounded-2xl bg-gray-100 text-gray-500 font-black text-sm hover:bg-gray-200 transition dark:bg-slate-800 dark:text-gray-400 dark:hover:bg-slate-700"
                      >
                        {tr("إلغاء")}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {isSettingsOpen && (
      <Suspense fallback={null}>
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        language={appLanguage}
        setLanguage={(lang) => { setAppLanguage(lang); switchLanguage(lang); }}
        theme={appTheme}
        setTheme={setAppTheme}
        currentUser={currentUser}
        onUpdateProfile={handleUpdateProfile}
        onVerifyPassword={verifyCurrentPassword}
        onSendPasswordReset={handleSendPasswordReset}
        onSavePushPrefs={currentUser ? (prefs) => savePushPrefs(currentUser.id, prefs) : undefined}
        onSavePushHour={currentUser ? (hour) => savePushHour(currentUser.id, hour) : undefined}
        onShowAlert={showAlert}
        onTestNotifications={handleTestNotifications}
      />
      </Suspense>
      )}

      {isOwner && isWorkerManageOpen && (
        <Suspense fallback={null}>
        <WorkerManageModal
          isOpen={isWorkerManageOpen}
          onClose={() => {
            setIsWorkerManageOpen(false);
            if (returnToDashboard) {
              setIsDashboardOpen(true);
              setReturnToDashboard(false);
            }
          }}
          users={users}
          onAddWorker={handleRegisterWorker}
          onUpdateWorker={handleUpdateWorkerPermissions}
          onDeleteWorker={handleDeleteWorker}
          onResetWorkerPassword={handleResetWorkerPassword}
          pens={pens}
          onShowAlert={showAlert}
          onShowConfirm={showConfirm}
        />
        </Suspense>
      )}

      <DeathsModal
        isOpen={isDeathsModalOpen}
        onClose={() => {
          setIsDeathsModalOpen(false);
          if (returnToDashboard) {
            setIsDashboardOpen(true);
            setReturnToDashboard(false);
          }
        }}
        onBack={() => {
          setIsDeathsModalOpen(false);
          setIsDashboardOpen(true);
          setReturnToDashboard(false);
        }}
        deaths={allSheep.filter(s => s.penId?.includes('mortality'))}
        allSheep={allSheep}
        pens={pens}
        onDelete={(id) => handleDeleteSheep(id)}
        isOwner={can('canDeleteAnimals')}
        barnName={selectedGroupId ? pens.find(p => p.id === selectedGroupId)?.name : tr("المزرعة")}
      />

      {/* Worker Activity Log Modal */}
      {isWorkerActivityOpen && isOwner && (
        <div className="modal-backdrop fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
          <div className="bg-paper w-full max-w-xl h-[85vh] supports-[height:100dvh]:h-[85dvh] rounded-sheet shadow-2xl overflow-hidden flex flex-col dark:bg-slate-950">
            <div className="p-5 border-b border-gray-100 bg-white dark:bg-slate-900 dark:border-slate-800 shrink-0">
              <div className="home-hero -mx-5 -mt-5 mb-4 px-5 py-4 flex justify-between items-center text-white">
                <h3 className="font-bold text-lg text-white flex items-center gap-2">
                  <History className="text-orange-200" size={20} />
                  {tr("سجل العمال")}
                </h3>
                <button onClick={() => {
                  setIsWorkerActivityOpen(false);
                  if (returnToDashboard) {
                    setIsDashboardOpen(true);
                    setReturnToDashboard(false);
                  }
                  setWorkerFilter('all');
                }} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition">
                  <X size={20} />
                </button>
              </div>

              {/* Filters for Worker Activity Log */}
              <div className="space-y-3">
                {/* Worker Filter */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" dir={isEnglish ? 'ltr' : 'rtl'}>
                  <button
                    onClick={() => setWorkerFilter('all')}
                    className={`px-4 py-1.5 rounded-full text-xs font-black transition whitespace-nowrap border ${workerFilter === 'all' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-gray-400 border-gray-100 dark:bg-slate-800 dark:border-slate-700'}`}
                  >
                    {tr("جميع العمال")}
                  </button>
                  {users.filter(u => u.role === 'worker').map(w => (
                    <button
                      key={w.id}
                      onClick={() => setWorkerFilter(w.id)}
                      className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-black transition whitespace-nowrap border ${workerFilter === w.id ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-gray-400 border-gray-100 dark:bg-slate-800 dark:border-slate-700'}`}
                    >
                      <Users size={10} />
                      {w.name}
                    </button>
                  ))}
                </div>

                {/* Date Filters */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" dir={isEnglish ? 'ltr' : 'rtl'}>
                   {[
                     { id: 'today', label: tr("اليوم") },
                     { id: 'week', label: tr("الأسبوع") },
                     { id: 'month', label: tr("الشهر") },
                     { id: 'year', label: tr("السنة") },
                   ].map(f => (
                     <button
                       key={f.id}
                       onClick={() => setWorkerDateFilter(f.id as any)}
                       className={`px-4 py-1.5 rounded-full text-xs font-black transition whitespace-nowrap border ${workerDateFilter === f.id ? 'bg-gray-800 text-white border-gray-800 dark:bg-gray-100 dark:text-gray-900' : 'bg-white text-gray-400 border-gray-100 dark:bg-slate-800 dark:border-slate-700'}`}
                     >
                       {f.label}
                     </button>
                   ))}
                </div>

                {/* Type Filters */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" dir={isEnglish ? 'ltr' : 'rtl'}>
                  {[
                    { id: 'all', label: tr("كافة الأحداث"), icon: LayoutGrid },
                    { id: 'edit', label: tr("تعديلات"), icon: Edit },
                    { id: 'birth', label: tr("ولادات/إضافة"), icon: SYM_ADD },
                    { id: 'death', label: tr("استبعاد/وفيات"), icon: Skull },
                    { id: 'medical', label: tr("علاجات/تحصين"), icon: Syringe },
                    { id: 'expense', label: tr("مصروفات"), icon: Wallet },
                    { id: 'feed', label: tr("إضافة مخزون"), icon: Wheat },
                    { id: 'feed_update', label: tr("تحديث الاستهلاك"), icon: SYM_FEED },
                    { id: 'transfer', label: tr("نقل"), icon: ArrowRightLeft },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setWorkerActivityFilter(f.id as any)}
                      className={`flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-black whitespace-nowrap transition border ${workerActivityFilter === f.id ? 'bg-brand-600 text-white border-brand-600 shadow-sm dark:bg-orange-500 dark:border-orange-500 dark:text-slate-950' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300'}`}
                    >
                      {f.icon && <f.icon size={16} />}
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-8 pt-3 custom-scrollbar relative">
              {(() => {
                const now = new Date();
                const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                const startOfYear = new Date(now.getFullYear(), 0, 1);

                const filteredLogs = getBarnRelevantLogs(selectedGroupId)
                  .filter(l => l.userRole === 'worker')
                  .filter(l => workerFilter === 'all' || l.userId === workerFilter)
                  .filter(l => {
                    const logDate = new Date(l.timestamp);
                    if (workerDateFilter === 'today') return logDate >= startOfDay;
                    if (workerDateFilter === 'week') return logDate >= startOfWeek;
                    if (workerDateFilter === 'month') return logDate >= startOfMonth;
                    if (workerDateFilter === 'year') return logDate >= startOfYear;
                    return true;
                  })
                  .filter(l => {
                    if (workerActivityFilter === 'all') return true;
                    let type = 'other';
                    if (l.action.includes('إضافة حظيرة') || l.action.includes('حظيرة')) {
                      type = 'other';
                    } else if (l.action.includes('تحديث الاستهلاك')) {
                      type = 'feed_update';
                    } else if (l.action.includes('مخزون') || l.action.includes('أعلاف') || l.action.includes('حبوب') || l.action.includes('صنف')) {
                      type = 'feed';
                    } else if (l.action.includes('نقل')) {
                      type = 'transfer';
                    } else if (l.action.includes('إضافة') || l.action.includes('ولادة') || l.action.includes('مولود')) {
                      type = 'birth';
                    } else if (l.action.includes('حذف') || l.action.includes('استبعاد') || l.action.includes('وفاة') || l.action.includes('نفوق')) {
                      type = 'death';
                    } else if (l.action.includes('علاج') || l.action.includes('تحصين') || l.action.includes('تلقيح') || l.action.includes('طبي')) {
                      type = 'medical';
                    } else if (l.action.includes('مصروف') || l.action.includes('مبيعات') || l.action.includes('شراء') || l.action.includes('بيع') || l.action.includes('مالي')) {
                      type = 'expense';
                    } else if (l.action.includes('تعديل') || l.action.includes('تحديث')) {
                      type = 'edit';
                    } else if (l.action.includes('إجهاض') || l.action.includes('إلغاء')) {
                      type = 'other';
                    }
                    return workerActivityFilter === type;
                  });

                if (filteredLogs.length === 0) return (
                  <div className="text-center py-20 text-gray-400">
                    <History size={64} className="mx-auto mb-4 opacity-10" />
                    <p className="text-sm font-bold">{tr("لا توجد أحداث مسجلة حالياً")}</p>
                  </div>
                );

                const getActionInfo = (action: string) => {
                  if (action.includes('إضافة حظيرة') || action.includes('حظيرة')) return { icon: Warehouse, tile: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-400/10' };
                  if (action.includes('تحديث الاستهلاك') || action.includes('مخزون') || action.includes('أعلاف') || action.includes('حبوب') || action.includes('صنف')) return { icon: SYM_FEED, tile: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-400/10' };
                  if (action.includes('نقل')) return { icon: SYM_MOVE, tile: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-400/10' };
                  if (action.includes('مولود')) return { icon: SYM_NEWBORN, tile: 'text-pink-600 bg-pink-50 dark:text-pink-300 dark:bg-pink-400/10' };
                  if (action.includes('ولادة')) return { icon: SYM_BIRTH, tile: 'text-teal-700 bg-teal-50 dark:text-teal-300 dark:bg-teal-400/10' };
                  if (action.includes('إضافة')) return { icon: SYM_ADD, tile: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-400/10' };
                  if (action.includes('حذف') || action.includes('استبعاد') || action.includes('وفاة') || action.includes('نفوق')) return { icon: SYM_DEAD, tile: 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-400/10' };
                  if (action.includes('علاج') || action.includes('تحصين') || action.includes('تلقيح') || action.includes('طبي')) return { icon: SYM_VACCINE, tile: 'text-purple-700 bg-purple-50 dark:text-purple-300 dark:bg-purple-400/10' };
                  if (action.includes('مصروف') || action.includes('مبيعات') || action.includes('شراء') || action.includes('بيع') || action.includes('مالي')) return { icon: SYM_COINS, tile: 'text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-400/10' };
                  if (action.includes('تعديل') || action.includes('تحديث')) return { icon: Edit, tile: 'text-orange-700 bg-orange-50 dark:text-orange-300 dark:bg-orange-400/10' };
                  return { icon: History, tile: 'text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-slate-800' };
                };
                // group by day: "اليوم", "أمس", then the date
                const dayKey = (t: string) => new Date(t).toDateString();
                const today = new Date().toDateString();
                const yesterday = new Date(Date.now() - 86400000).toDateString();
                const dayLabel = (t: string) => {
                  const k = dayKey(t);
                  if (k === today) return tr("اليوم");
                  if (k === yesterday) return tr("أمس");
                  return new Date(t).toLocaleDateString(appLocale, { weekday: 'long', day: 'numeric', month: 'long', numberingSystem: 'latn' });
                };
                const groups: { label: string; logs: typeof filteredLogs }[] = [];
                filteredLogs.forEach(l => {
                  const label = dayLabel(l.timestamp);
                  const last = groups[groups.length - 1];
                  if (last && last.label === label) last.logs.push(l); else groups.push({ label, logs: [l] });
                });

                return (
                  <div className="space-y-6" dir={isEnglish ? 'ltr' : 'rtl'}>
                    {groups.map(g => (
                      <section key={g.label}>
                        <div className="sticky top-0 z-10 -mx-1 px-1 py-1.5 mb-2 bg-paper/95 backdrop-blur dark:bg-slate-950/95 flex items-center gap-2">
                          <h4 className="text-xs font-black text-gray-700 dark:text-gray-200">{g.label}</h4>
                          <span className="text-[11px] font-bold text-gray-400 tabular-nums">{g.logs.length}</span>
                          <span className="flex-1 h-px bg-gray-200 dark:bg-slate-800" />
                        </div>
                        <div className="space-y-2.5">
                          {g.logs.map(log => {
                            const { icon: ActionIcon, tile } = getActionInfo(log.action);
                            const timeStr = new Date(log.timestamp).toLocaleTimeString(appLocale, { hour: 'numeric', minute: '2-digit', numberingSystem: 'latn' });
                            const sheep = log.serialNumber
                              ? (allSheep.find(s => s.serialNumber === log.serialNumber && s.tagColor === (log.tagColor || undefined))
                                 || allSheep.find(s => s.serialNumber === log.serialNumber)
                                 || allSheep.find(s => s.id === log.serialNumber))
                              : null;
                            const logTagColor = log.tagColor || sheep?.tagColor;
                            return (
                              <article key={log.id} className="flex gap-3 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm">
                                <span className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${tile}`}>
                                  <ActionIcon size={20} />
                                </span>
                                <div className="flex-1 min-w-0 text-start">
                                  <div className="flex items-start justify-between gap-2">
                                    <h5 className="font-black text-sm text-gray-900 dark:text-gray-100 leading-snug">{tr(log.action)}</h5>
                                    <time className="text-[11px] font-bold text-gray-400 tabular-nums shrink-0 mt-0.5">{timeStr}</time>
                                  </div>
                                  {log.detail && <p className="text-[12.5px] text-gray-600 dark:text-gray-400 leading-relaxed mt-1">{log.detail}</p>}
                                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-600 bg-gray-100 dark:bg-slate-800 dark:text-gray-300 px-2 py-0.5 rounded-md">
                                      <Users size={12} /> {log.userName}
                                    </span>
                                    {logTagColor && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500 bg-gray-100 dark:bg-slate-800 dark:text-gray-400 px-2 py-0.5 rounded-md">
                                        <span className="w-2 h-2 rounded-full border border-black/10" style={{ backgroundColor: logTagColor }} />
                                        {colorNames[logTagColor] || tr("ملون")}
                                      </span>
                                    )}
                                    <button
                                      onClick={() => setExpandedActivityId(expandedActivityId === log.id ? null : log.id)}
                                      className="ms-auto text-xs font-bold text-brand-600 dark:text-orange-400 hover:underline py-1"
                                      aria-expanded={expandedActivityId === log.id}
                                    >
                                      {expandedActivityId === log.id ? tr("إخفاء التفاصيل") : tr("عرض التفاصيل")}
                                    </button>
                                  </div>
                                  {expandedActivityId === log.id && <div className="mt-3">{renderLogDetails(log)}</div>}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
      <TypeAgeStatsModal
        isOpen={isTypeAgeStatsOpen}
        onClose={() => setIsTypeAgeStatsOpen(false)}
        sheep={barnSheep}
        onSelectBreed={(breed) => {
          setIsTypeAgeStatsOpen(false);
          setProductionStatsInitialType(breed);
          setIsStatsModalOpen(true);
        }}
      />

      <CustomAlert
        isOpen={alertConfig.isOpen}
        type={alertConfig.type}
        title={alertConfig.title}
        message={alertConfig.message}
        onConfirm={alertConfig.onConfirm}
        onCancel={alertConfig.onCancel}
        confirmLabel={alertConfig.confirmLabel}
        cancelLabel={alertConfig.cancelLabel}
      />
      {isChatOpen && (
      <Suspense fallback={null}>
      <ChatModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        currentUser={currentUser}
        users={users}
      />
      </Suspense>
      )}

    </div>
  );
}

export default App;
