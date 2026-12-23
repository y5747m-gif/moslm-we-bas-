"use client";

// موسم آخر العام (١ ديسمبر – ١٥ يناير): افتتاحية العام الجديد وبطاقات تذكيرية.
// ملاحظة: الفتوى لم تعد قسماً مثبتاً في الواجهة — صارت رسالة تظهر عند دخول
// التطبيق مرة في اليوم (FatwaOnEntry بالأسفل) ومصدرها موثّق وقابل للتحقق.
import { useEffect, useState } from "react";
import { AlarmClock, BookOpen, ExternalLink, ScrollText, X } from "lucide-react";
import { HADITHS, VERSES, type SacredHadith, type SacredVerse } from "../../lib/sacredTexts";
import { useBackLayer } from "./useBackLayer";

const SURAH_NAMES: Record<string, [string, string]> = {
  "19": ["مريم", "Maryam"],
  "25": ["الفرقان", "Al-Furqan"],
  "59": ["الحشر", "Al-Hashr"],
  "60": ["الممتحنة", "Al-Mumtahanah"],
};

export function inSeason(date: Date): boolean {
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 15);
}

function openingKey(date: Date): string {
  return `hatsally-opening-${date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear()}`;
}

function Verse({ verse, language }: { verse: SacredVerse; language: "ar" | "en" }) {
  const [surah, ayah] = verse.ref.split(":");
  const [arName, enName] = SURAH_NAMES[surah] ?? ["", ""];
  return (
    <figure>
      <blockquote className="quran text-xl leading-[2.4]" dir="rtl" lang="ar">
        ﴿{verse.ar}﴾
      </blockquote>
      {language === "en" && <p className="mt-1 text-sm leading-relaxed opacity-70">{verse.en}</p>}
      <figcaption className="mt-1 text-xs opacity-50">
        {language === "ar" ? `${arName}: ${Number(ayah).toLocaleString("ar-EG")}` : `${enName} ${verse.ref}`}
      </figcaption>
    </figure>
  );
}

function Hadith({ hadith, language }: { hadith: SacredHadith; language: "ar" | "en" }) {
  return (
    <figure>
      <blockquote className="text-base font-bold leading-[2.1]" dir="rtl" lang="ar">
        «{hadith.ar}»
      </blockquote>
      {language === "en" && <p className="mt-1 text-sm leading-relaxed opacity-70">“{hadith.en}”</p>}
      <figcaption className="mt-1 text-xs opacity-50">{hadith.source[language]}</figcaption>
    </figure>
  );
}

/** افتتاحية العام الجديد: تظهر مرة واحدة لكل موسم. */
export function NewYearOpening({ language, onSetAlarm, onReadQuran }: { language: "ar" | "en"; onSetAlarm: () => void; onReadQuran: () => void }) {
  const ar = language === "ar";
  const [open, setOpen] = useState(false);
  const [hijri, setHijri] = useState("");

  useEffect(() => {
    const id = setTimeout(() => {
      const now = new Date();
      if (!inSeason(now) || localStorage.getItem(openingKey(now)) || localStorage.getItem("hatsally-session")) return;
      setOpen(true);
    }, 400);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      try {
        setHijri(
          new Intl.DateTimeFormat(`${ar ? "ar-SA" : "en"}-u-ca-islamic-umalqura`, { day: "numeric", month: "long", year: "numeric" }).format(new Date()),
        );
      } catch {}
    }, 0);
    return () => clearTimeout(id);
  }, [open, ar]);

  const close = () => {
    localStorage.setItem(openingKey(new Date()), "seen");
    setOpen(false);
  };
  useBackLayer(open, close);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="opening-title" dir={ar ? "rtl" : "ltr"} className="fixed inset-0 z-[110] overflow-y-auto text-emerald-50 animate-dhikr-in" style={{ background: "radial-gradient(130% 80% at 50% 0%, #1e1b4b 0%, #0b1330 40%, #05120f 100%)" }}>
      <button onClick={close} aria-label={ar ? "تخطّي" : "Skip"} className="fixed end-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
        <X className="h-5 w-5" />
      </button>
      <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-6 px-6 pb-10 pt-20 text-center">
        <div>
          {hijri && <p className="text-xs text-amber-200/80">{hijri}</p>}
          <h2 id="opening-title" className="mt-2 text-3xl font-black leading-snug">
            {ar ? "عامٌ من عمرك يمضي" : "Another year of your life is passing"}
          </h2>
          <p className="mt-2 text-sm text-emerald-100/70">
            {ar ? "رأس السنة ليس عيداً لنا، لكنه تذكير بأن العمر يمضي. فماذا قدّمت لغد؟" : "New Year isn't one of our Eids, but it reminds us that life is passing. What have you sent ahead for tomorrow?"}
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
          <Verse verse={VERSES.lookAhead} language={language} />
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
          <Hadith hadith={HADITHS.askedAboutLife} language={language} />
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
          <Hadith hadith={HADITHS.twoBlessings} language={language} />
        </div>
        <div className="space-y-2">
          <button
            onClick={() => {
              close();
              setTimeout(onSetAlarm, 60);
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-emerald-400 text-base font-black text-black"
          >
            <AlarmClock className="h-5 w-5" />
            {ar ? "ابدأ عامك بصلاة الفجر" : "Start the year with Fajr"}
          </button>
          <button
            onClick={() => {
              close();
              setTimeout(onReadQuran, 60);
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-white/20 text-sm font-bold"
          >
            <BookOpen className="h-4 w-4" />
            {ar ? "افتح المصحف" : "Open the Quran"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * بطاقات «المسلم وأعياد آخر العام» التذكيرية (آيات وأحاديث فقط).
 * الفتوى نفسها ليست هنا — انظر FatwaOnEntry التي تظهر عند دخول التطبيق.
 */
export function SeasonCards({ language, dark }: { language: "ar" | "en"; dark: boolean }) {
  const ar = language === "ar";
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setVisible(inSeason(new Date())), 0);
    return () => clearTimeout(id);
  }, []);
  if (!visible) return null;

  const card = `rounded-3xl border p-5 ${dark ? "border-white/10 bg-white/[0.03]" : "border-zinc-200 bg-white"}`;
  const cards = [
    { title: ar ? "لنا عيدان" : "We have two Eids", body: <Hadith hadith={HADITHS.twoEids} language={language} /> },
    { title: ar ? "لا نشهد الزور" : "We don't take part", body: <Verse verse={VERSES.noFalsehood} language={language} /> },
    { title: ar ? "عيسى عليه السلام عبدُ الله ونبيُّه" : "Jesus is Allah's servant and prophet", body: <Verse verse={VERSES.isaServant} language={language} /> },
    { title: ar ? "ونُحسن إلى جيراننا" : "We are kind to our neighbours", body: <Verse verse={VERSES.kindness} language={language} /> },
  ];

  return (
    <section id="season" className="relative z-10 mx-auto max-w-7xl px-6 py-16" aria-labelledby="season-title">
      <div className="mx-auto mb-8 max-w-2xl text-center">
        <h2 id="season-title" className="text-3xl font-black tracking-tight">
          {ar ? "المسلم وأعياد آخر العام" : "Muslims and the year-end holidays"}
        </h2>
        <p className="mt-3 text-sm leading-relaxed opacity-70">
          {ar ? "الكريسماس ورأس السنة الميلادية: ماذا نعتقد، وكيف نتعامل؟" : "Christmas and New Year: what we believe and how we behave"}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <div key={c.title} className={card}>
            <h3 className={`mb-3 text-sm font-black ${dark ? "text-amber-300" : "text-amber-700"}`}>{c.title}</h3>
            {c.body}
          </div>
        ))}
      </div>
    </section>
  );
}

/** الاسم القديم احتفاظاً بالتوافق — لم يعد يعرض بطاقة فتوى مثبتة في الواجهة. */
export const SeasonSection = SeasonCards;

/**
 * الفتوى الموثّقة 📜
 * المصدر: إسلام ويب — «حكم الاحتفال بعيد أول السنة الميلادية الكريسمس»، الفتوى رقم 26883
 * https://www.islamweb.net/ar/fatwa/26883/
 * تم التحقق من وجود الصفحة ومطابقة خلاصتها لنص إجابتها المنشور (الكتاب والسنة والإجماع والاعتبار).
 * هذه خلاصة منقولة من المصدر للتنبيه فقط، والنص الكامل يُقرأ في رابطه.
 */
export const FATWA_SOURCE_URL = "https://www.islamweb.net/ar/fatwa/26883/";

function fatwaDayKey(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `hatsally-fatwa-seen-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/**
 * رسالة الفتوى عند دخول التطبيق: تظهر مرة واحدة كل يوم داخل موسم آخر العام،
 * ولا تظهر أثناء رنين المنبه أو فوق افتتاحية العام الجديد.
 */
export function FatwaOnEntry({ language, dark }: { language: "ar" | "en"; dark: boolean }) {
  const ar = language === "ar";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const now = new Date();
        if (!inSeason(now)) return;
        if (localStorage.getItem(fatwaDayKey(now))) return;
        // جلسة منبه قائمة؟ لا نقاطع الرنين برسالة
        if (localStorage.getItem("hatsally-session")) return;
        // افتتاحية العام الجديد لم تُعرض بعد في هذا الموسم؟ اتركها تأخذ الأولوية اليوم
        if (!localStorage.getItem(openingKey(now))) return;
        setOpen(true);
      } catch {}
    }, 1200);
    return () => clearTimeout(id);
  }, []);

  const close = () => {
    try {
      localStorage.setItem(fatwaDayKey(new Date()), "seen");
    } catch {}
    setOpen(false);
  };
  useBackLayer(open, close);

  if (!open) return null;

  const shell = dark
    ? "border-amber-400/25 bg-[#171204]/95 text-amber-50 shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
    : "border-amber-300 bg-amber-50 text-amber-950 shadow-2xl";
  const muted = dark ? "text-amber-200/70" : "text-amber-900/70";

  return (
    <div className="fixed inset-0 z-[105] flex items-end justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center" role="dialog" aria-modal="true" aria-labelledby="fatwa-entry-title" dir={ar ? "rtl" : "ltr"}>
      <button aria-label={ar ? "إغلاق" : "Close"} onClick={close} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div className={`relative w-full max-w-md rounded-[1.8rem] border p-6 animate-dhikr-in ${shell}`}>
        <button onClick={close} aria-label={ar ? "إغلاق" : "Close"} className={`absolute end-4 top-4 flex h-9 w-9 items-center justify-center rounded-full ${dark ? "bg-white/10 hover:bg-white/20" : "bg-black/5 hover:bg-black/10"}`}>
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-amber-500" />
          <p className="text-xs font-black tracking-wide">{ar ? "رسالة اليوم عند دخول التطبيق" : "Today's message on entry"}</p>
        </div>
        <h2 id="fatwa-entry-title" className="mt-2 text-xl font-black leading-snug">
          {ar ? "فتوى: حكم الاحتفال بالكريسمس ورأس السنة الميلادية" : "Fatwa: ruling on celebrating Christmas and the Gregorian New Year"}
        </h2>
        <p className={`mt-3 text-sm leading-loose ${muted}`}>
          {ar
            ? "الخلاصة كما في فتوى إسلام ويب رقم ٢٦٨٨٣: لا يجوز للمسلم مشاركة أهل الكتاب في الاحتفال بعيد الكريسمس (أول السنة الميلادية) ولا تهنئتهم به، لأن الأعياد من شعار الدين، مع العدل وحسن الخلق والبرّ مع الجيران والزملاء. اقرأ الإجابة كاملة بالأدلة من المصدر نفسه."
            : "In short, per IslamWeb fatwa no. 26883: a Muslim may not join the People of the Book in celebrating Christmas (the Gregorian New Year) nor congratulate them for it, since holidays are part of a religion's identity — while still treating neighbours and colleagues with justice, kindness and good character. Read the full, evidence-based answer from the source itself."}
        </p>
        <a
          href={FATWA_SOURCE_URL}
          target="_blank"
          rel="noreferrer"
          className={`mt-3 inline-flex items-center gap-1 text-xs font-bold underline ${dark ? "text-amber-300" : "text-amber-700"}`}
        >
          {ar ? "إسلام ويب — الفتوى ٢٦٨٨٣: حكم الاحتفال بعيد أول السنة الميلادية (الكريسمس)" : "IslamWeb — Fatwa 26883: Ruling on celebrating the Gregorian New Year / Christmas (Arabic)"}
          <ExternalLink className="h-3 w-3" />
        </a>
        <p className={`mt-2 text-[11px] leading-relaxed ${muted}`}>
          {ar
            ? "نقلٌ موثّق من المصدر للتنبيه، ولسنا جهة إفتاء — عند الحاجة اسأل من تثق بعلمه."
            : "A verified summary from the source for awareness; we are not a fatwa body — when in need, ask a scholar you trust."}
        </p>
        <button onClick={close} className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-amber-400 text-sm font-black text-black hover:bg-amber-300">
          {ar ? "فهمت — جزاك الله خيراً" : "Understood — Jazakum Allahu khayran"}
        </button>
      </div>
    </div>
  );
}
