import React, { useEffect, useRef } from 'react';
import { LogIn, UserPlus, Dna, Smartphone, Languages, ChevronDown, Sparkles } from 'lucide-react';
import { HeartPulse, ShieldCheck, Wheat, Wallet, BarChart3, Users, MessageCircle, Bell, Warehouse } from './symIcons';

import { tr, isEnglish } from '../constants/i18n';
import { safeStorage } from '../utils/storage';

interface LandingPageProps {
  onLogin: () => void;
  onRegister: () => void;
}

const FEATURES = [
  { icon: Warehouse, title: "حظائر وأقسام", text: "قسّم حلالك على حظائر وأقسام (زرايب) بالترتيب اللي يناسبك، وانقل الحيوانات بينها بضغطة." },
  { icon: Dna, title: "سجل كل رأس", text: "رقم ولون الوسم، النوع، العمر، والأم — مع شجرة نسب تعرف منها كل مولود من أي أم." },
  { icon: HeartPulse, title: "الحمل والولادة", text: "تابع الحامل والمرضعة والفطام، وتعرف موعد الولادة المتوقع قبلها." },
  { icon: ShieldCheck, title: "التحصينات", text: "دليل تحصينات حسب النوع والعمر، وتنبيه على اللي فاته التطعيم." },
  { icon: Wheat, title: "مخزون العلف", text: "سجّل الشعير والتبن والأعلاف، والتطبيق يخصم الاستهلاك اليومي وينبهك قبل ما يخلص." },
  { icon: Wallet, title: "المالية", text: "المصاريف والمبيعات لكل حظيرة، وتعرف ربحك وخسارتك بوضوح." },
  { icon: BarChart3, title: "تقارير وإنتاج", text: "إنتاج الأمهات، أعداد الحلال حسب النوع والعمر، وتقارير تقدر تطبعها PDF." },
  { icon: Users, title: "العمال والصلاحيات", text: "ضيف عمالك وحدد لكل واحد وش يشوف ووش يقدر يعدّل." },
  { icon: MessageCircle, title: "محادثة الفريق", text: "تواصل مع عمالك داخل التطبيق بدل ما تضيع الرسايل." },
  { icon: Bell, title: "تنبيهات يومية", text: "تنبيهات للعلف والتحصينات والولادات توصلك على جوالك كل صباح." },
];

const STEPS = [
  { title: "سجّل كمالك", text: "أنشئ حساب المالك باسم مستخدم وكلمة مرور وبريدك." },
  { title: "ضيف حلالك", text: "أنشئ حظائرك وأقسامها، وسجّل حيواناتك رأس رأس." },
  { title: "شغّل فريقك", text: "ضيف العمال بصلاحياتهم، وتابع كل شي من جوالك." },
];

/** Marks `.reveal` elements with data-visible (an attribute React leaves alone, unlike className) as they scroll into view. */
const useReveal = (root: React.RefObject<HTMLElement | null>) => {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items: HTMLElement[] = [];
    el.querySelectorAll<HTMLElement>('.reveal').forEach((i) => items.push(i));
    if (!('IntersectionObserver' in window)) {
      items.forEach((i) => i.setAttribute('data-visible', ''));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.setAttribute('data-visible', ''); io.unobserve(e.target); }
      }),
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );
    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  }, [root]);
};

export const LandingPage: React.FC<LandingPageProps> = ({ onLogin, onRegister }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  useReveal(rootRef);

  const switchLanguage = () => {
    safeStorage.setItem('rai_lang', isEnglish ? 'ar' : 'en');
    window.location.reload();
  };

  return (
    <div ref={rootRef} className="min-h-screen bg-paper text-gray-800 dark:bg-slate-950 dark:text-gray-100" dir={isEnglish ? 'ltr' : 'rtl'}>
      {/* ===== Hero ===== */}
      <header className="relative overflow-hidden text-white">
        <div className="auth-bg" aria-hidden="true">
          <span className="auth-glow auth-glow-1" />
          <span className="auth-glow auth-glow-2" />
          <span className="auth-glow auth-glow-3" />
        </div>

        <nav className="relative z-10 max-w-6xl mx-auto flex items-center justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center">
              <Warehouse size={20} className="text-orange-100" strokeWidth={1.8} />
            </div>
            <span className="text-xl font-bold">{tr("راعي")}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={switchLanguage}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap text-white/80 hover:text-white hover:bg-white/10 transition"
            >
              <Languages size={16} />
              {isEnglish ? 'العربية' : 'English'}
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap bg-white/15 border border-white/25 backdrop-blur-sm hover:bg-white/25 transition"
            >
              <LogIn size={15} className="rtl:rotate-180" />
              {tr("تسجيل الدخول")}
            </button>
          </div>
        </nav>

        <div className="relative z-10 max-w-6xl mx-auto px-5 pt-14 pb-24 sm:pt-20 sm:pb-32 text-center">
          <div className="auth-logo mx-auto w-20 h-20 rounded-3xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center mb-7 shadow-2xl">
            <Warehouse size={40} className="text-orange-100" strokeWidth={1.5} />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[12.5px] font-bold text-orange-100 mb-5 animate-slide-up" style={{ animationDelay: '80ms' }}>
            <Sparkles size={13} />
            {tr("نظام إدارة الحظائر والمواشي")}
          </span>
          <h1 className="text-4xl sm:text-6xl font-bold leading-tight animate-slide-up" style={{ animationDelay: '140ms' }}>
            {tr("حلالك كله")}<br />
            <span className="text-orange-300">{tr("في جيبك")}</span>
          </h1>
          <p className="mt-5 max-w-xl mx-auto text-base sm:text-lg text-white/70 leading-relaxed animate-slide-up" style={{ animationDelay: '200ms' }}>
            {tr("راعي يجمع لك الحظائر والحلال والولادات والتحصينات والعلف والمصاريف في مكان واحد، بالعربي وعلى جوالك.")}
          </p>
          <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-sm sm:max-w-none mx-auto animate-slide-up" style={{ animationDelay: '260ms' }}>
            <button
              type="button"
              onClick={onRegister}
              className="flex items-center justify-center gap-2 px-7 py-4 rounded-2xl bg-white dark:bg-white text-brand-900 dark:text-brand-900 font-bold text-base shadow-2xl hover:bg-orange-50 transition"
            >
              <UserPlus size={20} />
              {tr("أنشئ حساب المالك")}
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="flex items-center justify-center gap-2 px-7 py-4 rounded-2xl bg-white/10 border border-white/25 text-white font-bold text-base backdrop-blur-sm hover:bg-white/20 transition"
            >
              <LogIn size={20} className="rtl:rotate-180" />
              {tr("عندي حساب — دخول")}
            </button>
          </div>
          <a href="#about" className="mt-12 inline-flex flex-col items-center gap-1 text-white/50 hover:text-white/80 text-xs font-bold transition">
            {tr("تعرّف على راعي")}
            <ChevronDown size={18} className="animate-bounce-subtle" />
          </a>
        </div>
        {/* Soft curve into the page */}
        <div className="absolute bottom-0 inset-x-0 h-10 bg-paper dark:bg-slate-950 rounded-t-sheet" />
      </header>

      {/* ===== What is Rai ===== */}
      <section id="about" className="max-w-6xl mx-auto px-5 pt-6 pb-14 scroll-mt-6">
        <div className="reveal max-w-2xl mx-auto text-center">
          <span className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("وش هو راعي؟")}</span>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-brand-900 dark:text-gray-100">{tr("دفتر الحلال، بس أذكى")}</h2>
          <p className="mt-4 text-gray-500 dark:text-gray-400 leading-loose">
            {tr("راعي تطبيق لأصحاب الحلال من غنم وماعز وغيرها. بدل الدفاتر والأوراق والحفظ بالراس، كل رأس عندك له سجل: من أمه، كم عمره، متى تحصّن، ومتى ولدت. وتعرف مخزون علفك ومصاريفك ومبيعاتك، وتشغّل عمالك بصلاحيات محددة.")}
          </p>
        </div>

        {/* Benefits */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { k: tr("ما يضيع عليك شي"), v: tr("كل ولادة وتحصين وحركة مسجلة بتاريخها.") },
            { k: tr("توفّر وقتك"), v: tr("التنبيهات تذكّرك بدال ما تراجع بنفسك.") },
            { k: tr("تعرف وضعك المالي"), v: tr("المصاريف والمبيعات قدامك لكل حظيرة.") },
          ].map((b, i) => (
            <div key={b.k} className="reveal rounded-card bg-brand-900 text-white p-5 dark:bg-slate-900 dark:border dark:border-slate-800" style={{ transitionDelay: `${i * 80}ms` }}>
              <div className="text-base font-bold text-orange-200">{b.k}</div>
              <p className="mt-1.5 text-sm text-white/70 leading-relaxed">{b.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== Features ===== */}
      <section className="max-w-6xl mx-auto px-5 pb-16">
        <div className="reveal text-center mb-8">
          <span className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("وش فايدته؟")}</span>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-brand-900 dark:text-gray-100">{tr("كل اللي تحتاجه لإدارة حلالك")}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <div
              key={title}
              className="reveal group flex gap-4 sm:block rounded-card bg-white border border-gray-100 p-4 sm:p-5 shadow-sm hover:shadow-lg hover:-translate-y-1 transition duration-300 dark:bg-slate-900 dark:border-slate-800"
              style={{ transitionDelay: `${(i % 3) * 70}ms` }}
            >
              <div className="shrink-0 w-11 h-11 rounded-2xl bg-brand-500/10 text-brand-600 flex items-center justify-center sm:mb-4 transition duration-300 group-hover:bg-brand-600 group-hover:text-white dark:bg-orange-400/10 dark:text-orange-400 dark:group-hover:bg-orange-400 dark:group-hover:text-slate-950">
                <Icon size={22} />
              </div>
              <div>
                <h3 className="font-bold text-brand-900 dark:text-gray-100">{tr(title)}</h3>
                <p className="mt-1 sm:mt-1.5 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">{tr(text)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ===== How it works ===== */}
      <section className="max-w-6xl mx-auto px-5 pb-16">
        <div className="reveal text-center mb-8">
          <span className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("كيف تبدأ؟")}</span>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-brand-900 dark:text-gray-100">{tr("ثلاث خطوات وتصير جاهز")}</h2>
        </div>
        <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="reveal relative rounded-card bg-paper-tint border border-paper-edge p-5 dark:bg-slate-900 dark:border-slate-800" style={{ transitionDelay: `${i * 90}ms` }}>
              <span className="w-9 h-9 rounded-xl bg-orange-500 text-white font-bold flex items-center justify-center mb-3 shadow-brand">{i + 1}</span>
              <h3 className="font-bold text-brand-900 dark:text-gray-100">{tr(s.title)}</h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">{tr(s.text)}</p>
            </li>
          ))}
        </ol>
        <div className="reveal mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-bold text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1.5"><Smartphone size={15} className="text-orange-500" />{tr("يشتغل على الجوال والكمبيوتر وتطبيق أندرويد")}</span>
          <span className="inline-flex items-center gap-1.5"><Languages size={15} className="text-orange-500" />{tr("عربي وإنجليزي، ووضع ليلي")}</span>
        </div>
      </section>

      {/* ===== About us ===== */}
      <section className="max-w-6xl mx-auto px-5 pb-16">
        <div className="reveal rounded-sheet bg-white border border-gray-100 p-7 sm:p-10 shadow-sm dark:bg-slate-900 dark:border-slate-800 grid sm:grid-cols-[auto,1fr] gap-6 items-center">
          <div className="w-16 h-16 rounded-2xl bg-brand-900 text-orange-200 flex items-center justify-center font-bold text-xl shadow-brand dark:bg-orange-500 dark:text-slate-950">
            Jβ
          </div>
          <div>
            <span className="text-xs font-bold text-orange-600 dark:text-orange-400">{tr("من نحن")}</span>
            <h2 className="mt-1 text-2xl font-bold text-brand-900 dark:text-gray-100">{tr("صُنع لأهل الحلال")}</h2>
            <p className="mt-3 text-gray-500 dark:text-gray-400 leading-loose">
              {tr("راعي من تطوير JokeR_β. بديناه لأننا نعرف تعب متابعة الحلال يدوياً، فسوّينا أداة بسيطة بلغتنا ولهجتنا، تمشي مع شغل الحظيرة اليومي وتكبر معك سواء عندك عشرة رؤوس أو ألف.")}
            </p>
          </div>
        </div>
      </section>

      {/* ===== Final CTA ===== */}
      <section className="max-w-6xl mx-auto px-5 pb-12">
        <div className="reveal relative overflow-hidden rounded-sheet text-white text-center px-6 py-12">
          <div className="auth-bg" aria-hidden="true"><span className="auth-glow auth-glow-1" /><span className="auth-glow auth-glow-2" /></div>
          <div className="relative">
            <h2 className="text-2xl sm:text-3xl font-bold">{tr("جاهز ترتّب حلالك؟")}</h2>
            <p className="mt-2 text-white/70">{tr("سجّل حساب المالك وابدأ خلال دقيقة.")}</p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center max-w-sm sm:max-w-none mx-auto">
              <button type="button" onClick={onRegister} className="flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white dark:bg-white text-brand-900 dark:text-brand-900 font-bold shadow-2xl hover:bg-orange-50 transition">
                <UserPlus size={19} />{tr("أنشئ حساب المالك")}
              </button>
              <button type="button" onClick={onLogin} className="flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white/10 border border-white/25 font-bold hover:bg-white/20 transition">
                <LogIn size={19} className="rtl:rotate-180" />{tr("تسجيل الدخول")}
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="pb-10 text-center text-xs text-gray-400 font-mono tracking-widest">
        {tr("JokeR_B : تطوير وبرمجة")}
      </footer>
    </div>
  );
};
