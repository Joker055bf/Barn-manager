import React, { useState, useMemo, useRef, useEffect } from 'react';
import { X, TrendingUp, ChevronRight, AlertTriangle, FileText, Share2, AlertTriangle as AlertTriangleIcon } from 'lucide-react';
import { Wheat, Wallet, Activity, Skull, Banknote, MessageCircle, BarChart3 } from './symIcons';
import { Sym } from './Sym';
import { Pen, Sheep, FeedItem, Expense, SheepType, Sale } from '../types';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { shareFile } from '../utils/shareUtils';

import { getAnimalAgeLabel } from '../utils/animalHelpers';

import { tr, isEnglish } from '../constants/i18n';

export type ReportType = 'overview' | 'financial' | 'sales' | 'feed' | 'health' | 'mortality' | 'production';

interface ReportsModalProps {
    isOpen: boolean;
    onClose: () => void;
    allSheep: Sheep[];
    // Every animal on the farm (any barn) — used to find a mother's offspring
    lineageSheep?: Sheep[];
    feedItems: FeedItem[];
    expenses: Expense[];
    sales: Sale[];
    pens: Pen[];
    barnName?: string;
    ownerName?: string;
    canViewFinance?: boolean;
    /** عرض سجل الإنتاج / عرض المستبعدة: hide those reports without them. */
    canViewProduction?: boolean;
    canViewDeaths?: boolean;
    onShowAlert?: (type: any, title: string, message: string) => void;
    onShowConfirm?: (title: string, message: string, onConfirm: () => void) => void;
    initialReport?: ReportType;
}

export function ReportsModal({
    isOpen, onClose, allSheep, lineageSheep, feedItems, expenses, sales, pens, barnName = 'المزرعة', ownerName = '', canViewFinance = false, canViewProduction = true, canViewDeaths = true,
    onShowAlert, onShowConfirm, initialReport = 'overview'
}: ReportsModalProps) {
    const [activeReport, setActiveReport] = useState<ReportType>(initialReport);

    // Reset state when opening
    React.useEffect(() => {
        if (isOpen) {
            setActiveReport(initialReport);
            setHealthFilter(null);
            setIsExpensesExpanded(false);
            setIsSalesExpanded(false);
        }
    }, [isOpen, initialReport]);

    const [healthFilter, setHealthFilter] = useState<'healthy' | 'sick' | null>(null);
    const [selectedMotherForDetails, setSelectedMotherForDetails] = useState<any | null>(null);
    const [isExpensesExpanded, setIsExpensesExpanded] = useState(true); // Default expanded for reports
    const [isSalesExpanded, setIsSalesExpanded] = useState(true); // Default expanded for reports

    // --- Calculations ---

    // Feed
    const lowStockCount = feedItems.filter(item => {
        if (item.quantity <= 0) return true;
        const isVaried = item.consumptionMethod === 'varied';
        const dailyAvg = item.dailyConsumption || 0;
        let daysLeft: number | null = null;
        if (isVaried && item.variedDailyConsumption) {
            const sum = Object.values(item.variedDailyConsumption).reduce((acc, val) => acc + (val || 0), 0);
            const weeklyAvg = sum / 7;
            if (weeklyAvg > 0) daysLeft = Math.floor(item.quantity / weeklyAvg);
        } else if (dailyAvg > 0) {
            daysLeft = Math.floor(item.quantity / dailyAvg);
        }
        return daysLeft !== null && daysLeft <= 15;
    }).length;
    const totalFeedValue = feedItems.reduce((acc, item) => acc + (item.quantity * 0), 0); // Cost not tracked yet

    // Financial (Expenses)
    const expenseRecords = expenses;
    const totalExpenses = expenseRecords.reduce((acc, e) => acc + e.amount, 0);
    const expenseCategories = expenseRecords.reduce((acc, e) => {
        acc[e.category] = (acc[e.category] || 0) + e.amount;
        return acc;
    }, {} as Record<string, number>);

    // Financial (Sales)
    const salesRecords = sales;
    const totalSalesValue = salesRecords.reduce((acc, e) => acc + e.amount, 0);

    const categoryTranslations: Record<string, string> = {
        'feed': tr('أعلاف'),
        'medical': tr('علاج وتطعيمات'),
        'maintenance': tr('صيانة'),
        'labor': tr('عمالة'),
        'other': tr('نثريات/أخرى'),
        'sales': tr('مبيعات'),
        'purchase': tr('مشتريات')
    };

    // Mortality & Sales
    const mortalityPenIds = pens.filter(p => p.id.includes('mortality')).map(p => p.id);
    // Get all animals in mortality pens
    const allRemovedSheep = allSheep.filter(s => mortalityPenIds.some(id => s.penId.includes(id)) || s.penId.includes('mortality'));

    // Distinguish Sales vs Deaths based on notes/keywords
    const soldSheep = allRemovedSheep.filter(s => s.notes && (s.notes.includes('بيع') || s.notes.includes('تم البيع') || s.notes.includes('مباع')));
    const deceasedSheep = allRemovedSheep.filter(s => !soldSheep.includes(s));

    // We use totalSalesValue calculated above for the amount.
    // soldSheep.length gives the headcount.

    const mortalityRate = allSheep.length > 0 ? ((deceasedSheep.length / allSheep.length) * 100).toFixed(1) : '0';

    // Production
    const isChild = (birthDateStr?: string) => {
        if (!birthDateStr) return false;
        const birth = new Date(birthDateStr);
        const now = new Date();
        let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
        if (now.getDate() < birth.getDate()) months--;
        return months <= 6;
    };

    const mothers = allSheep.filter(s => s.gender === 'female' && s.type !== SheepType.CHICKEN && s.type !== SheepType.PIGEON && !isChild(s.birthDate)); // Exclude poultry & children
    const totalMothers = mothers.length;
    const familySheep = lineageSheep || allSheep;
    const isChildOf = (c: Sheep, mother: Sheep) => !!c.motherId && c.id !== mother.id && (c.motherId === mother.id || (c.motherId === mother.serialNumber && c.type === mother.type));
    const children = familySheep.filter(s => s.motherId && mothers.some(m => isChildOf(s, m)));
    const productionRate = totalMothers > 0 ? ((children.length / totalMothers) * 100).toFixed(1) : '0';

    const mothersData = useMemo(() => {
        return mothers.map(female => {
            const myChildren = familySheep.filter(s => isChildOf(s, female));
            return {
                ...female,
                totalBirths: myChildren.length,
                childrenDetails: myChildren.sort((a, b) => new Date(b.birthDate || 0).getTime() - new Date(a.birthDate || 0).getTime()),
                isProductive: myChildren.length > 0
            };
        }).sort((a, b) => b.totalBirths - a.totalBirths);
    }, [mothers, familySheep]);


    // Health Stats
    const isExcluded = (s: Sheep) => s.penId?.includes('mortality') || s.penId?.includes('sold');
    const activeSheepCtx = allSheep.filter(s => !isExcluded(s));
    const healthyCount = activeSheepCtx.filter(s => s.status === 'healthy' || !s.status).length;
    const sickCount = activeSheepCtx.filter(s => s.status === 'sick').length;

    // --- Actions ---
    const [generationStatus, setGenerationStatus] = useState<string | null>(null);
    const reportRef = useRef<HTMLDivElement>(null);

    // Reset status when active report changes
    useEffect(() => {
        setGenerationStatus(null);
    }, [activeReport]);

    const handleShare = async () => {
        setGenerationStatus(tr("جاري التحضير..."));
        await new Promise(resolve => setTimeout(resolve, 100));

        try {
            if (activeReport === 'overview') {
                if (onShowAlert) onShowAlert('warning', tr("تنبيه"), tr("الرجاء فتح تقرير محدد لمشاركته."));
                setGenerationStatus(null);
                return;
            }

            setGenerationStatus(tr("جاري المعالجة..."));

            // Wait for render cycle to update the print view
            await new Promise(resolve => setTimeout(resolve, 500));

            const printElement = document.getElementById('report-print-view');

            if (!printElement) {
                console.error('Print element not found');
                throw new Error('Report element not found');
            }

            // Capture the report element
            const canvas = await html2canvas(printElement, {
                scale: 2, // Reduced scale for stability
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff',
                windowWidth: 794, // A4 pixel width at 96 DPI (approx)
                onclone: (clonedDoc) => {
                    // Ensure the cloned element is visible
                    const el = clonedDoc.getElementById('report-print-view');
                    if (el) {
                        el.style.display = 'block';
                        el.style.position = 'static';
                        el.style.left = 'auto';
                    }
                }
            } as any);

            const imgData = canvas.toDataURL('image/png');

            // A4 Dimensions: 210mm x 297mm
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pageWidth = 210;
            const pageHeight = 297;
            const canvasRatio = canvas.width / canvas.height;

            const imgWidth = pageWidth;
            const imgHeight = pageWidth / canvasRatio;

            // Handle multi-page if content is long
            let heightLeft = imgHeight;

            pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
            heightLeft -= pageHeight;

            while (heightLeft > 0) { // Changed from >= 0 to > 0 to avoid extra blank page
                pdf.addPage();
                let position = heightLeft - imgHeight;
                pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
                heightLeft -= pageHeight;
            }

            const categoryTranslationsAr: Record<string, string> = {
                'overview': 'نظرة_عامة',
                'financial': 'التقرير_المالي',
                'sales': 'تقرير_المبيعات',
                'feed': 'تقرير_الأعلاف',
                'health': 'التقرير_الصحي',
                'mortality': 'تقرير_النفوق',
                'production': 'تقرير_الإنتاج'
            };

            const arTitle = categoryTranslationsAr[activeReport] || activeReport;
            // Clean barn name for filename
            const cleanBarnName = barnName.replace(/[^ \u0600-\u06FFa-zA-Z0-9]/g, '').trim();
            const fileName = `${cleanBarnName}_${arTitle}_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.pdf`;
            const pdfBlob = pdf.output('blob');

            setGenerationStatus(tr("جاري المشاركة..."));
            await shareFile(pdfBlob, fileName, activeReport);
            setGenerationStatus(null);

        } catch (error) {
            console.error('Error sharing PDF:', error);
            if (onShowAlert) onShowAlert('error', tr("خطأ"), tr("حدث خطأ أثناء إنشاء التقرير."));
            setGenerationStatus(null);
        }
    };






    if (!isOpen) return null;

    const renderPrintView = () => {
        return (
            <div id="report-print-view" className="bg-white p-8 w-[794px] min-h-[1123px] absolute -end-[9999px] top-0 text-start dir-rtl" style={{ direction: 'rtl' }}>
                {/* Header */}
                <div className="rounded-2xl px-6 py-5 mb-6 flex justify-between items-center text-white" style={{ background: '#1f5a3d' }}>
                    <div>
                        <p className="text-sm opacity-70 mb-1">{tr("تطبيق راعي")}</p>
                        <h1 className="text-3xl font-black">{barnName}</h1>
                    </div>
                    <div className="text-end text-sm">
                        <p className="opacity-70">{tr("تاريخ التقرير")}</p>
                        <p className="font-bold text-lg">{new Date().toLocaleDateString('en-GB')}</p>
                    </div>
                </div>

                {/* Content */}
                <div className="mb-8">
                    {/* General Summary for all reports */}
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 mb-6 flex justify-between items-center">
                        <div>
                            <p className="text-xs text-gray-500">{tr("نوع التقرير")}</p>
                            <p className="font-bold text-xl text-gray-800">
                                {activeReport === 'financial' && tr("التقرير المالي")}
                                {activeReport === 'sales' && tr("تقرير المبيعات")}
                                {activeReport === 'feed' && tr("تقرير الأعلاف والمخزون")}
                                {activeReport === 'health' && tr("التقرير الصحي الشامل")}
                                {activeReport === 'mortality' && tr("سجل النفوق")}
                                {activeReport === 'production' && tr("تقرير الإنتاج")}
                                {activeReport === 'overview' && tr("نظرة عامة")}
                            </p>
                        </div>
                        <div className="text-end">
                            <p className="text-xs text-gray-500">{tr("إجمالي السجلات")}</p>
                            <p className="font-bold text-xl text-brand-600">
                                {activeReport === 'financial' && expenses.length}
                                {activeReport === 'sales' && salesRecords.length}
                                {activeReport === 'feed' && feedItems.length}
                                {activeReport === 'health' && activeSheepCtx.length}
                                {activeReport === 'mortality' && deceasedSheep.length}
                                {activeReport === 'production' && mothers.length}
                            </p>
                            {activeReport === 'financial' && <p className="text-sm text-gray-600 mt-1">{tr("الإجمالي")}: <b>{totalExpenses.toLocaleString('en-US')} {tr("ريال")}</b></p>}
                        </div>
                    </div>

                    {/* Tables */}
                    <table className="w-full text-sm border-collapse">
                        {/* Feed Table */}
                        {activeReport === 'feed' && (
                            <>
                                <thead className="text-white" style={{ background: '#1f5a3d' }}>
                                    <tr>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الصنف")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الكمية المتبقية")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الحالة")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {feedItems.map((item, idx) => {
                                        const dayId = new Date().getDay();
                                        const todayConsumption = item.consumptionMethod === 'varied' && item.variedDailyConsumption
                                            ? (item.variedDailyConsumption[dayId as keyof typeof item.variedDailyConsumption] || 0)
                                            : (item.dailyConsumption || 0);

                                        const dailyAvg = item.dailyConsumption || 0;
                                        let daysLeft: number | null = null;
                                        if (item.consumptionMethod === 'varied' && item.variedDailyConsumption) {
                                            const sum = Object.values(item.variedDailyConsumption).reduce((acc, val) => acc + (val || 0), 0);
                                            const weeklyAvg = sum / 7;
                                            if (weeklyAvg > 0) daysLeft = Math.floor(item.quantity / weeklyAvg);
                                        } else if (dailyAvg > 0) {
                                            daysLeft = Math.floor(item.quantity / dailyAvg);
                                        }

                                        const isLow = item.quantity <= 0;

                                        return (
                                            <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                                <td className="p-3 border border-gray-200 font-bold">{item.name}</td>
                                                <td className="p-3 border border-gray-200">{item.quantity} {tr(item.unit)}</td>
                                                <td className="p-3 border border-gray-200 text-center font-bold">
                                                    {isLow ? (
                                                        <span className="text-red-600">{tr("نافد")}</span>
                                                    ) : daysLeft !== null && daysLeft <= 15 ? (
                                                        <span className="text-amber-600">{tr("ينتهي خلال")} {daysLeft} {daysLeft >= 3 && daysLeft <= 10 ? tr("أيام") : tr("يوم")}</span>
                                                    ) : (
                                                        <span className="text-green-600">{tr("متوفر")}</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </>
                        )}

                        {/* Financial Table */}
                        {activeReport === 'financial' && (
                            <>
                                <thead className="text-white" style={{ background: '#1f5a3d' }}>
                                    <tr>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("التاريخ")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("العنوان")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("النوع")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الفئة")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("المبلغ")}</th>
                                        <th className="p-3 border border-[#1f5a3d] w-1/3">{tr("ملاحظات")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((item, idx) => (
                                        <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                            <td className="p-3 border border-gray-200 text-gray-600" dir="ltr">{new Date(item.date).toLocaleDateString('en-GB')}</td>
                                            <td className="p-3 border border-gray-200 font-bold">{item.title}</td>
                                            <td className="p-3 border border-gray-200">{tr("مصروف")}</td>
                                            <td className="p-3 border border-gray-200">{tr(categoryTranslations[item.category] || item.category)}</td>
                                            <td className={`p-3 border border-gray-200 font-bold text-red-700`}>
                                                {item.amount.toLocaleString()} {tr("ريال")}
                                            </td>
                                            <td className="p-3 border border-gray-200 text-xs text-gray-500">{item.notes || '-'}</td>
                                        </tr>
                                    ))}
                                    <tr className="bg-gray-100 font-bold text-lg">
                                        <td colSpan={4} className="p-3 border border-gray-200 text-end pe-6">{tr("صافي الرصيد")}</td>
                                        <td colSpan={2} className="p-3 border border-gray-200 text-brand-800">
                                            {(totalSalesValue - totalExpenses).toLocaleString()} {tr("ريال")}
                                        </td>
                                    </tr>
                                </tbody>
                            </>
                        )}

                        {/* Sales Table */}
                        {activeReport === 'sales' && (
                            <>
                                <thead className="text-white" style={{ background: '#1f5a3d' }}>
                                    <tr>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("التاريخ")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("العنوان")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("تفاصيل الحيوان (إذا وجد)")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("المبلغ")}</th>
                                        <th className="p-3 border border-[#1f5a3d] w-1/4">{tr("ملاحظات")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {salesRecords.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((item, idx) => {
                                        // Try to find matching sheep in sold list via notes or loose matching if possible
                                        // Ideally we would have linked IDs, but we use heuristic here or display generic
                                        return (
                                            <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                                <td className="p-3 border border-gray-200 text-gray-600" dir="ltr">{new Date(item.date).toLocaleDateString('en-GB')}</td>
                                                <td className="p-3 border border-gray-200 font-bold">{item.title}</td>
                                                <td className="p-3 border border-gray-200 text-xs"> - </td>
                                                <td className="p-3 border border-gray-200 font-bold text-green-700">
                                                    {item.amount.toLocaleString()} {tr("ريال")}
                                                </td>
                                                <td className="p-3 border border-gray-200 text-xs text-gray-500">{item.notes || '-'}</td>
                                            </tr>
                                        )
                                    })}
                                    <tr className="bg-green-50 font-bold text-lg">
                                        <td colSpan={3} className="p-3 border border-gray-200 text-end pe-6">{tr("الإجمالي")}</td>
                                        <td colSpan={2} className="p-3 border border-gray-200 text-green-800">
                                            {totalSalesValue.toLocaleString()} {tr("ريال")}
                                        </td>
                                    </tr>
                                </tbody>
                            </>
                        )}

                        {/* Health Table */}
                        {activeReport === 'health' && (
                            <>
                                <thead className="text-white" style={{ background: '#1f5a3d' }}>
                                    <tr>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الرقم")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("النوع")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("العمر")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الحظيرة/القسم")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الحالة")}</th>
                                        <th className="p-3 border border-[#1f5a3d] w-1/3">{tr("آخر إجراء طبي")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {activeSheepCtx.sort((a, b) => (a.status === 'sick' ? -1 : 1)).map((sheep, idx) => {
                                        const latest = sheep.medicalRecords && sheep.medicalRecords.length > 0
                                            ? [...sheep.medicalRecords].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
                                            : null;

                                        return (
                                            <tr key={sheep.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                                <td className="p-3 border border-gray-200 font-bold">#{sheep.serialNumber}</td>
                                                <td className="p-3 border border-gray-200">{tr(sheep.type)}</td>
                                                <td className="p-3 border border-gray-200">{tr(getAnimalAgeLabel(sheep.birthDate))}</td>
                                                <td className="p-3 border border-gray-200 text-xs">
                                                    {pens.find(p => p.id === sheep.penId)?.name || sheep.penId}
                                                </td>
                                                <td className="p-3 border border-gray-200 font-bold">
                                                    {sheep.status === 'sick' ?
                                                        <span className="bg-red-100 text-red-800 px-2 py-1 rounded">{tr("مريض")}</span> :
                                                        <span className="text-green-600">{tr("سليم")}</span>
                                                    }
                                                </td>
                                                <td className="p-3 border border-gray-200 text-xs">
                                                    {latest ? (
                                                        <div>
                                                            <span className="font-bold">{latest.name}</span>
                                                            <span className="mx-1 opacity-50">|</span>
                                                            <span>{latest.date ? (latest.date.includes('T') ? latest.date.split('T')[0] : latest.date) : ''}</span>
                                                            {latest.notes && <div className="text-gray-500 mt-1">{latest.notes}</div>}
                                                        </div>
                                                    ) : '-'}
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </>
                        )}

                        {/* Production Table */}
                        {activeReport === 'production' && (
                            <>
                                <thead className="text-white" style={{ background: '#1f5a3d' }}>
                                    <tr>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الأم")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("النوع")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("العمر")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("عدد المواليد")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {mothersData.map((m, idx) => (
                                        <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                            <td className="p-3 border border-gray-200 font-bold">#{m.serialNumber}</td>
                                            <td className="p-3 border border-gray-200">{tr(m.type)}</td>
                                            <td className="p-3 border border-gray-200">{tr(getAnimalAgeLabel(m.birthDate))}</td>
                                            <td className="p-3 border border-gray-200 text-center font-bold">{m.totalBirths}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </>
                        )}

                        {/* Mortality Table */}
                        {activeReport === 'mortality' && (
                            <>
                                <thead className="text-white" style={{ background: '#1f5a3d' }}>
                                    <tr>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("الرقم")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("النوع")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("تاريخ النفوق")}</th>
                                        <th className="p-3 border border-[#1f5a3d]">{tr("السبب")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {deceasedSheep.map((sheep, idx) => (
                                        <tr key={sheep.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                            <td className="p-3 border border-gray-200 font-bold">#{sheep.serialNumber}</td>
                                            <td className="p-3 border border-gray-200">{tr(sheep.type)}</td>
                                            <td className="p-3 border border-gray-200 text-red-600 font-bold">{sheep.exclusionDate ? new Date(sheep.exclusionDate).toLocaleDateString('en-GB') : '-'}</td>
                                            <td className="p-3 border border-gray-200 font-bold">{sheep.notes || '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </>
                        )}

                    </table>
                </div>

                {/* Footer */}
                <div className="mt-12 pt-8 border-t border-gray-200 flex justify-between text-xs text-gray-400">
                    <div>
                        <p className="font-bold text-gray-800 text-sm mb-1">{tr("مالك الحظيرة:")} {ownerName}</p>
                    </div>
                    <div className="text-end">
                        <p>{tr("تطبيق راعي")}</p>
                    </div>
                </div>
            </div>
        );
    };

    const META: Record<ReportType, { title: string; sym: string; tone: string }> = {
        overview: { title: tr("التقارير"), sym: 'summary', tone: 'bg-brand-50 text-brand-700 dark:bg-orange-400/10 dark:text-orange-300' },
        health: { title: tr("الحالة الصحية"), sym: 'sick', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300' },
        feed: { title: tr("المخزون"), sym: 'feed', tone: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300' },
        financial: { title: tr("المصاريف"), sym: 'expense', tone: 'bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300' },
        sales: { title: tr("المبيعات"), sym: 'sell', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300' },
        mortality: { title: tr("النفوق"), sym: 'dead', tone: 'bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300' },
        production: { title: tr("الإنتاج"), sym: 'birth', tone: 'bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-300' },
    };
    const meta = META[activeReport];
    const money = (n: number) => n.toLocaleString('en-US');
    const feedDaysLeft = (item: FeedItem): number | null => {
        if (item.consumptionMethod === 'varied' && item.variedDailyConsumption) {
            const sum = Object.values(item.variedDailyConsumption).reduce((acc, val) => acc + (val || 0), 0);
            return sum > 0 ? Math.floor(item.quantity / (sum / 7)) : null;
        }
        return (item.dailyConsumption || 0) > 0 ? Math.floor(item.quantity / (item.dailyConsumption || 1)) : null;
    };
    const emptyFeed = feedItems.filter(i => i.quantity <= 0).length;
    const productiveMothers = mothersData.filter(m => m.isProductive).length;
    const Tile: React.FC<{ label: string; value: React.ReactNode; tone: string }> = ({ label, value, tone }) => (
        <div className={`rounded-2xl px-3 py-2.5 ${tone}`}>
            <p className="text-xl font-black tabular-nums leading-tight">{value}</p>
            <p className="text-[11px] font-bold opacity-75 mt-0.5">{label}</p>
        </div>
    );
    const overviewRows: { id: ReportType; value: string; sub: string; show: boolean; alert?: boolean }[] = [
        { id: 'health', value: tr("{0} سليم", healthyCount), sub: sickCount ? tr("{0} مريض", sickCount) : tr("كل الحلال سليم"), show: true, alert: sickCount > 0 },
        { id: 'feed', value: tr("{0} صنف", feedItems.length), sub: lowStockCount ? tr("{0} قارب يخلص", lowStockCount) : tr("المخزون كافي"), show: true, alert: lowStockCount > 0 },
        { id: 'financial', value: `${money(totalExpenses)} ${tr("ريال")}`, sub: tr("{0} عملية", expenseRecords.length), show: canViewFinance },
        { id: 'sales', value: `${money(totalSalesValue)} ${tr("ريال")}`, sub: tr("{0} عملية", salesRecords.length), show: canViewFinance },
        { id: 'production', value: tr("{0} مولود", children.length), sub: tr("من {0} أم", totalMothers), show: canViewProduction },
        { id: 'mortality', value: tr("{0} رأس", deceasedSheep.length), sub: tr("نسبة {0}%", mortalityRate), show: canViewDeaths },
    ];
    const canShare = activeReport !== 'overview' && canViewFinance;

    return (
        <div className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-md animate-fade-in" dir={isEnglish ? 'ltr' : 'rtl'}>
            <div className="bg-paper rounded-sheet w-full max-w-lg h-[88vh] supports-[height:100dvh]:h-[88dvh] shadow-2xl overflow-hidden flex flex-col animate-scale-in dark:bg-slate-900 dark:border dark:border-slate-800">

                {/* Header */}
                <div className="home-hero px-4 py-3 shrink-0 text-white flex items-center gap-2.5 no-print">
                    {activeReport !== 'overview' ? (
                        <button onClick={() => setActiveReport('overview')} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition shrink-0" aria-label={tr("كل التقارير")}>
                            <ChevronRight size={20} className="ltr:rotate-180" />
                        </button>
                    ) : (
                        <span className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-orange-200 shrink-0"><Sym name="summary" size={20} /></span>
                    )}
                    <div className="flex-1 min-w-0 leading-tight text-start">
                        <h2 className="text-base font-bold truncate">{meta.title}</h2>
                        <p className="text-[11px] text-white/60 font-semibold truncate">{barnName} · {new Date().toLocaleDateString('en-GB')}</p>
                    </div>
                    {canShare && (
                        <button onClick={handleShare} disabled={!!generationStatus} className="h-9 px-3 flex items-center gap-1.5 rounded-xl bg-white/10 text-white/90 hover:bg-white/20 transition text-xs font-bold disabled:opacity-60 shrink-0" aria-label={tr("مشاركة PDF")}>
                            <Share2 size={16} />
                            <span>{generationStatus || 'PDF'}</span>
                        </button>
                    )}
                    <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 transition shrink-0" aria-label={tr("إغلاق")}>
                        <X size={20} />
                    </button>
                </div>

                <main className="flex-1 overflow-y-auto p-3.5 custom-scrollbar">
                    <div key={activeReport} className="space-y-3 animate-fade-in">

                        {activeReport === 'overview' && (
                            <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                                {overviewRows.filter(r => r.show).map(r => (
                                    <button key={r.id} onClick={() => { setHealthFilter(null); setActiveReport(r.id); }} className="w-full flex items-center gap-3 px-3.5 py-3 text-start hover:bg-gray-50 active:bg-gray-100 transition dark:hover:bg-slate-700/40">
                                        <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${META[r.id].tone}`}><Sym name={META[r.id].sym} size={22} /></span>
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-sm font-black text-gray-900 dark:text-white">{META[r.id].title}</span>
                                            <span className={`block text-xs font-bold mt-0.5 truncate ${r.alert ? 'text-red-600 dark:text-red-400' : 'text-gray-400'}`}>{r.sub}</span>
                                        </span>
                                        <span className="text-sm font-black text-gray-800 dark:text-gray-100 tabular-nums shrink-0">{r.value}</span>
                                        <ChevronRight size={16} className="text-gray-300 shrink-0 rtl:rotate-180" />
                                    </button>
                                ))}
                            </div>
                        )}

                        {activeReport === 'feed' && (<>
                            <div className="grid grid-cols-3 gap-2">
                                <Tile label={tr("صنف")} value={feedItems.length} tone="bg-white border border-gray-100 text-gray-900 dark:bg-slate-800 dark:border-slate-700 dark:text-white" />
                                <Tile label={tr("قارب يخلص")} value={lowStockCount - emptyFeed} tone="bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300" />
                                <Tile label={tr("نافد")} value={emptyFeed} tone="bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300" />
                            </div>
                            {feedItems.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-gray-200 dark:border-slate-700 py-10 text-center text-sm font-bold text-gray-400">{tr("لا يوجد مخزون مسجل")}</div>
                            ) : (
                                <div className="space-y-2">
                                    {[...feedItems].sort((a, b) => (feedDaysLeft(a) ?? 9999) - (feedDaysLeft(b) ?? 9999)).map(item => {
                                        const d = feedDaysLeft(item);
                                        const empty = item.quantity <= 0;
                                        const low = !empty && d !== null && d <= 15;
                                        const st = empty ? { t: tr("نافد"), c: 'bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300', bar: 'bg-red-500' }
                                            : low ? { t: tr("يكفي {0} يوم", d), c: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300', bar: 'bg-amber-500' }
                                            : { t: d !== null ? tr("يكفي {0} يوم", d) : tr("متوفر"), c: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300', bar: 'bg-emerald-500' };
                                        const pct = empty ? 0 : d === null ? 100 : Math.min(100, Math.max(6, (d / 30) * 100));
                                        return (
                                            <div key={item.id} className="bg-white rounded-2xl border border-gray-100 p-3 dark:bg-slate-800 dark:border-slate-700">
                                                <div className="flex items-center gap-3">
                                                    <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-400/10 flex items-center justify-center shrink-0"><Sym name={item.category === 'grain' ? 'feed' : 'hay'} size={20} /></span>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-black text-gray-900 dark:text-white truncate">{item.name}</p>
                                                        <p className="text-xs font-bold text-gray-400 tabular-nums">{item.quantity} {tr(item.unit)}</p>
                                                    </div>
                                                    <span className={`text-[11px] font-black px-2 py-1 rounded-lg shrink-0 ${st.c}`}>{st.t}</span>
                                                </div>
                                                <div className="h-1.5 rounded-full bg-gray-100 dark:bg-slate-900 mt-2.5 overflow-hidden"><div className={`h-full rounded-full ${st.bar}`} style={{ width: `${pct}%` }} /></div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </>)}

                        {activeReport === 'financial' && (
                                        <div className="space-y-4">

                                            {(() => {
                                                const cats = (Object.entries(expenseCategories) as [string, number][]).sort((x, y) => y[1] - x[1]);
                                                const CAT_COLORS = ['bg-amber-500', 'bg-sky-500', 'bg-violet-500', 'bg-rose-500', 'bg-teal-500'];
                                                const list = [...expenseRecords].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                                                return (<>
                                                    <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white p-4 shadow-md">
                                                        <p className="text-[11px] font-bold text-white/60">{tr("إجمالي المصاريف")}</p>
                                                        <p className="text-3xl font-black tabular-nums mt-1" dir="ltr">{totalExpenses.toLocaleString('en-US')} <span className="text-sm font-bold">{tr("ريال")}</span></p>
                                                        <p className="text-[11px] font-semibold text-white/60 mt-1">{tr("{0} عملية", list.length)}</p>
                                                    </div>
                                                    {cats.length > 0 && (
                                                        <div className="rounded-2xl border border-gray-100 dark:border-slate-800 p-4 space-y-3">
                                                            <h4 className="text-xs font-black text-gray-500">{tr("التوزيع حسب الفئة")}</h4>
                                                            <div className="flex h-2.5 rounded-full overflow-hidden bg-gray-100 dark:bg-slate-800">
                                                                {cats.map(([cat, amt], i) => <span key={cat} className={CAT_COLORS[i % CAT_COLORS.length]} style={{ width: `${(amt / (totalExpenses || 1)) * 100}%` }} />)}
                                                            </div>
                                                            {cats.map(([cat, amt], i) => (
                                                                <div key={cat} className="flex items-center justify-between gap-2">
                                                                    <span className="flex items-center gap-2 text-sm font-bold text-gray-700 dark:text-gray-300">
                                                                        <span className={`w-2.5 h-2.5 rounded-sm ${CAT_COLORS[i % CAT_COLORS.length]}`} />
                                                                        {categoryTranslations[cat] || cat}
                                                                        <span className="text-[11px] text-gray-400 tabular-nums">{Math.round((amt / (totalExpenses || 1)) * 100)}%</span>
                                                                    </span>
                                                                    <span className="text-sm font-black text-gray-900 dark:text-white tabular-nums" dir="ltr">{amt.toLocaleString('en-US')} <span className="text-[11px] font-bold text-gray-400">{tr("ريال")}</span></span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    <div className="rounded-2xl border border-gray-100 dark:border-slate-800 divide-y divide-gray-50 dark:divide-slate-800 overflow-hidden">
                                                        {list.map(exp => (
                                                            <div key={exp.id} className="flex items-center gap-3 px-3.5 py-2.5">
                                                                <div className="flex-1 min-w-0">
                                                                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{exp.title}</p>
                                                                    <p className="text-[11px] font-semibold text-gray-400 tabular-nums text-start">{new Date(exp.date).toLocaleDateString('en-GB')}</p>
                                                                </div>
                                                                <span className="text-sm font-black text-red-600 dark:text-red-400 tabular-nums shrink-0" dir="ltr">{exp.amount.toLocaleString('en-US')} <span className="text-[11px] font-bold">{tr("ريال")}</span></span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </>);
                                            })()}
                                        </div>
                                    )}
                        {activeReport === 'sales' && (
                                        <div className="space-y-4">

                                            {(() => {
                                                const list = [...salesRecords].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                                                return (<>
                                                    <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white p-4 shadow-md">
                                                        <p className="text-[11px] font-bold text-white/60">{tr("صافي المبيعات")}</p>
                                                        <p className="text-3xl font-black tabular-nums mt-1" dir="ltr">{totalSalesValue.toLocaleString('en-US')} <span className="text-sm font-bold">{tr("ريال")}</span></p>
                                                        <p className="text-[11px] font-semibold text-white/60 mt-1">{tr("{0} عملية", list.length)}</p>
                                                    </div>
                                                    {list.length === 0 ? (
                                                        <div className="rounded-2xl border border-dashed border-gray-200 dark:border-slate-700 py-10 text-center text-sm font-bold text-gray-400">{tr("لا توجد مبيعات بعد")}</div>
                                                    ) : (
                                                        <div className="rounded-2xl border border-gray-100 dark:border-slate-800 divide-y divide-gray-50 dark:divide-slate-800 overflow-hidden">
                                                            {list.map(exp => (
                                                                <div key={exp.id} className="flex items-center gap-3 px-3.5 py-2.5">
                                                                    <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 flex items-center justify-center shrink-0"><Banknote size={18} /></span>
                                                                    <div className="flex-1 min-w-0">
                                                                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{exp.title}</p>
                                                                        <p className="text-[11px] font-semibold text-gray-400 tabular-nums text-start">{new Date(exp.date).toLocaleDateString('en-GB')}</p>
                                                                    </div>
                                                                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0" dir="ltr">{exp.amount.toLocaleString('en-US')} <span className="text-[11px] font-bold">{tr("ريال")}</span></span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </>);
                                            })()}
                                        </div>
                                    )}
                        {activeReport === 'health' && (
                                        <div className="space-y-4">

                                            {(() => {
                                                const total = healthyCount + sickCount;
                                                const pct = total ? Math.round((healthyCount / total) * 100) : 100;
                                                return (
                                                    <div className="rounded-2xl border border-gray-100 dark:border-slate-800 p-4">
                                                        <div className="flex items-end justify-between">
                                                            <div>
                                                                <p className="text-[11px] font-bold text-gray-400">{tr("نسبة السليم")}</p>
                                                                <p className="text-3xl font-black text-emerald-600 tabular-nums leading-tight">{pct}%</p>
                                                            </div>
                                                            <p className="text-xs font-bold text-gray-400 tabular-nums">{tr("{0} رأس", total)}</p>
                                                        </div>
                                                        <div className="flex h-2.5 rounded-full overflow-hidden bg-gray-100 dark:bg-slate-800 mt-3">
                                                            <span className="bg-emerald-500" style={{ width: `${pct}%` }} />
                                                            <span className="bg-red-500 flex-1" style={{ display: sickCount ? undefined : 'none' }} />
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2 mt-3">
                                                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-400/10 px-3 py-2.5 flex items-center gap-2.5">
                                                                <span className="w-9 h-9 rounded-lg bg-white/70 dark:bg-slate-900 text-emerald-600 flex items-center justify-center"><Sym name="isolation" size={20} /></span>
                                                                <div>
                                                                    <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums leading-none">{healthyCount}</p>
                                                                    <p className="text-[11px] font-bold text-emerald-700/70 dark:text-emerald-300/70 mt-1">{tr("سليم")}</p>
                                                                </div>
                                                            </div>
                                                            <div className="rounded-xl bg-red-50 dark:bg-red-400/10 px-3 py-2.5 flex items-center gap-2.5">
                                                                <span className="w-9 h-9 rounded-lg bg-white/70 dark:bg-slate-900 text-red-600 flex items-center justify-center"><Sym name="sick" size={20} /></span>
                                                                <div>
                                                                    <p className="text-xl font-black text-red-700 dark:text-red-300 tabular-nums leading-none">{sickCount}</p>
                                                                    <p className="text-[11px] font-bold text-red-700/70 dark:text-red-300/70 mt-1">{tr("مريض")}</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        {sickCount === 0 && <p className="text-xs font-bold text-emerald-600 text-center mt-3">{tr("ما في حالات مرضية، كل الحلال سليم")}</p>}
                                                    </div>
                                                );
                                            })()}

                                            {sickCount > 0 && (
                                                <div className="space-y-2">
                                                    <h4 className="text-xs font-black text-gray-500 px-1">{tr("تحت المتابعة")} · {sickCount}</h4>
                                                    <div className="grid grid-cols-1 gap-2">
                                                        {activeSheepCtx.filter(s => s.status === 'sick').map(sheep => {
                                                            const sortedRecords = [...(sheep.medicalRecords || [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                                                            const latest = sortedRecords[0];
                                                            return (
                                                                <div key={sheep.id} className="bg-white p-3 rounded-2xl border border-red-100 flex flex-col gap-2.5 dark:bg-slate-800 dark:border-red-900/30">
                                                                    <div className="flex justify-between items-center">
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="w-8 h-8 bg-red-50 rounded-lg flex items-center justify-center text-red-600 dark:bg-red-900/20">
                                                                                <Sym name="sick" size={18} />
                                                                            </div>
                                                                            <div>
                                                                                <h4 className="font-black text-gray-900 dark:text-white text-xs">#{sheep.serialNumber} <span className="text-[11px] font-bold text-gray-400">({tr(sheep.type)})</span></h4>
                                                                                <p className="text-[11px] font-bold text-red-500 mt-0.5">{tr("مريض")}</p>
                                                                            </div>
                                                                        </div>
                                                                        {latest && <span className="text-[11px] font-bold bg-gray-50 px-2 py-0.5 rounded-lg border border-gray-100 dark:bg-slate-900 dark:border-slate-800">{latest.date ? (latest.date.includes('T') ? latest.date.split('T')[0] : latest.date) : ''}</span>}
                                                                    </div>
                                                                    {latest && (
                                                                        <div className="bg-gray-50/50 p-2.5 rounded-lg border border-gray-50 dark:bg-slate-900 dark:border-slate-800">
                                                                            <div className="flex justify-between mb-1">
                                                                                <span className="text-xs font-bold text-gray-900 dark:text-white">{latest.name}</span>
                                                                                <span className="text-[10px] font-bold text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded dark:bg-brand-900/20">{latest.type === 'treatment' ? tr("علاج") : tr("فحص")}</span>
                                                                            </div>
                                                                            {latest.notes && <p className="text-xs font-semibold text-gray-500">{latest.notes}</p>}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                        {activeReport === 'mortality' && (<>
                            <div className="rounded-2xl bg-gradient-to-br from-red-600 to-red-800 text-white p-4 shadow-md flex items-end justify-between">
                                <div>
                                    <p className="text-[11px] font-bold text-white/60">{tr("النافق")}</p>
                                    <p className="text-3xl font-black tabular-nums mt-1">{deceasedSheep.length} <span className="text-sm font-bold">{tr("رأس")}</span></p>
                                </div>
                                <p className="text-xs font-bold text-white/70">{tr("نسبة {0}%", mortalityRate)}</p>
                            </div>
                            {deceasedSheep.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-gray-200 dark:border-slate-700 py-10 text-center text-sm font-bold text-gray-400">{tr("ما في نفوق مسجل")}</div>
                            ) : (
                                <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                                    {[...deceasedSheep].sort((a, b) => new Date(b.exclusionDate || 0).getTime() - new Date(a.exclusionDate || 0).getTime()).map(s => (
                                        <div key={s.id} className="flex items-center gap-3 px-3.5 py-2.5">
                                            <span className="w-9 h-9 rounded-xl bg-red-50 text-red-600 dark:bg-red-400/10 flex items-center justify-center shrink-0"><Sym name="dead" size={18} /></span>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-black text-gray-900 dark:text-white tabular-nums">#{s.serialNumber} <span className="text-xs font-bold text-gray-400">{tr(s.type)} · {s.gender === 'male' ? tr("ذكر") : tr("أنثى")}</span></p>
                                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 truncate">{s.notes || tr("بدون سبب مسجل")}</p>
                                            </div>
                                            <span className="text-[11px] font-bold text-gray-400 tabular-nums shrink-0">{s.exclusionDate ? new Date(s.exclusionDate).toLocaleDateString('en-GB') : '-'}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>)}

                        {activeReport === 'production' && (<>
                            <div className="grid grid-cols-3 gap-2">
                                <Tile label={tr("أم")} value={totalMothers} tone="bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-300" />
                                <Tile label={tr("مولود")} value={children.length} tone="bg-pink-50 text-pink-700 dark:bg-pink-400/10 dark:text-pink-300" />
                                <Tile label={tr("أم منتجة")} value={productiveMothers} tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" />
                            </div>
                            <div className="rounded-2xl bg-white border border-gray-100 divide-y divide-gray-50 overflow-hidden dark:bg-slate-800 dark:border-slate-700 dark:divide-slate-700/60">
                                {mothersData.map(m => (
                                    <div key={m.id} className="flex items-center gap-3 px-3.5 py-2.5">
                                        <span className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-400/10 flex items-center justify-center shrink-0"><Sym name="birth" size={18} /></span>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-black text-gray-900 dark:text-white tabular-nums">#{m.serialNumber}</p>
                                            <p className="text-xs font-bold text-gray-400">{tr(m.type)} · {tr(getAnimalAgeLabel(m.birthDate))}</p>
                                        </div>
                                        <span className={`min-w-[64px] text-center text-xs font-black px-2 py-1 rounded-lg shrink-0 ${m.totalBirths ? 'bg-pink-50 text-pink-700 dark:bg-pink-400/10 dark:text-pink-300' : 'bg-gray-50 text-gray-400 dark:bg-slate-900'}`}>{m.totalBirths ? tr("{0} مولود", m.totalBirths) : tr("ما ولدت")}</span>
                                    </div>
                                ))}
                            </div>
                        </>)}
                    </div>

                    {/* Hidden Print View */}
                    {renderPrintView()}
                </main>
            </div>
        </div>
    );
};
