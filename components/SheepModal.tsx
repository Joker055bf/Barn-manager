import React, { useState, useEffect, useRef } from 'react';
import { X, Save, Calculator, Check, Hash, ChevronDown, Tag, ShoppingBag } from 'lucide-react';
import { Skull, Baby, Calendar } from './symIcons';
import { Sheep, SheepType, Pen } from '../types';
import { CustomDatePicker } from './CustomDatePicker';
import { getAnimalMetadata, generateId } from '../utils/animalHelpers';
import { CustomSelect } from './CustomSelect';
import { Sym } from './Sym';
import { translations } from '../constants/translations';

import { tr, isEnglish } from '../constants/i18n';

interface SheepModalProps {
  isOpen: boolean;
  /** نقل رأس: without it, editing an animal can't change its section. */
  canChangePen?: boolean;
  onClose: () => void;
  onSave: (sheep: Sheep | Sheep[], expense?: { amount: number, date: string }) => void;
  initialData?: Sheep;
  penId: string;
  animalType?: string;
  existingSheep?: Sheep[];
  currentGroupId?: string | null;
  pens?: Pen[];
  onMarkAsSold?: (sheep: Sheep, price: number, buyer: string, date: string) => Promise<void>;
  onMarkAsDead?: (sheep: Sheep, reason: string, date: string) => Promise<void>;
  language?: 'ar' | 'en';
  onShowAlert?: (type: any, title: string, message: string) => void;
  onShowConfirm?: (title: string, message: string, onConfirm: () => void) => void;
  /** New animal with these fields filled in (e.g. a newborn right after "confirm birth"). Ignored when editing. */
  prefill?: { motherId?: string; birthDate?: string; type?: string; penId?: string; motherSerial?: string; requiredBirth?: boolean };
}

export const SheepModal: React.FC<SheepModalProps> = ({
  isOpen, canChangePen = true, onClose, onSave, initialData, penId, animalType = 'sheep', existingSheep = [], pens = [], currentGroupId, onMarkAsSold, onMarkAsDead, language = 'ar',
  onShowAlert, onShowConfirm, prefill
}) => {
  const t = translations[language];

  // ... (existing code omitted) ...

  // ... (inside the return statement, finding the relevant blocks to keep context, but replace_file_content replaces contiguous blocks)
  // I need to use MultiReplace because the Prop Interface change is at the top, and the usage is down below.
  // Or I can just make two separate calls or use multi_replace_file_content.
  // I will use multi_replace_file_content.

  // Standard Fields
  const [serialNumber, setSerialNumber] = useState('');
  const [type, setType] = useState<SheepType | ''>('');
  const [gender, setGender] = useState<'male' | 'female'>('female');
  const [birthDate, setBirthDate] = useState(new Date().toISOString().split('T')[0]);
  const [includeBirthDate, setIncludeBirthDate] = useState(false);
  const [ageString, setAgeString] = useState('');
  const [fatherId, setFatherId] = useState('');
  const [motherId, setMotherId] = useState('');
  const [notes, setNotes] = useState('');
  const [tagColor, setTagColor] = useState<string>('');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [selectedPenId, setSelectedPenId] = useState(penId);
  const [motherSearchQuery, setMotherSearchQuery] = useState('');
  const [fatherSearchQuery, setFatherSearchQuery] = useState('');
  // Batch Fields (for Chickens/Pigeons)
  const [count, setCount] = useState<number>(1); // Single count for batch
  const [source, setSource] = useState<'born' | 'purchase'>('born');
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);

  const metadata = getAnimalMetadata(animalType);
  const isBatchMode = ['chickens', 'pigeons', 'ducks', 'quail', 'turkeys', 'guinea fowl', 'دجاج', 'حمام', 'بط', 'سمان'].some(t => animalType?.includes(t));
  // Check against Arabic string 'إبل' or English 'camels'
  const isCamels = animalType === 'camels' || animalType === 'camel' || animalType === 'إبل';
  // Default to sheep if not batch (bird) and not camel
  const isSheep = !isBatchMode && !isCamels;
  const colorInputRef = useRef<HTMLInputElement>(null);

  const colorNames: { [key: string]: string } = {
    '#EF4444': tr('أحمر'),
    '#F59E0B': tr('برتقالي'),
    '#10B981': tr('أخضر'),
    '#3B82F6': tr('أزرق'),
    '#6366F1': tr('نيلي'),
    '#8B5CF6': tr('بنفسجي'),
    '#EC4899': tr('وردي'),
    '#FACC15': tr('أصفر')
  };

  useEffect(() => {
    if (colorInputRef.current) {
      colorInputRef.current.setCustomValidity('');
    }
  }, [tagColor]);

  useEffect(() => {
    if (initialData) {
      setSerialNumber(initialData.serialNumber);
      setType(initialData.type);
      setGender(initialData.gender);
      setBirthDate(initialData.birthDate);
      setIncludeBirthDate(!!initialData.birthDate);
      setFatherId(initialData.fatherId || '');
      setMotherId(initialData.motherId || '');
      setNotes(initialData.notes || '');

      let initialTagColor = initialData.tagColor || '';
      if (!initialTagColor && initialData.color) {
        const cleaned = initialData.color.trim();
        if (cleaned.startsWith('#')) {
          initialTagColor = cleaned;
        } else {
          const hex = cleaned.toUpperCase();
          const matched = Object.keys(colorNames).find(k => k.toUpperCase().includes(hex) || hex.includes(k.toUpperCase().replace('#', '')));
          if (matched) {
            initialTagColor = matched;
          } else if (cleaned.length === 6 && /^[0-9A-F]{6}$/i.test(cleaned)) {
            initialTagColor = '#' + cleaned;
          }
        }
      }
      setTagColor(initialTagColor);
      setNickname(initialData.nickname || '');
      setColor(initialTagColor);
      setSelectedPenId(initialData.penId);
      calculateAge(initialData.birthDate);

      // Resolve Parent Search Queries
      if (initialData.motherId) {
        const mother = existingSheep.find(s => s.id === initialData.motherId || s.serialNumber === initialData.motherId);
        setMotherSearchQuery(mother ? mother.serialNumber : initialData.motherId);
        // If it was a legacy serial number link, try to upgrade to UUID if unique
        if (mother && mother.id !== initialData.motherId) {
          // We don't auto-upgrade here to avoid side effects, but the UI will show the match
          setMotherId(mother.id); // Auto-select if found by ID logic? No, keep as is or let user select.
          // Actually, better to just set the ID if we found a match to ensure consistency
          if (existingSheep.filter(s => s.serialNumber === initialData.motherId).length === 1) {
            setMotherId(mother.id);
          }
        }
      }
      if (initialData.fatherId) {
        const father = existingSheep.find(s => s.id === initialData.fatherId || s.serialNumber === initialData.fatherId);
        setFatherSearchQuery(father ? father.serialNumber : initialData.fatherId);
        if (father && father.id !== initialData.fatherId) {
          if (existingSheep.filter(s => s.serialNumber === initialData.fatherId).length === 1) {
            setFatherId(father.id);
          }
        }
      }

      // Initialize Source
      if (initialData.source) {
        setSource(initialData.source);
      } else if (initialData.motherId || initialData.fatherId) {
        setSource('born');
      } else {
        setSource('born');
      }

    } else {
      resetForm();
      if (prefill) {
        if (prefill.motherId) {
          setMotherId(prefill.motherId);
          const mother = existingSheep.find(s => s.id === prefill.motherId);
          setMotherSearchQuery(mother ? mother.serialNumber : prefill.motherId);
        }
        if (prefill.type) setType(prefill.type as SheepType);
        if (prefill.birthDate) {
          setBirthDate(prefill.birthDate);
          setIncludeBirthDate(true);
        }
        if (prefill.penId) setSelectedPenId(prefill.penId);
        setSource('born');
      }
    }
  }, [initialData, isOpen, prefill]);

  // Calculate age whenever birthDate changes
  useEffect(() => {
    calculateAge(birthDate);
  }, [birthDate]);

  // Auto-generate next available serial number when type and color change
  useEffect(() => {
    if (type && tagColor && !isBatchMode && !serialNumber) {
      if (initialData && initialData.type === type && initialData.tagColor === tagColor) {
        return; // Keep original serial number if editing and type/color haven't changed
      }

      // Excluded/sold animals count too, so a new animal never gets a number an old one had.
      const matchingAnimals = existingSheep.filter(
        (s) => s.type === type && (s.tagColor || '') === tagColor && s.id !== initialData?.id
      );

      let maxNum = 0;
      matchingAnimals.forEach((s) => {
        const num = parseInt(s.serialNumber || '0', 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      });

      const nextNum = String(maxNum + 1).padStart(3, '0');
      setSerialNumber(nextNum);
    }
  }, [type, tagColor, isBatchMode, existingSheep, initialData]);

  const calculateAge = (dateStr: string) => {
    if (!dateStr) {
      setAgeString('');
      return;
    }
    const birth = new Date(dateStr);
    const now = new Date();

    let years = now.getFullYear() - birth.getFullYear();
    let months = now.getMonth() - birth.getMonth();
    let days = now.getDate() - birth.getDate();

    if (days < 0) {
      months--;
      // Get days in previous month
      const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years--;
      months += 12;
    }

    if (years < 0) {
      setAgeString(t.invalidDate);
      return;
    }

    let parts = [];
    if (years > 0) parts.push(`${years} ${t.year}`);
    if (months > 0) parts.push(`${months} ${t.month}`);
    if (days > 0) parts.push(`${days} ${t.day}`);

    if (parts.length === 0) {
      setAgeString(t.today);
    } else {
      setAgeString(parts.join(language === 'ar' ? ' و ' : ' & '));
    }
  };

  const resetForm = () => {
    setSerialNumber('');
    setType('');
    setGender('female');
    setBirthDate(new Date().toISOString().split('T')[0]);
    setIncludeBirthDate(false);
    setAgeString('');
    setFatherId('');
    setMotherId('');
    setNotes('');
    setTagColor('');
    setNickname('');
    setColor('');
    setSelectedPenId(penId);
    setCount(1);
    setMotherSearchQuery('');
    setFatherSearchQuery('');
    setFatherSearchQuery('');
    setSource('born');
    setPurchaseAmount('');
    setPurchaseDate(new Date().toISOString().split('T')[0]);
  };

  const [isSelling, setIsSelling] = useState(false);
  const [isReportingDeath, setIsReportingDeath] = useState(false);
  const [actionPrice, setActionPrice] = useState('');
  const [actionBuyer, setActionBuyer] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionDate, setActionDate] = useState(new Date().toISOString().split('T')[0]);

  const handleQuickSale = async () => {
    if (!initialData || !onMarkAsSold || !actionPrice) return;
    await onMarkAsSold(initialData, Number(actionPrice), actionBuyer, actionDate);
    onClose();
  };

  const handleQuickDeath = async () => {
    if (!initialData || !onMarkAsDead || !actionReason) return;
    await onMarkAsDead(initialData, actionReason, actionDate);
    onClose();
  };

  const getSheepLocation = (serial: string) => {
    if (!serial) return '';
    const sheep = existingSheep.find(s => s.serialNumber === serial);
    if (!sheep) return '';
    const pen = pens.find(p => p.id === sheep.penId);
    return pen ? pen.name : 'غير معروف';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isBatchMode && !initialData) {
      if (!type) {
        if (onShowAlert) onShowAlert('warning', tr("تنبيه"), tr("الرجاء اختيار النوع"));
        return;
      }
      const newAnimals: Sheep[] = [];
      const baseDate = new Date().toISOString();

      // Generate Batch
      const genderPrefix = gender === 'male' ? 'M' : 'F';

      for (let i = 0; i < count; i++) {
        newAnimals.push({
          id: generateId(),
          penId: selectedPenId,
          serialNumber: `${genderPrefix}-${Date.now()}-${i}`,
          type: type,
          gender: gender, // Use selected gender
          birthDate: includeBirthDate ? (birthDate || baseDate) : '', // Empty if optional
          notes,
          medicalRecords: []
        });
      }

      if (newAnimals.length > 0) {
        onSave(newAnimals);
        onClose();
        resetForm();
      }
      return;
    }

    // Standard Single Save. When adding, everything is required except the nickname and the
    // father's number (CustomSelect fields aren't native inputs, so they're checked here).
    if (!initialData) {
      const missing: string[] = [];
      if (!selectedPenId) missing.push(tr("القسم"));
      if (!type) missing.push(tr("النوع"));
      if (!tagColor) missing.push(tr("الشارة"));
      if (!serialNumber.trim()) missing.push(tr("الرقم"));
      if (!birthDate) missing.push(tr("تاريخ الميلاد"));
      if (isSheep && source === 'born' && !motherId && !motherSearchQuery.trim()) missing.push(tr("رقم الأم"));
      if (missing.length > 0) {
        if (onShowAlert) onShowAlert('warning', tr("أكمل البيانات"), tr("هذي الخانات مطلوبة: {0}", missing.join('، ')));
        return;
      }
    }

    // Validation: Check for duplicate Serial Number + Tag Color
    if (existingSheep.length > 0) {
      const duplicateSheep = existingSheep.find(s =>
        s.id !== (initialData?.id) && // Exclude self if editing
        !s.exclusionDate && // Only active
        !s.penId.includes('mortality') && // Only active
        !s.penId.includes('sold') && // Only active
        s.serialNumber === serialNumber &&
        (s.tagColor || '') === (tagColor || '') &&
        s.type === type // Only duplicate if same type
      );

      if (duplicateSheep) {
        if (onShowAlert) onShowAlert('error', tr("خطأ"), tr("يوجد حيوان نشط بنفس الرقم التسلسلي ولون العلامة. الرجاء تغيير أحدهما."));
        return;
      }
    }

    // Resolve IDs if not set but unique match exists, otherwise use raw text
    let finalMotherId = motherId;
    let finalFatherId = fatherId;

    if (isSheep) {
      if (!motherId && motherSearchQuery) {
        const matches = existingSheep.filter(s =>
          s.serialNumber === motherSearchQuery &&
          s.gender === 'female' &&
          s.type === type &&
          !s.penId.includes('mortality')
        );
        if (matches.length === 1) finalMotherId = matches[0].id;
        else finalMotherId = motherSearchQuery;
      }
      if (!fatherId && fatherSearchQuery) {
        const matches = existingSheep.filter(s =>
          s.serialNumber === fatherSearchQuery &&
          s.gender === 'male' &&
          s.type === type &&
          !s.penId.includes('mortality')
        );
        if (matches.length === 1) finalFatherId = matches[0].id;
        else finalFatherId = fatherSearchQuery;
      }
    }

    const sheepData: Sheep = {
      ...initialData,
      id: initialData ? initialData.id : generateId(),
      penId: selectedPenId,
      serialNumber,
      type,
      gender,
      birthDate: (!isBatchMode || includeBirthDate) ? birthDate : '',
      fatherId: isSheep ? finalFatherId : undefined,
      motherId: isSheep ? finalMotherId : undefined,
      notes,
      tagColor,
      color,
      nickname,
      source: isSheep ? source : undefined
    };


    let expenseData;
    if (source === 'purchase' && purchaseAmount) {
      expenseData = {
        amount: parseFloat(purchaseAmount),
        date: purchaseDate
      };
    }

    onSave(sheepData, expenseData);
    onClose();
    resetForm();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
      <div className="bg-paper rounded-3xl w-full max-w-md shadow-2xl animate-scale-in dark:bg-slate-900 dark:border dark:border-slate-800 max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] flex flex-col">
        <div className="home-hero py-3.5 px-5 text-white relative overflow-hidden rounded-t-3xl shrink-0">
          <div className="flex justify-between items-center relative z-10">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-orange-200">
                <Sym name={initialData ? 'data' : prefill?.requiredBirth ? 'newborn' : 'add-sheep'} size={22} />
              </span>
              <div className="leading-tight text-start">
                <h2 className="text-base font-bold">
                  {initialData ? tr("تعديل {0}", metadata.headLabel) : prefill?.requiredBirth ? tr("مولود جديد") : tr("إضافة {0}", metadata.headLabel)}
                </h2>
                <p className="text-white/60 text-[11px] font-semibold mt-0.5">
                  {initialData ? `#${initialData.serialNumber}` : tr("عبّ البيانات واحفظ")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition cursor-pointer"
              aria-label={tr("إغلاق")}
            >
              <X size={20} />
            </button>
          </div>
          <div className="absolute -start-10 -bottom-10 w-48 h-48 bg-white/5 rounded-full blur-3xl" />
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto custom-scrollbar flex-1 dark:bg-transparent">
          {prefill?.requiredBirth && !initialData && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 px-3.5 py-3 text-sm text-brand-800 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-200">
              <Baby size={18} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">{tr("سجّل المولود لتأكيد ولادة الأم #{0}", prefill.motherSerial || '')}</p>
                <p className="text-xs mt-0.5 opacity-80">{tr("إذا أغلقت النافذة بدون حفظ، تبقى الأم مضرع ولا تتحول إلى أم مرضعة.")}</p>
              </div>
            </div>
          )}

          {/* Type Selection and Count / Serial logic */}
          {isBatchMode && !initialData ? (
            /* Batch Mode: Type + Count + Gender + Common Date */
            <div className="space-y-3.5">

              {/* Pen Selector for Batch Mode */}
              <div>
                <CustomSelect
                  label={tr("القسم / الحظيرة")}
                  value={selectedPenId}
                  onChange={(val) => setSelectedPenId(val)}
                  textSize="text-xs"
                  options={pens
                    .filter(p =>
                      (canChangePen || !initialData?.id || p.id === initialData.penId) &&
                      !p.isGroup &&
                      !p.isExclusion &&
                      !p.id.includes('mortality') &&
                      (!currentGroupId || p.parentId === currentGroupId) &&
                      !['ذهبان', 'المهات 1', 'لببق', 'الزربه الرئيسية', 'الزربه الرئيسيه'].some(banned => p.name.includes(banned))
                    )
                    .map(p => ({ value: p.id, label: p.name }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Type Selection */}
                <div className="space-y-1">
                  <CustomSelect
                    label={tr("النوع")}
                    value={type}
                    onChange={(val) => setType(val as SheepType)}
                    textSize="text-xs"
                    options={Object.values(SheepType)
                      .filter(t => {
                        const birdTypes = [SheepType.CHICKEN, SheepType.PIGEON, SheepType.DUCK, SheepType.GUINEA_FOWL, SheepType.TURKEY, SheepType.QUAIL];
                        // Only show bird types in batch mode (checking against modal 'animalType' prop logic which sets isBatchMode)
                        return birdTypes.includes(t) || t === SheepType.OTHER;
                      })
                      .sort((a, b) => a === SheepType.OTHER ? 1 : b === SheepType.OTHER ? -1 : 0) // Move Other to end
                      .map(t => ({ value: t, label: t }))}
                  />
                </div>
                {/* Count Input */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("العدد")}</label>
                  <input
                    type="number"
                    min="1"
                    value={count}
                    onChange={(e) => setCount(parseInt(e.target.value) || 0)}
                    className="w-full h-[36px] px-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all font-bold text-center text-xs shadow-sm"
                  />
                </div>
              </div>

              {/* Gender Selection for Batch */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("الجنس")}</label>
                <div className="grid grid-cols-2 gap-2">
                  <label className={`cursor-pointer relative overflow-hidden rounded-xl border transition-all h-[36px] flex items-center justify-center gap-2 ${gender === 'male' ? 'border-brand-500 bg-brand-500/10' : 'border-gray-200 bg-white dark:bg-slate-800 dark:border-slate-700 hover:border-brand-500'}`}>
                    <input type="radio" name="batch-gender" value="male" checked={gender === 'male'} onChange={() => setGender('male')} className="hidden" />
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${gender === 'male' ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-300 dark:border-slate-600'}`}>
                      {gender === 'male' && <Check size={10} strokeWidth={3} />}
                    </div>
                    <span className={`font-bold text-xs ${gender === 'male' ? 'text-brand-500' : 'text-gray-600 dark:text-gray-300'}`}>{t.males}</span>
                  </label>

                  <label className={`cursor-pointer relative overflow-hidden rounded-xl border transition-all h-[36px] flex items-center justify-center gap-2 ${gender === 'female' ? 'border-brand-500 bg-brand-500/10' : 'border-gray-200 bg-white dark:bg-slate-800 dark:border-slate-700 hover:border-brand-500'}`}>
                    <input type="radio" name="batch-gender" value="female" checked={gender === 'female'} onChange={() => setGender('female')} className="hidden" />
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${gender === 'female' ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-300'}`}>
                      {gender === 'female' && <Check size={10} strokeWidth={3} />}
                    </div>
                    <span className={`font-bold text-xs ${gender === 'female' ? 'text-brand-500' : 'text-gray-600 dark:text-gray-300'}`}>{t.females}</span>
                  </label>
                </div>
              </div>

              {/* Common Fields (Date/Age) for Batch Mode */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300">{tr("تاريخ الميلاد")}</label>
                    <label className="flex items-center gap-1 cursor-pointer bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded-md border border-gray-200 dark:border-slate-700 hover:bg-gray-100 transition">
                      <input
                        type="checkbox"
                        checked={includeBirthDate}
                        onChange={e => {
                          setIncludeBirthDate(e.target.checked);
                          if (!e.target.checked) {
                            setBirthDate('');
                            setAgeString('');
                          }
                        }}
                        className="w-3 h-3 text-brand-500 rounded focus:ring-brand-500"
                      />
                      <span className="text-[10px] font-bold text-gray-600 dark:text-gray-300">{tr("تفعيل")}</span>
                    </label>
                  </div>

                  {includeBirthDate ? (
                    <input
                      type="date"
                      required
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full h-[36px] px-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all font-bold text-center text-xs shadow-sm"
                    />
                  ) : (
                    <div className="w-full h-[36px] flex items-center justify-center bg-white dark:bg-slate-800 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-slate-700 rounded-xl text-xs text-center font-medium shadow-sm">
                      {tr("بدون تاريخ")}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("العمر (تلقائي)")}</label>
                  <div className="w-full h-[36px] bg-brand-500/10 text-brand-500 border border-gray-200 dark:border-slate-700 rounded-xl flex items-center justify-center gap-1 shadow-sm">
                    <Calculator size={12} className="text-brand-500" />
                    <span className="font-bold text-xs">{ageString || '-'}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Single Mode: Serial No + Type + Color + Nickname (One Row) */
            <div className="space-y-2.5">
              {/* Pen Selector */}
              <div>
                <CustomSelect
                      textSize="md"
                  label={tr("القسم / الحظيرة")}
                  value={selectedPenId}
                  onChange={(val) => setSelectedPenId(val)}
                  
                  options={pens
                    .filter(p =>
                      (canChangePen || !initialData?.id || p.id === initialData.penId) &&
                      !p.isGroup &&
                      !p.isExclusion &&
                      !p.id.includes('mortality') &&
                      (!currentGroupId || p.parentId === currentGroupId) &&
                      !['ذهبان', 'المهات 1', 'لببق', 'الزربه الرئيسية', 'الزربه الرئيسيه'].some(banned => p.name.includes(banned))
                    )
                    .map(p => ({ value: p.id, label: p.name }))}
                />
              </div>

              <div className="space-y-2.5">
                {/* Single Row for the Four Inputs */}
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-2.5 items-end">
                  {/* Type (النوع) - col-span-3 */}
                  <div className="space-y-1">
                    <CustomSelect
                      textSize="md"
                      label={tr("النوع")}
                      value={type}
                      onChange={(val) => setType(val as SheepType)}
                      variant="dropdown"
                      options={Object.values(SheepType)
                        .filter(t => {
                          const birdTypes = [SheepType.CHICKEN, SheepType.PIGEON, SheepType.DUCK, SheepType.GUINEA_FOWL, SheepType.TURKEY, SheepType.QUAIL];
                          const camelTypes = [SheepType.MAJAHEEM, SheepType.WADAH, SheepType.SAFAR, SheepType.SHAAL, SheepType.HOMR];

                          if (isCamels) {
                            return camelTypes.includes(t);
                          }

                          if (isSheep) {
                            return !birdTypes.includes(t) && !camelTypes.includes(t);
                          }

                          return !camelTypes.includes(t);
                        })
                        .sort((a, b) => a === SheepType.OTHER ? 1 : b === SheepType.OTHER ? -1 : 0)
                        .map(t => ({ value: t, label: t }))}
                    />
                  </div>

                  {/* Tag Color (الشارة) - col-span-3 */}
                  <div className="space-y-1">
                    <CustomSelect
                      textSize="md"
                      label={tr("الشارة")}
                      value={tagColor}
                      onChange={(val) => { setTagColor(val); setColor(val); }}
                      
                      placeholder={tr("الشارة")}
                      variant="dropdown"
                      options={Object.entries(colorNames).map(([c, name]) => ({
                        value: c,
                        label: name,
                        color: c
                      }))}
                    />
                  </div>

                  {/* Serial Number (الرقم) - col-span-3 */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("الرقم")}</label>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={serialNumber}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '').slice(0, 3);
                        setSerialNumber(val);
                      }}
                      placeholder="000"
                      className="w-full h-10 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all font-black text-sm tracking-widest text-center shadow-sm tabular-nums"
                    />
                  </div>

                  {/* Nickname (الكنية) - col-span-3 */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("الكنية")}</label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder={tr("اختياري")}
                      className="w-full h-10 px-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all font-bold text-center shadow-sm placeholder:text-gray-300 dark:placeholder:text-slate-500 text-sm"
                    />
                  </div>
                </div>

                {/* Row 2: تاريخ الميلاد & العمر */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Date */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("تاريخ الميلاد")}</label>
                    <input
                      type="date"
                      required
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full h-10 px-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all font-bold text-center text-sm shadow-sm"
                    />
                  </div>

                  {/* Age */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("العمر")}</label>
                    <div className="w-full h-10 px-2 bg-brand-500/10 text-brand-500 border border-gray-200 dark:border-slate-700 rounded-xl flex items-center justify-center gap-1 shadow-sm overflow-hidden">
                      <span className="font-black text-sm whitespace-nowrap">{ageString || '-'}</span>
                    </div>
                  </div>
                </div>

                {/* Row 3: الجنس */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("الجنس")}</label>
                  <div className="flex items-center gap-1.5 bg-gray-50/70 dark:bg-slate-800/70 border border-gray-200/80 dark:border-slate-700 p-1 rounded-2xl shadow-xs">
                    {/* Male Button */}
                    <button
                      type="button"
                      onClick={() => setGender('male')}
                      className={`flex-1 h-10 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        gender === 'male'
                          ? 'bg-sky-500 text-white shadow-sm font-black'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700/50'
                      }`}
                    >
                      <span className="text-sm leading-none">♂</span>
                      <span>{t.male}</span>
                    </button>

                    {/* Female Button */}
                    <button
                      type="button"
                      onClick={() => setGender('female')}
                      className={`flex-1 h-10 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        gender === 'female'
                          ? 'bg-pink-500 text-white shadow-sm font-black'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700/50'
                      }`}
                    >
                      <span className="text-sm leading-none">♀</span>
                      <span>{t.female}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}


          {/* Parents - Only for Sheep/Camels/Cows (Not batch mode) */}
          {(!isBatchMode || initialData) && isSheep && (
            <div className="space-y-2.5 pt-3 border-t border-gray-100 dark:border-slate-800">

              <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start">{tr("من وين جا؟")}</label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'purchase', label: tr("شراء"), sym: 'coins' },
                  { id: 'born', label: tr("مولود"), sym: 'newborn' },
                ] as const).map(o => (
                  <label key={o.id} className={`cursor-pointer rounded-2xl border-2 transition-all h-10 flex items-center justify-center gap-2 ${source === o.id ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-orange-400/10 dark:border-orange-400 dark:text-orange-300' : 'border-gray-100 bg-white text-gray-500 dark:bg-slate-800 dark:border-slate-700 dark:text-gray-400 hover:border-gray-200'}`}>
                    <input type="radio" name="source" value={o.id} checked={source === o.id} onChange={() => setSource(o.id)} className="hidden" />
                    <Sym name={o.sym} size={20} />
                    <span className="font-black text-sm">{o.label}</span>
                  </label>
                ))}
              </div>

              {source === 'purchase' && (
                <div className="grid grid-cols-2 gap-3 animate-fade-in bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-gray-100 dark:border-slate-700 shadow-sm">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("سعر الشراء")}</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={purchaseAmount}
                      onChange={(e) => setPurchaseAmount(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-2 bg-white dark:bg-slate-900 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all shadow-sm text-center font-black text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start mb-1">{tr("تاريخ الشراء")}</label>
                    <input
                      type="date"
                      required
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      className="w-full h-10 px-2 bg-white dark:bg-slate-900 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all font-bold text-center text-sm shadow-sm"
                    />
                  </div>
                </div>
              )}

              {source === 'born' && (
                <>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block text-start">{tr("بيانات الأب والأم")}</label>

                  <div className="grid grid-cols-2 gap-3">
                    {/* Mother Selector */}
                    {(() => {
                      const matches = motherSearchQuery ? existingSheep.filter(s =>
                        s.serialNumber.includes(motherSearchQuery) &&
                        s.gender === 'female' &&
                        s.type === type && // Enforce same type
                        !s.penId.includes('mortality') // Exclude dead animals
                      ) : [];
                      const selectedMother = motherId ? existingSheep.find(s => s.id === motherId) : null;

                      return (
                        <div className="space-y-1.5 relative group/parent">
                          <label className="text-xs font-bold text-pink-500 block text-start mb-0.5">{tr("الأم")} <span className="text-red-500">*</span></label>
                          <div className="flex flex-col gap-2">
                            {/* Number Input with Tooltip */}
                            <div className="relative w-full">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={motherSearchQuery}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, '');
                                  setMotherSearchQuery(val);
                                  setMotherId(''); // Reset selection on edit

                                  // exact match check
                                  const exactMatches = existingSheep.filter(s =>
                                    s.serialNumber === val &&
                                    s.gender === 'female' &&
                                    s.type === type &&
                                    !s.penId.includes('mortality')
                                  );
                                  if (exactMatches.length === 1) {
                                    setMotherId(exactMatches[0].id);
                                  }
                                }}
                                placeholder={tr("رقم الأم")}
                                className={`w-full h-10 px-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border ${selectedMother ? 'border-pink-500 ring-1 ring-pink-500/20' : 'border-gray-200 dark:border-slate-700'} rounded-xl focus:ring-2 focus:ring-pink-500 outline-none text-center font-bold text-sm shadow-sm placeholder:text-gray-300 dark:placeholder:text-slate-500 transition-all`}
                              />
                              {selectedMother && (
                                <>
                                  <div
                                    className="absolute end-2.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full shadow-sm ring-1 ring-white dark:ring-slate-900"
                                    style={{ backgroundColor: selectedMother.tagColor || '#e5e7eb' }}
                                  />
                                  {/* Tooltip */}
                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover/parent:block z-50 whitespace-nowrap">
                                    <div className="bg-gray-800 text-white text-xs px-2 py-1 rounded shadow-lg flex items-center gap-2">
                                      <span>{pens.find(p => p.id === selectedMother.penId)?.name || tr("غير معروف")}</span>
                                      {selectedMother.tagColor && (
                                        <span className="w-2 h-2 rounded-full ring-1 ring-white/50" style={{ backgroundColor: selectedMother.tagColor }}></span>
                                      )}
                                    </div>
                                    <div className="w-2 h-2 bg-gray-800 rotate-45 absolute left-1/2 -translate-x-1/2 -bottom-1"></div>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Dropdown for Matches */}
                          {!motherId && matches.length > 0 && (
                            <div className="absolute top-[40px] end-0 start-0 z-30 mt-1 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-xl shadow-xl p-1 flex flex-col gap-0.5 animate-scale-in max-h-48 overflow-y-auto custom-scrollbar">
                              {matches.map(match => (
                                <button
                                  key={match.id}
                                  type="button"
                                  onClick={() => {
                                    setMotherSearchQuery(match.serialNumber);
                                    setMotherId(match.id);
                                  }}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-gray-50 dark:border-slate-700 hover:bg-pink-50 hover:border-pink-200 dark:hover:bg-pink-950/20 hover:text-pink-700 dark:hover:text-pink-400 transition-all text-xs group w-full text-start cursor-pointer"
                                >
                                  <div className={`w-2 h-2 rounded-full ring-1 ring-gray-100 dark:ring-slate-700 shrink-0 ${match.tagColor ? '' : 'bg-gray-200'}`} style={{ backgroundColor: match.tagColor || undefined }} />
                                  <span className="font-bold text-gray-700 dark:text-gray-200 group-hover:text-pink-700 dark:group-hover:text-pink-500 truncate flex-1">
                                    {match.serialNumber}
                                  </span>
                                  <span className="text-xs text-gray-400 dark:text-gray-500 group-hover:text-pink-400">
                                    {pens.find(p => p.id === match.penId)?.name}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                          {!motherId && matches.length === 0 && motherSearchQuery.length >= 2 && (
                            <div className="absolute top-[40px] end-0 start-0 z-30 mt-1 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-xl shadow-sm p-2 text-center">
                              <p className="text-xs font-bold text-gray-800 dark:text-gray-300">{tr("لا يوجد نتائج")}</p>
                              <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{tr("تأكد من رقم الأم")}</p>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Father Selector */}
                    {(() => {
                      const matches = fatherSearchQuery ? existingSheep.filter(s =>
                        s.serialNumber.includes(fatherSearchQuery) &&
                        s.gender === 'male' &&
                        s.type === type && // Enforce same type
                        !s.penId.includes('mortality')
                      ) : [];
                      const selectedFather = fatherId ? existingSheep.find(s => s.id === fatherId) : null;

                      return (
                        <div className="space-y-1.5 relative group/parent">
                          <label className="text-xs font-bold text-sky-500 block text-start mb-0.5">{tr("الأب")} <span className="text-[10px] text-gray-400 font-normal">{tr("(اختياري)")}</span></label>
                          <div className="flex flex-col gap-2">
                            {/* Number Input with Tooltip */}
                            <div className="relative w-full">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={fatherSearchQuery}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, '');
                                  setFatherSearchQuery(val);
                                  setFatherId(''); // Reset selection on edit

                                  const exactMatches = existingSheep.filter(s =>
                                    s.serialNumber === val &&
                                    s.gender === 'male' &&
                                    s.type === type &&
                                    !s.penId.includes('mortality')
                                  );
                                  if (exactMatches.length === 1) {
                                    setFatherId(exactMatches[0].id);
                                  }
                                }}
                                placeholder={tr("رقم الأب")}
                                className={`w-full h-10 px-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-white border ${selectedFather ? 'border-blue-500 ring-1 ring-blue-500/20' : 'border-gray-200 dark:border-slate-700'} rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-center font-bold text-sm shadow-sm placeholder:text-gray-300 dark:placeholder:text-slate-500 transition-all`}
                              />
                              {selectedFather && (
                                <>
                                  <div
                                    className="absolute end-2.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full shadow-sm ring-1 ring-white dark:ring-slate-900"
                                    style={{ backgroundColor: selectedFather.tagColor || '#e5e7eb' }}
                                  />
                                  {/* Tooltip */}
                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover/parent:block z-50 whitespace-nowrap">
                                    <div className="bg-gray-800 text-white text-xs px-2 py-1 rounded shadow-lg flex items-center gap-2">
                                      <span>{pens.find(p => p.id === selectedFather.penId)?.name || tr("غير معروف")}</span>
                                      {selectedFather.tagColor && (
                                        <span className="w-2 h-2 rounded-full ring-1 ring-white/50" style={{ backgroundColor: selectedFather.tagColor }}></span>
                                      )}
                                    </div>
                                    <div className="w-2 h-2 bg-gray-800 rotate-45 absolute left-1/2 -translate-x-1/2 -bottom-1"></div>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Dropdown for Matches */}
                          {!fatherId && matches.length > 0 && (
                            <div className="absolute top-[40px] end-0 start-0 z-30 mt-1 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-xl shadow-xl p-1 flex flex-col gap-0.5 animate-scale-in max-h-48 overflow-y-auto custom-scrollbar">
                              {matches.map(match => (
                                <button
                                  key={match.id}
                                  type="button"
                                  onClick={() => {
                                    setFatherSearchQuery(match.serialNumber);
                                    setFatherId(match.id);
                                  }}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-gray-50 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-200 dark:hover:bg-blue-950/20 hover:text-blue-700 dark:hover:text-blue-400 transition-all text-xs group w-full text-start cursor-pointer"
                                >
                                  <div className={`w-2 h-2 rounded-full ring-1 ring-gray-100 dark:ring-slate-700 shrink-0 ${match.tagColor ? '' : 'bg-gray-200'}`} style={{ backgroundColor: match.tagColor || undefined }} />
                                  <span className="font-bold text-gray-700 dark:text-gray-200 group-hover:text-blue-700 truncate flex-1">
                                    {match.serialNumber}
                                  </span>
                                  <span className="text-xs text-gray-400 dark:text-gray-500 group-hover:text-blue-400">
                                    {pens.find(p => p.id === match.penId)?.name}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                          {!fatherId && matches.length === 0 && fatherSearchQuery.length >= 2 && (
                            <div className="absolute top-[40px] end-0 start-0 z-30 mt-1 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-xl shadow-sm p-2 text-center">
                              <p className="text-xs font-bold text-gray-800 dark:text-gray-300">{tr("لا يوجد نتائج")}</p>
                              <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{tr("تأكد من رقم الأب")}</p>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                  </div>
                </>
              )}
            </div>
          )}



          <div className="pt-1 flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-5 h-11 rounded-2xl border border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition text-sm cursor-pointer dark:bg-slate-800 dark:border-slate-700 dark:text-gray-300"
            >
              {tr("إلغاء")}
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-2xl bg-brand-600 text-white font-black hover:bg-brand-700 active:scale-[0.98] transition shadow-brand flex items-center justify-center gap-2 text-sm cursor-pointer dark:bg-orange-500 dark:text-slate-950"
            >
              <Check size={20} strokeWidth={3} />
              <span>{initialData ? tr("حفظ التعديلات") : tr("حفظ البيانات")}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
