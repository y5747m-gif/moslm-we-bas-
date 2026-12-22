"use client";

// موسم آخر العام (١ ديسمبر – ١٥ يناير): افتتاحية العام الجديد وقسم أعياد رأس السنة.
import { useEffect, useState } from "react";
import { AlarmClock, BookOpen, ExternalLink, X } from "lucide-react";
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

/** قسم «الكريسماس ورأس السنة». */
export function SeasonSection({ language, dark }: { language: "ar" | "en"; dark: boolean }) {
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
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <div key={c.title} className={card}>
            <h3 className={`mb-3 text-sm font-black ${dark ? "text-amber-300" : "text-amber-700"}`}>{c.title}</h3>
            {c.body}
          </div>
        ))}
      </div>
      <div className={`mt-4 ${card}`}>
        <p className="text-sm leading-loose">
          {ar
            ? "الخلاصة كما في فتوى إسلام ويب: لا يشارك المسلم في الاحتفال بعيد الميلاد أو رأس السنة بوصفهما عيداً، ولا يهنّئ بهما، مع العدل وحسن الخلق مع الجيران والزملاء. وفي التهنئة المجردة خلاف بين بعض المعاصرين، فاسأل من تثق بعلمه."
            : "In short, following IslamWeb's fatwa: Muslims don't celebrate Christmas or New Year as holidays or send holiday congratulations, while treating neighbours and colleagues with justice and good character. Some contemporary scholars differ on a plain courtesy greeting, so ask a scholar you trust."}
        </p>
        <a href="https://www.islamweb.net/ar/fatwa/26883/" target="_blank" rel="noreferrer" className={`mt-2 inline-flex items-center gap-1 text-xs font-bold underline ${dark ? "text-emerald-300" : "text-emerald-700"}`}>
          {ar ? "إسلام ويب — الفتوى ٢٦٨٨٣" : "IslamWeb fatwa 26883 (Arabic)"} <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </section>
  );
}
