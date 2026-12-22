"use client";

// المصحف: رواية حفص، الرسم العثماني لمجمع الملك فهد + ترجمة Pickthall.
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Search } from "lucide-react";
import ReaderShell, { useReadingScale } from "./ReaderShell";
import { useBackLayer } from "./useBackLayer";
import { loadJson, normalizeArabic, type SurahMeta } from "../../lib/textData";
import { BASMALA } from "../../lib/sacredTexts";

const LAST_KEY = "hatsally-quran-last";

interface Position {
  surah: number;
  ayah: number;
}

const arabicNumber = (n: number) => n.toLocaleString("ar-EG", { useGrouping: false });

export default function QuranReader({ language, onClose }: { language: "ar" | "en"; onClose: () => void }) {
  const ar = language === "ar";
  const [surahs, setSurahs] = useState<SurahMeta[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [verses, setVerses] = useState<{ surah: number; ar: string[]; en: string[] | null } | null>(null);
  const [translated, setTranslated] = useState(!ar);
  const [query, setQuery] = useState("");
  const [last, setLast] = useState<Position | null>(null);
  const [error, setError] = useState(false);
  const [scale, changeScale] = useReadingScale();
  const scroller = useRef<HTMLDivElement>(null);
  /** الآية التي نقفز إليها بعد تحميل السورة (متابعة القراءة) */
  const jumpTo = useRef(0);

  const closeSurah = useCallback(() => setOpen(null), []);
  useBackLayer(true, onClose);
  useBackLayer(open !== null, closeSurah);

  useEffect(() => {
    loadJson<SurahMeta[]>("/data/quran/surahs.json")
      .then((list) => {
        setSurahs(list);
        try {
          setLast(JSON.parse(localStorage.getItem(LAST_KEY) || "null"));
        } catch {}
      })
      .catch(() => setError(true));
    // خزّن المصحف كله في الخلفية ليُقرأ بدون إنترنت (نسخة المتصفح)
    navigator.serviceWorker?.controller?.postMessage({ type: "CACHE_QURAN" });
  }, []);

  useEffect(() => {
    if (open === null) return;
    let current = true;
    Promise.all([
      loadJson<string[]>(`/data/quran/ar/${open}.json`),
      translated ? loadJson<string[]>(`/data/quran/en/${open}.json`) : Promise.resolve(null),
    ])
      .then(([arabic, english]) => {
        if (current) setVerses({ surah: open, ar: arabic, en: english });
      })
      .catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [open, translated]);

  // بعد ظهور السورة: اذهب إلى آية المتابعة أو أعلى الصفحة
  useEffect(() => {
    if (!verses) return;
    const target = jumpTo.current;
    jumpTo.current = 0;
    const el = target > 1 ? scroller.current?.querySelector(`[data-ayah="${target}"]`) : null;
    if (el) el.scrollIntoView({ block: "center" });
    else scroller.current?.scrollTo({ top: 0 });
  }, [verses?.surah]); // eslint-disable-line react-hooks/exhaustive-deps

  const remember = (position: Position) => {
    setLast(position);
    localStorage.setItem(LAST_KEY, JSON.stringify(position));
  };

  const show = (surah: number, ayah = 0) => {
    jumpTo.current = ayah;
    setError(false);
    setOpen(surah);
    if (!ayah) remember({ surah, ayah: 1 });
  };

  const meta = open !== null ? surahs?.[open - 1] : undefined;
  const text = verses && verses.surah === open ? verses : null;
  const q = normalizeArabic(query);
  const matches = surahs?.filter(
    (s) => !q || String(s.n) === q || arabicNumber(s.n) === query.trim() || normalizeArabic(s.ar).includes(q) || s.en.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q),
  );
  const lastMeta = last ? surahs?.[last.surah - 1] : undefined;

  return (
    <ReaderShell
      language={language}
      title={meta ? (ar ? `سورة ${meta.ar}` : `Surah ${meta.en}`) : ar ? "القرآن الكريم" : "The Holy Quran"}
      onClose={onClose}
      onBack={open !== null ? closeSurah : undefined}
      onScale={changeScale}
      translation={open !== null ? { on: translated, toggle: () => setTranslated((v) => !v) } : undefined}
      scrollRef={scroller}
    >
      {error && (
        <p className="rounded-2xl bg-red-500/20 p-4 text-center text-sm">
          {ar ? "تعذّر تحميل النص. تحقق من الاتصال ثم أعد المحاولة." : "Couldn't load the text. Check your connection and try again."}
        </p>
      )}

      {open === null ? (
        <>
          {lastMeta && last && (
            <button onClick={() => show(last.surah, last.ayah)} className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-start">
              <BookOpen className="h-6 w-6 text-emerald-300" />
              <span className="flex-1">
                <span className="block text-xs text-emerald-200/70">{ar ? "متابعة القراءة" : "Continue reading"}</span>
                <span className="font-black">
                  {ar ? `سورة ${lastMeta.ar} — الآية ${arabicNumber(last.ayah)}` : `${lastMeta.en} — verse ${last.ayah}`}
                </span>
              </span>
            </button>
          )}
          <label className="relative mb-3 block">
            <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ar ? "ابحث باسم السورة أو رقمها" : "Search by name or number"}
              className="h-12 w-full rounded-full border border-white/10 bg-white/5 pe-4 ps-11 text-sm outline-none focus:border-emerald-400/60"
            />
          </label>
          {!surahs && !error && <p className="py-10 text-center text-sm opacity-60">{ar ? "جارٍ التحميل..." : "Loading..."}</p>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {matches?.map((s) => (
              <li key={s.n}>
                <button onClick={() => show(s.n)} className="flex w-full items-center gap-3 rounded-2xl bg-white/[0.04] p-3 text-start hover:bg-white/10">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-sm font-black text-emerald-200">
                    {ar ? arabicNumber(s.n) : s.n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-black">{ar ? s.ar : s.en}</span>
                    <span className="block truncate text-xs opacity-60">
                      {ar
                        ? `${s.place === "meccan" ? "مكية" : "مدنية"} • ${arabicNumber(s.ayat)} آية`
                        : `${s.meaning} • ${s.ayat} verses`}
                    </span>
                  </span>
                  <span className="quran text-lg text-amber-200/80" lang="ar">
                    {ar ? "" : s.ar}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-[11px] leading-relaxed opacity-40">
            {ar
              ? "النص: الرسم العثماني لمجمع الملك فهد (رواية حفص) عبر quran-api. الترجمة: Pickthall. أسماء السور: quran-json (CC BY-SA 4.0)."
              : "Text: King Fahd Complex Uthmani script (Hafs) via quran-api. Translation: Pickthall. Surah names: quran-json (CC BY-SA 4.0)."}
          </p>
        </>
      ) : (
        <>
          {!text && !error && <p className="py-10 text-center text-sm opacity-60">{ar ? "جارٍ التحميل..." : "Loading..."}</p>}
          {text && meta && (
            <>
              {meta.n !== 1 && meta.n !== 9 && (
                <p className="quran mb-4 text-center text-2xl text-amber-200" dir="rtl" lang="ar">
                  {BASMALA}
                </p>
              )}
              {text.en ? (
                <ol className="space-y-3">
                  {text.ar.map((verse, i) => (
                    <li key={i} data-ayah={i + 1}>
                      <button
                        onClick={() => remember({ surah: meta.n, ayah: i + 1 })}
                        className={`w-full rounded-2xl p-3 text-start ${last?.surah === meta.n && last.ayah === i + 1 ? "bg-emerald-400/15" : "hover:bg-white/5"}`}
                      >
                        <p className="quran text-right leading-[2.4]" dir="rtl" lang="ar" style={{ fontSize: `${1.6 * scale}rem` }}>
                          {verse} {"\u06DD"}
                          {arabicNumber(i + 1)}
                        </p>
                        <p dir="ltr" className="mt-2 text-left leading-relaxed text-emerald-100/70" style={{ fontSize: `${0.9 * scale}rem` }}>
                          {i + 1}. {text.en![i]}
                        </p>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="quran text-justify leading-[2.6]" dir="rtl" lang="ar" style={{ fontSize: `${1.6 * scale}rem` }}>
                  {text.ar.map((verse, i) => (
                    <span
                      key={i}
                      data-ayah={i + 1}
                      role="button"
                      tabIndex={0}
                      onClick={() => remember({ surah: meta.n, ayah: i + 1 })}
                      onKeyDown={(e) => e.key === "Enter" && remember({ surah: meta.n, ayah: i + 1 })}
                      className={`cursor-pointer rounded-lg ${last?.surah === meta.n && last.ayah === i + 1 ? "bg-emerald-400/20" : ""}`}
                    >
                      {verse}{" "}
                      <span className="text-amber-300">
                        {"\u06DD"}
                        {arabicNumber(i + 1)}
                      </span>{" "}
                    </span>
                  ))}
                </p>
              )}
              <p className="mt-3 text-center text-[11px] opacity-40">{ar ? "اضغط على آية لحفظ موضع قراءتك" : "Tap a verse to bookmark it"}</p>
              <div className="mt-4 flex gap-2">
                {meta.n > 1 && (
                  <button onClick={() => show(meta.n - 1)} className="flex h-12 flex-1 items-center justify-center gap-1 rounded-full bg-white/10 text-sm font-bold">
                    {ar ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                    {ar ? surahs?.[meta.n - 2]?.ar : surahs?.[meta.n - 2]?.en}
                  </button>
                )}
                {meta.n < 114 && (
                  <button onClick={() => show(meta.n + 1)} className="flex h-12 flex-1 items-center justify-center gap-1 rounded-full bg-emerald-400 text-sm font-black text-black">
                    {ar ? surahs?.[meta.n]?.ar : surahs?.[meta.n]?.en}
                    {ar ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </ReaderShell>
  );
}
