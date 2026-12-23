"use client";

// اختيار نغمة المنبه من ملفات الهاتف (وفي أندرويد من نغمات النظام أيضاً).
import { useRef } from "react";
import { BellRing, Check, FolderOpen, Loader2, Music, Play, Square, Trash2 } from "lucide-react";
import type { ToneError, ToneSource } from "../../lib/customTone";

interface Props {
  language: "ar" | "en";
  dark: boolean;
  native: boolean;
  /** null = لم يختر المستخدم نغمة بعد */
  name: string | null;
  selected: boolean;
  busy: boolean;
  playing: boolean;
  error: ToneError | null;
  onPickNative: (source: ToneSource) => void;
  onPickFile: (file: File) => void;
  onSelect: () => void;
  onPreview: () => void;
  onRemove: () => void;
}

const TEXT = {
  ar: {
    title: "نغمتي من الهاتف",
    empty: "اختر أي ملف صوتي من هاتفك ليرنّ به المنبه",
    unnamed: "نغمتي",
    active: "هذه نغمة المنبه الآن",
    inactive: "اضغط لاستخدامها",
    file: "اختر من ملفاتي",
    change: "اختر ملفاً آخر",
    system: "نغمات الهاتف",
    preview: "معاينة",
    stop: "إيقاف",
    remove: "حذف نغمتي",
    busy: "جارٍ حفظ النغمة…",
    errors: {
      TOO_LARGE: "الملف أكبر من ٦٠ ميجابايت. اختر ملفاً أصغر.",
      NOT_PLAYABLE: "هاتفك لا يستطيع تشغيل هذا الملف. اختر ملفاً صوتياً مثل MP3.",
      READ_FAILED: "تعذّر حفظ النغمة. انسخ الملف إلى هاتفك ثم اختره مرة أخرى.",
      NO_PICKER: "لا يوجد في هاتفك تطبيق لاختيار النغمات. جرّب الزر الآخر.",
    },
  },
  en: {
    title: "My own tone",
    empty: "Pick any audio file on your phone for the alarm",
    unnamed: "My tone",
    active: "This is the alarm tone now",
    inactive: "Tap to use it",
    file: "Choose a file",
    change: "Choose another file",
    system: "Phone ringtones",
    preview: "Preview",
    stop: "Stop",
    remove: "Delete my tone",
    busy: "Saving the tone…",
    errors: {
      TOO_LARGE: "This file is larger than 60 MB. Choose a smaller one.",
      NOT_PLAYABLE: "Your phone can't play this file. Choose an audio file such as MP3.",
      READ_FAILED: "The tone couldn't be saved. Copy the file to your phone, then choose it again.",
      NO_PICKER: "Your phone has no app for choosing tones. Try the other button.",
    },
  },
};

export default function CustomTonePicker(props: Props) {
  const { language, dark, native, name, selected, busy, playing, error } = props;
  const x = TEXT[language];
  const input = useRef<HTMLInputElement>(null);
  const has = name !== null;
  const faint = dark ? "text-white/50" : "text-zinc-500";
  const pick = `flex h-11 min-w-0 flex-1 basis-28 items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition disabled:opacity-60 ${
    dark ? "bg-white/10 hover:bg-white/15" : "bg-zinc-900 text-white hover:bg-zinc-800"
  }`;

  return (
    <div
      className={`rounded-2xl border p-3 transition ${
        selected
          ? dark ? "border-emerald-500/50 bg-emerald-500/10" : "border-emerald-400 bg-emerald-50"
          : dark ? "border-white/10 bg-white/[0.03]" : "border-zinc-200 bg-white/60"
      }`}
    >
      <div className="flex items-center gap-2">
        <button type="button" onClick={props.onSelect} disabled={!has} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${selected ? "bg-emerald-500 text-black" : dark ? "bg-white/10 text-white/60" : "bg-zinc-200 text-zinc-600"}`}>
            {selected ? <Check className="h-4 w-4" /> : <Music className="h-4 w-4" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold" dir="auto">{has ? name || x.unnamed : x.title}</span>
            <span className={`block text-[11px] ${faint}`}>{!has ? x.empty : selected ? x.active : x.inactive}</span>
          </span>
        </button>
        {has && (
          <>
            <button type="button" onClick={props.onPreview} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-bold transition ${playing ? "bg-red-500 text-white" : "bg-white text-black hover:bg-white/90"}`}>
              {playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? x.stop : x.preview}
            </button>
            <button type="button" onClick={props.onRemove} aria-label={x.remove} title={x.remove} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-red-500 hover:bg-red-500/10">
              <Trash2 className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => (native ? props.onPickNative("file") : input.current?.click())} className={pick}>
          {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <FolderOpen className="h-4 w-4 shrink-0" />}
          <span className="truncate">{busy ? x.busy : has ? x.change : x.file}</span>
        </button>
        {native && (
          <button type="button" disabled={busy} onClick={() => props.onPickNative("system")} className={pick}>
            <BellRing className="h-4 w-4 shrink-0" />
            <span className="truncate">{x.system}</span>
          </button>
        )}
      </div>
      {!native && (
        <input
          ref={input}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // يسمح باختيار نفس الملف مرة أخرى
            if (file) props.onPickFile(file);
          }}
        />
      )}
      {error && <p role="alert" className="mt-2 text-[11px] font-bold leading-relaxed text-red-500">{x.errors[error]}</p>}
    </div>
  );
}
