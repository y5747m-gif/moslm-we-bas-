"use client";

// إطار القراءة المشترك (المصحف والأربعون): رأس ثابت، حجم خط، إغلاق.
import { useCallback, useEffect, useState, type ReactNode, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Languages, Minus, Plus, X } from "lucide-react";

const SCALE_KEY = "hatsally-reading-scale";

/** حجم خط القراءة المحفوظ */
export function useReadingScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const saved = Number(localStorage.getItem(SCALE_KEY));
    if (saved >= 0.8 && saved <= 2) {
      const id = setTimeout(() => setScale(saved), 0);
      return () => clearTimeout(id);
    }
  }, []);
  const change = useCallback((delta: number) => {
    setScale((value) => {
      const next = Math.min(2, Math.max(0.8, Math.round((value + delta) * 10) / 10));
      localStorage.setItem(SCALE_KEY, String(next));
      return next;
    });
  }, []);
  return [scale, change] as const;
}

interface ShellProps {
  language: "ar" | "en";
  title: string;
  onClose: () => void;
  onBack?: () => void;
  onScale: (delta: number) => void;
  translation?: { on: boolean; toggle: () => void };
  scrollRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

export default function ReaderShell({ language, title, onClose, onBack, onScale, translation, scrollRef, children }: ShellProps) {
  const ar = language === "ar";

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") (onBack ?? onClose)();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onBack, onClose]);

  const button = "flex h-10 min-w-10 shrink-0 items-center justify-center rounded-full bg-white/10 px-2 hover:bg-white/20";

  return (
    <div role="dialog" aria-modal="true" aria-label={title} dir={ar ? "rtl" : "ltr"} className="fixed inset-0 z-[120] flex flex-col bg-[#05120f] text-emerald-50 animate-dhikr-in">
      <header className="flex items-center gap-2 border-b border-white/10 px-3 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))]">
        {onBack ? (
          <button onClick={onBack} className={button} aria-label={ar ? "رجوع" : "Back"}>
            {ar ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
        ) : (
          <button onClick={onClose} className={button} aria-label={ar ? "إغلاق" : "Close"}>
            <X className="h-5 w-5" />
          </button>
        )}
        <h2 className="min-w-0 flex-1 truncate text-base font-black">{title}</h2>
        {translation && (
          <button onClick={translation.toggle} aria-pressed={translation.on} className={`${button} ${translation.on ? "!bg-emerald-400 text-black" : ""}`} aria-label={ar ? "الترجمة الإنجليزية" : "English translation"}>
            <Languages className="h-5 w-5" />
          </button>
        )}
        <button onClick={() => onScale(-0.1)} className={button} aria-label={ar ? "تصغير الخط" : "Smaller text"}>
          <Minus className="h-4 w-4" />
        </button>
        <button onClick={() => onScale(0.1)} className={button} aria-label={ar ? "تكبير الخط" : "Larger text"}>
          <Plus className="h-4 w-4" />
        </button>
        {onBack && (
          <button onClick={onClose} className={button} aria-label={ar ? "إغلاق" : "Close"}>
            <X className="h-5 w-5" />
          </button>
        )}
      </header>
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-2xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">{children}</div>
      </div>
    </div>
  );
}
