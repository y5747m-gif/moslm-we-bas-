"use client";

// الأربعون النووية: ٤٢ حديثاً مع الترجمة الإنجليزية.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ReaderShell, { useReadingScale } from "./ReaderShell";
import { useBackLayer } from "./useBackLayer";
import { loadJson, type NawawiHadith } from "../../lib/textData";

const LAST_KEY = "hatsally-nawawi-last";
const arabicNumber = (n: number) => n.toLocaleString("ar-EG");

export default function NawawiReader({ language, onClose }: { language: "ar" | "en"; onClose: () => void }) {
  const ar = language === "ar";
  const [hadiths, setHadiths] = useState<NawawiHadith[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [translated, setTranslated] = useState(!ar);
  const [last, setLast] = useState(0);
  const [error, setError] = useState(false);
  const [scale, changeScale] = useReadingScale();
  const scroller = useRef<HTMLDivElement>(null);

  const closeHadith = useCallback(() => setOpen(null), []);
  useBackLayer(true, onClose);
  useBackLayer(open !== null, closeHadith);

  useEffect(() => {
    loadJson<NawawiHadith[]>("/data/nawawi.json")
      .then((list) => {
        setHadiths(list);
        setLast(Number(localStorage.getItem(LAST_KEY)) || 0);
      })
      .catch(() => setError(true));
  }, []);

  const show = (n: number) => {
    setOpen(n);
    setLast(n);
    localStorage.setItem(LAST_KEY, String(n));
    scroller.current?.scrollTo({ top: 0 });
  };

  const hadith = open !== null ? hadiths?.find((h) => h.n === open) : undefined;

  return (
    <ReaderShell
      language={language}
      title={hadith ? (ar ? `الحديث ${arabicNumber(hadith.n)}` : `Hadith ${hadith.n}`) : ar ? "الأربعون النووية" : "An-Nawawi's Forty Hadith"}
      onClose={onClose}
      onBack={open !== null ? closeHadith : undefined}
      onScale={changeScale}
      translation={open !== null ? { on: translated, toggle: () => setTranslated((v) => !v) } : undefined}
      scrollRef={scroller}
    >
      {error && <p className="rounded-2xl bg-red-500/20 p-4 text-center text-sm">{ar ? "تعذّر تحميل الأحاديث" : "Couldn't load the hadiths"}</p>}
      {!hadiths && !error && <p className="py-10 text-center text-sm opacity-60">{ar ? "جارٍ التحميل..." : "Loading..."}</p>}

      {hadiths && !hadith && (
        <ol className="space-y-2">
          {hadiths.map((h) => (
            <li key={h.n}>
              <button onClick={() => show(h.n)} className={`flex w-full items-center gap-3 rounded-2xl p-3 text-start hover:bg-white/10 ${last === h.n ? "bg-emerald-400/15" : "bg-white/[0.04]"}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-sm font-black text-amber-200">
                  {ar ? arabicNumber(h.n) : h.n}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-bold leading-relaxed">{ar ? h.arTitle : h.enTitle}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {hadith && (
        <article>
          <p className="whitespace-pre-line rounded-3xl border border-amber-300/20 bg-amber-300/[0.06] p-5 font-semibold leading-[2.3]" dir="rtl" lang="ar" style={{ fontSize: `${1.15 * scale}rem` }}>
            {hadith.ar}
          </p>
          {translated && (
            <p className="mt-4 whitespace-pre-line rounded-3xl bg-white/[0.04] p-5 leading-relaxed text-emerald-100/80" dir="ltr" lang="en" style={{ fontSize: `${0.95 * scale}rem` }}>
              {hadith.en}
            </p>
          )}
          <p className="mt-3 text-center text-[11px] opacity-40">
            {ar ? "متن الأربعين النووية للإمام النووي — البيانات: hadith-api" : "An-Nawawi's Forty Hadith — data: hadith-api"}
          </p>
          <div className="mt-4 flex gap-2">
            {hadith.n > 1 && (
              <button onClick={() => show(hadith.n - 1)} className="flex h-12 flex-1 items-center justify-center gap-1 rounded-full bg-white/10 text-sm font-bold">
                {ar ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                {ar ? "السابق" : "Previous"}
              </button>
            )}
            {hadith.n < (hadiths?.length ?? 0) && (
              <button onClick={() => show(hadith.n + 1)} className="flex h-12 flex-1 items-center justify-center gap-1 rounded-full bg-emerald-400 text-sm font-black text-black">
                {ar ? "التالي" : "Next"}
                {ar ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            )}
          </div>
        </article>
      )}
    </ReaderShell>
  );
}
