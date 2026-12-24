"use client";

// شاشة المنبه: تغطي التطبيق كله أثناء الرنين والغفوة والتحقق والنجاح.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { BellRing, Camera, Check, Expand, Images, Moon, RotateCcw, ScanEye, Volume2, VolumeX, X } from "lucide-react";
import type { VisionCheck } from "../../lib/vision";
import { VERSES } from "../../lib/sacredTexts";

export type OverlayStage = "ringing" | "annoying" | "extreme" | "snoozed" | "verification" | "completed";

export interface OverlayTask {
  id: "water" | "prayer" | "face";
  title: string;
  subtitle: string;
  image: string | null;
}

export interface OverlayResult {
  valid: boolean;
  confidence: number;
  message: string;
  checks: VisionCheck[];
  tips: string[];
  /** "groq" = تحليل سحابي بالإنترنت، "local" = تحليل على الجهاز */
  engine?: "groq" | "local";
}

interface Props {
  stage: OverlayStage;
  language: "ar" | "en";
  tr: (key: string) => string;
  name: string;
  demo: boolean;
  native: boolean;
  now: Date | null;
  ringSeconds: number;
  snoozeUntil: number;
  snoozeMs: number;
  canSnooze: boolean;
  soundBlocked: boolean;
  onEnableSound: () => void;
  onWakeUp: () => void;
  onSnooze: () => void;
  onEndDemo: () => void;
  onDone: () => void;
  tasks: OverlayTask[];
  taskIndex: number;
  attachVideo: (el: HTMLVideoElement | null) => void;
  cameraOpen: boolean;
  /** "" = لا خطأ، وإلا رمز الخطأ */
  cameraError: string | null;
  capturedImage: string | null;
  analyzing: boolean;
  result: OverlayResult | null;
  onOpenCamera: () => void;
  onCloseCamera: () => void;
  onCapture: () => void;
  onConfirm: () => void;
  onRetake: () => void;
  onFileUpload: (e: ChangeEvent<HTMLInputElement>) => void;
}

const TEXT = {
  ar: {
    wake: "استيقظت — أثبت بالتصوير",
    onlyPhotos: "لن يتوقف إلا بعد تصوير الصنبور والمصلاة ووجهك",
    soundBlocked: "المتصفح حجب الصوت — اضغط هنا لتشغيله",
    demo: "تجربة",
    endDemo: "إنهاء التجربة",
    holdSnooze: "اضغط مطولاً ٣ ثوانٍ للغفوة",
    minutes: "٥ دقائق",
    seconds: "١٠ ثوانٍ",
    snoozeOnce: "غفوة واحدة فقط",
    snoozedTitle: "غفوة قصيرة",
    ringsAgain: "يعود الرنين خلال",
    keepOpen: "أبقِ هذه الصفحة مفتوحة حتى يعود الرنين",
    nativeSnooze: "سيرنّ الهاتف حتى لو أغلقت التطبيق",
    step: "الخطوة",
    of: "من",
    example: "مثال",
    stillRinging: "الصوت مستمر حتى تكتمل الصور الثلاث",
    exampleWater: "صوّر صنبور المياه لإثبات أنك توضأت",
    examplePrayer: "صوّر سجادة الصلاة دليلاً على استعدادك",
    exampleFace: "التقط صورة لوجهك وعيناك مفتوحتان",
    phoneCamera: "أو صوّر بكاميرا الهاتف",
    gallery: "رفع صورة من المعرض",
    tapExample: "اضغط لعرض المثال كبيراً ومقارنته بصورتك",
    viewMine: "صورتك",
    zoomCaption: "اضغط ✕ للإغلاق",
    grid: "شبكة التوجيه",
    tryAgain: "حاول مرة أخرى",
    keepArmed: "المنبه باقٍ لموعده القادم",
    demoDone: "انتهت التجربة",
    finish: "تم",
  },
  en: {
    wake: "I'm awake — prove it with photos",
    onlyPhotos: "It only stops after you photograph the tap, the prayer mat and your face",
    soundBlocked: "Your browser blocked sound — tap here to turn it on",
    demo: "Demo",
    endDemo: "End demo",
    holdSnooze: "Hold for 3 seconds to snooze",
    minutes: "5 min",
    seconds: "10 s",
    snoozeOnce: "Only one snooze",
    snoozedTitle: "Short snooze",
    ringsAgain: "Ringing again in",
    keepOpen: "Keep this page open so it can ring again",
    nativeSnooze: "Your phone will ring even if you close the app",
    step: "Step",
    of: "of",
    example: "Example",
    stillRinging: "The sound continues until all three photos are done",
    exampleWater: "Photograph the water tap to show you made wudu",
    examplePrayer: "Photograph your prayer mat to show you're ready",
    exampleFace: "Take a photo of your face with your eyes open",
    phoneCamera: "Or use your phone's camera app",
    gallery: "Upload a photo from gallery",
    tapExample: "Tap to view the example large and compare it with your photo",
    viewMine: "Your photo",
    zoomCaption: "Tap ✕ to close",
    grid: "Guide grid",
    tryAgain: "Try again",
    keepArmed: "Your alarm stays set for next time",
    demoDone: "Demo finished",
    finish: "Done",
  },
} as const;

const EXAMPLES: Record<OverlayTask["id"], string> = {
  water: "/verify/water.webp",
  prayer: "/verify/prayer.webp",
  face: "/verify/face.webp",
};

const BACKGROUNDS: Record<OverlayStage, string> = {
  ringing: "radial-gradient(120% 80% at 50% 0%, #0d5c46 0%, #062019 55%, #040b0a 100%)",
  annoying: "radial-gradient(120% 80% at 50% 0%, #8a4b07 0%, #2a1704 55%, #0b0703 100%)",
  extreme: "radial-gradient(120% 80% at 50% 0%, #9f1d1d 0%, #330707 55%, #0d0303 100%)",
  snoozed: "radial-gradient(120% 80% at 50% 0%, #1f2a5c 0%, #0b1024 55%, #05070f 100%)",
  verification: "radial-gradient(120% 70% at 50% 0%, #0b3b31 0%, #061714 55%, #040b0a 100%)",
  completed: "radial-gradient(120% 80% at 50% 0%, #0f766e 0%, #052b25 55%, #040b0a 100%)",
};

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function AlarmOverlay(props: Props) {
  const { stage, language, tr, name, demo, soundBlocked } = props;
  const x = TEXT[language];
  const ar = language === "ar";
  const person = name || (ar ? "صديقي" : "friend");
  const ringing = stage === "ringing" || stage === "annoying" || stage === "extreme";

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // الغفوة بالضغط المطوّل
  const [hold, setHold] = useState(0);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopHold = () => {
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = null;
    setHold(0);
  };
  const startHold = () => {
    if (holdTimer.current) return;
    const started = Date.now();
    holdTimer.current = setInterval(() => {
      const progress = Math.min(100, (Date.now() - started) / 30);
      setHold(progress);
      if (progress >= 100) {
        stopHold();
        props.onSnooze();
      }
    }, 50);
  };
  useEffect(
    () => () => {
      if (holdTimer.current) clearInterval(holdTimer.current);
    },
    [],
  );

  const time = props.now
    ? props.now.toLocaleTimeString(ar ? "ar-EG" : "en-US", { hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={ar ? "شاشة المنبه" : "Alarm screen"}
      dir={ar ? "rtl" : "ltr"}
      className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain text-white select-none"
      style={{ background: BACKGROUNDS[stage] }}
      onClick={soundBlocked ? props.onEnableSound : undefined}
    >
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex h-10 items-center justify-between">
          {demo ? <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{x.demo}</span> : <span />}
          {demo && stage !== "completed" && (
            <button onClick={props.onEndDemo} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">
              <X className="h-4 w-4" /> {x.endDemo}
            </button>
          )}
        </div>

        {soundBlocked && stage !== "completed" && stage !== "snoozed" && (
          <button onClick={props.onEnableSound} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-4 text-base font-black text-black animate-pulse">
            <VolumeX className="h-5 w-5 shrink-0" /> {x.soundBlocked}
          </button>
        )}

        {ringing && (
          <div className="flex flex-1 flex-col items-center text-center">
            <p className="mt-4 font-mono text-6xl font-bold tracking-tight">{time}</p>
            <div className={`relative my-8 ${stage === "extreme" ? "animate-shake-intense" : stage === "annoying" ? "animate-shake" : ""}`}>
              <span className="absolute inset-0 animate-ping rounded-full bg-white/20" />
              <span className={`relative flex h-28 w-28 items-center justify-center rounded-full shadow-2xl ${stage === "extreme" ? "bg-red-500" : stage === "annoying" ? "bg-amber-500 text-black" : "bg-emerald-400 text-black"}`}>
                <BellRing className="h-14 w-14" />
              </span>
            </div>
            <h2 className="text-3xl font-black leading-snug">
              {stage === "extreme" ? tr("wakeNow") : `${tr(stage === "ringing" ? "wakeUpName" : "getUpNow")} ${person}!`}
            </h2>
            <p className="mt-2 text-base text-white/80">{tr(stage === "ringing" ? "fajrTime" : stage === "annoying" ? "annoyingBell" : "nightmare")}</p>
            <p className="mt-3 font-mono text-sm text-white/50">
              {tr("ringingSince")} {clock(props.ringSeconds)}
            </p>
            <div className="mt-auto w-full space-y-3 pt-8">
              <button onClick={props.onWakeUp} className="flex h-16 w-full items-center justify-center gap-2 rounded-full bg-white text-lg font-black text-black shadow-xl active:scale-[0.98]">
                <Check className="h-6 w-6" /> {x.wake}
              </button>
              {props.canSnooze ? (
                <button
                  onPointerDown={startHold}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onKeyDown={(e) => {
                    if (!e.repeat && (e.key === "Enter" || e.key === " ")) startHold();
                  }}
                  onKeyUp={stopHold}
                  onContextMenu={(e) => e.preventDefault()}
                  className="relative h-14 w-full touch-none overflow-hidden rounded-full border border-white/25 bg-white/5 text-sm font-bold"
                >
                  <span className="absolute inset-y-0 start-0 bg-white/25" style={{ width: `${hold}%` }} />
                  <span className="relative">
                    💤 {tr("snooze")} {props.snoozeMs >= 60_000 ? x.minutes : x.seconds} · {x.holdSnooze}
                  </span>
                </button>
              ) : (
                <p className="rounded-full border border-red-300/30 bg-red-500/20 py-3 text-sm font-bold text-red-100">{tr("snoozeUsed")}</p>
              )}
              <p className="text-xs leading-relaxed text-white/60">🔒 {x.onlyPhotos}</p>
            </div>
          </div>
        )}

        {stage === "snoozed" && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Moon className="mb-4 h-14 w-14 text-indigo-200" />
            <h2 className="text-2xl font-black">{x.snoozedTitle}</h2>
            <p className="mt-4 text-sm text-white/60">{x.ringsAgain}</p>
            <p className="mt-1 font-mono text-6xl font-bold">{clock((props.snoozeUntil - (props.now?.getTime() ?? Date.now())) / 1000)}</p>
            <p className="mt-4 max-w-xs text-sm text-white/60">{props.native ? x.nativeSnooze : x.keepOpen}</p>
            <p className="mt-1 text-xs text-white/40">{x.snoozeOnce}</p>
            <button onClick={props.onWakeUp} className="mt-10 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-white text-base font-black text-black">
              <Check className="h-5 w-5" /> {x.wake}
            </button>
          </div>
        )}

        {stage === "verification" && <Verification {...props} />}

        {stage === "completed" && (
          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-300 to-teal-500 text-black shadow-[0_0_40px_rgba(16,185,129,0.5)]">
              <Check className="h-10 w-10" />
            </div>
            <h2 className="text-2xl font-black leading-snug">
              {tr("goToMosque")} 🕌
            </h2>
            <p className="mt-1 text-base font-bold text-emerald-200">{person}</p>
            <p className="mt-2 text-sm text-white/70">{tr("wellDone")}</p>
            <div className="mt-6 grid w-full grid-cols-3 gap-2">
              {props.tasks.map((task) => (
                <div key={task.id} className="rounded-2xl bg-white/10 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={task.image || EXAMPLES[task.id]} alt={task.title} className="aspect-square w-full rounded-xl object-cover" />
                  <p className="mt-1 truncate text-[11px]">{task.title}</p>
                </div>
              ))}
            </div>
            <figure className="mt-6 rounded-3xl border border-white/10 bg-black/20 p-4">
              <blockquote className="quran text-xl leading-[2.4]" dir="rtl" lang="ar">
                ﴿{VERSES.nightAndDay.ar}﴾
              </blockquote>
              {!ar && <p className="mt-2 text-xs text-white/60">{VERSES.nightAndDay.en}</p>}
              <figcaption className="mt-1 text-xs text-white/40">{ar ? "الفرقان: ٦٢" : "Al-Furqan 25:62"}</figcaption>
            </figure>
            <button onClick={props.onDone} className="mt-6 h-14 w-full rounded-full bg-white text-base font-black text-black">
              {x.finish}
            </button>
            <p className="mt-2 text-xs text-white/50">{demo ? x.demoDone : x.keepArmed}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Verification(props: Props) {
  const { language, tr, tasks, taskIndex, capturedImage, result, analyzing, cameraOpen, cameraError } = props;
  const x = TEXT[language];
  const ar = language === "ar";
  const task = tasks[taskIndex];
  // مستكشف الصور: عارض مكبّر (مثال/صورتي/مقارنة) + شبكة توجيه قابلة للإخفاء
  const [viewer, setViewer] = useState<null | "example" | "mine" | "compare">(null);
  const [showGrid, setShowGrid] = useState(true);
  if (!task) return null;
  const mirrored = task.id === "face";
  // لا «تأكيد على أي حال» أبداً — كان يمرّر أي صورة بعد محاولتين ويوقف المنبه.
  // النجاح وحده (valid) يتقدم، والفشل يعيد التصوير فقط.
  const failed = !!result && !result.valid;
  // كاميرا حية فقط أثناء الرنين الحقيقي: رفع المعرض متاح فقط عند تعذر
  // كاميرا التطبيق (حالة الخطأ) أو في التجربة — يمنع تمرير صورة قديمة جاهزة.
  const galleryAllowed = props.demo || cameraError !== null;
  const denied = cameraError === "denied" || cameraError === "";
  const missing = cameraError === "missing" || cameraError === "unsupported";

  return (
    <div className="flex flex-1 flex-col pt-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-black">{tr("proveWake")}</h2>
        <span className="rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-100">
          {x.step} {taskIndex + 1} {x.of} {tasks.length}
        </span>
      </div>
      <div className="mt-3 flex gap-1.5">
        {tasks.map((item, i) => (
          <span key={item.id} className={`h-1.5 flex-1 rounded-full ${i < taskIndex ? "bg-emerald-400" : i === taskIndex ? "animate-pulse bg-white" : "bg-white/20"}`} />
        ))}
      </div>
      <p className="mt-3 flex items-center gap-2 rounded-2xl bg-red-500/20 px-3 py-2 text-xs font-bold text-red-100">
        <Volume2 className="h-4 w-4 shrink-0 animate-pulse" /> {x.stillRinging}
      </p>

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setViewer(capturedImage ? "compare" : "example")}
          aria-label={x.tapExample}
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-emerald-300/40"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={EXAMPLES[task.id]} alt={`${x.example}: ${task.title}`} className="h-full w-full object-cover" />
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/65 py-0.5 text-[9px] font-bold text-emerald-200">
            <Expand className="h-3 w-3" /> {x.example}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-black">{task.title}</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-white/70">
            {task.id === "water" ? x.exampleWater : task.id === "prayer" ? x.examplePrayer : x.exampleFace}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              aria-pressed={showGrid}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${showGrid ? "bg-emerald-400 text-black" : "bg-white/10 text-white/70"}`}
            >
              <ScanEye className="h-3 w-3" /> {x.grid}
            </button>
            {galleryAllowed && <PhotoButton label={x.gallery} face={task.id === "face"} onChange={props.onFileUpload} />}
          </div>
        </div>
      </div>

      <div className="mt-4">
        {cameraError !== null ? (
          <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-red-400/40 bg-red-950/40 p-5 text-center">
            <Camera className="h-8 w-8 text-red-300" />
            <p className="text-sm font-bold">{tr(cameraError === "busy" ? "cameraBusy" : missing ? "cameraMissing" : "cameraDenied")}</p>
            <p className="text-xs text-white/60">{tr(cameraError === "busy" ? "cameraBusyDesc" : missing ? "cameraMissingDesc" : "cameraDeniedDesc")}</p>
            {denied && <p className="text-[11px] leading-relaxed text-amber-200/80">{tr("cameraDeniedHint")}</p>}
            <button onClick={props.onOpenCamera} className="flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-black">
              <Camera className="h-4 w-4" /> {tr(denied ? "allowCamera" : "cameraRetry")}
            </button>
            <PhotoButton label={x.phoneCamera} face={task.id === "face"} onChange={props.onFileUpload} />
          </div>
        ) : capturedImage ? (
          <button type="button" onClick={() => setViewer("compare")} className="relative block aspect-[4/3] w-full overflow-hidden rounded-3xl bg-black text-start" aria-label={x.tapExample}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={capturedImage} alt="" className="h-full w-full object-cover" />
            <span className="absolute end-2 top-2 flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[10px] font-bold text-white">
              <Expand className="h-3 w-3" /> {x.viewMine}
            </span>
            {analyzing && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70">
                <span className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-400/30 border-t-emerald-400" />
                <p className="text-sm font-bold text-emerald-200">{tr("aiAnalyzing")}</p>
              </div>
            )}
            {result && (
              <div className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3 text-sm font-bold ${result.valid ? "bg-emerald-600/95" : "bg-red-600/95"}`}>
                <span>
                  {result.valid ? "✓" : "✗"} {result.message}
                </span>
                <span className="shrink-0 rounded-full bg-black/25 px-2 py-0.5 text-xs">{result.confidence}%</span>
              </div>
            )}
          </button>
        ) : cameraOpen ? (
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-black">
            <video ref={props.attachVideo} autoPlay playsInline muted className="h-full w-full object-cover" style={{ transform: mirrored ? "scaleX(-1)" : "none" }} />
            {showGrid && (
              <>
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-60">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <span key={i} className="border border-white/25" />
                  ))}
                </div>
                {task.id === "face" ? (
                  <div className="pointer-events-none absolute left-1/2 top-1/2 h-[72%] w-[52%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-emerald-300/80" />
                ) : task.id === "water" ? (
                  <div className="pointer-events-none absolute left-1/2 top-1/2 h-[46%] w-[62%] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-emerald-300/80" />
                ) : (
                  <div className="pointer-events-none absolute left-1/2 top-1/2 h-[62%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-emerald-300/80" />
                )}
              </>
            )}
            <p className="absolute inset-x-3 top-3 rounded-full bg-black/60 px-3 py-1 text-center text-xs text-emerald-200">
              {tr(task.id === "water" ? "aimWater" : task.id === "prayer" ? "aimPrayer" : "aimFace")}
            </p>
          </div>
        ) : (
          <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-white/15 bg-black/30 p-5 text-center">
            <Camera className="h-10 w-10 text-white/40" />
            <p className="text-sm text-white/60">{tr(task.id === "water" ? "aimWater" : task.id === "prayer" ? "aimPrayer" : "aimFace")}</p>
            <button onClick={props.onOpenCamera} className="flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-black">
              <Camera className="h-4 w-4" /> {tr("tapToOpenCamera")}
            </button>
            {galleryAllowed && <PhotoButton label={x.phoneCamera} face={task.id === "face"} onChange={props.onFileUpload} />}
          </div>
        )}
      </div>

      {result && (
        <p className={`mt-2 text-center text-[11px] font-bold ${result.engine === "groq" ? "text-sky-300" : "text-white/50"}`}>
          {result.engine === "groq" ? `☁️ ${tr("engineCloud")}` : `📴 ${tr("engineLocal")}`}
        </p>
      )}

      {cameraError === null && capturedImage && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {failed ? (
            <button
              onClick={props.onRetake}
              disabled={analyzing}
              className="flex h-14 items-center justify-center gap-2 rounded-full bg-amber-400 text-sm font-black text-black disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" /> {x.tryAgain}
            </button>
          ) : (
            <button
              onClick={props.onConfirm}
              disabled={analyzing}
              className="flex h-14 items-center justify-center gap-2 rounded-full bg-emerald-400 text-sm font-black text-black disabled:opacity-60"
            >
              {analyzing ? (
                tr("aiAnalyzing")
              ) : (
                <>
                  <Check className="h-4 w-4" /> {tr("confirm")}
                </>
              )}
            </button>
          )}
          <button onClick={props.onRetake} disabled={analyzing} className="flex h-14 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 text-sm font-bold disabled:opacity-50">
            <RotateCcw className="h-4 w-4" /> {tr("retake")}
          </button>
        </div>
      )}
      {cameraError === null && !capturedImage && cameraOpen && (
        <>
          <div className="mt-3 flex items-center gap-2">
            <button onClick={props.onCapture} className="flex h-16 flex-1 items-center justify-center gap-2 rounded-full bg-white text-lg font-black text-black">
              <span className="h-5 w-5 rounded-full border-4 border-black" /> {tr("capture")}
            </button>
            <button onClick={props.onCloseCamera} className="h-16 rounded-full border border-white/25 px-5 text-sm font-bold">
              {tr("cancel")}
            </button>
          </div>
          {galleryAllowed && (
            <div className="mt-2 flex items-center justify-center gap-2 text-xs">
              <Images className="h-4 w-4 text-emerald-300" />
              <PhotoButton label={x.gallery} face={task.id === "face"} onChange={props.onFileUpload} />
            </div>
          )}
        </>
      )}

      {result && !result.valid && (result.checks.length > 0 || result.tips.length > 0) && (
        <div className="mt-3 space-y-2 rounded-3xl border border-white/10 bg-black/40 p-3">
          <div className="grid grid-cols-2 gap-1.5">
            {result.checks.map((c) => (
              <span key={c.id} className={`rounded-xl px-2 py-1.5 text-xs font-bold ${c.passed ? "bg-emerald-500/20 text-emerald-200" : "bg-red-500/20 text-red-200"}`}>
                {c.passed ? "✓" : "✕"} {tr("cl_" + c.id)}
              </span>
            ))}
          </div>
          {result.tips.map((tip) => (
            <p key={tip} className="text-xs leading-relaxed text-amber-200">
              💡 {tr(tip)}
            </p>
          ))}
        </div>
      )}

      {taskIndex > 0 && (
        <ul className="mt-3 space-y-1.5">
          {tasks.slice(0, taskIndex).map((done) => (
            <li key={done.id} className="flex items-center gap-2 rounded-2xl bg-emerald-500/15 px-3 py-2 text-sm">
              <Check className="h-4 w-4 text-emerald-300" /> {done.title}
              <span className="ms-auto text-xs text-emerald-300">{tr("done")}</span>
            </li>
          ))}
        </ul>
      )}

      {/* مستكشف الصور: عرض مكبّر للمثال أو صورتك أو المقارنة بينهما */}
      {viewer && (
        <div className="fixed inset-0 z-[210] flex flex-col bg-black/95 p-4 pt-[max(1rem,env(safe-area-inset-top))]" role="dialog" aria-modal="true" aria-label={x.tapExample}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-emerald-200">{task.title}</p>
            <button onClick={() => setViewer(null)} aria-label={x.zoomCaption} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className={`mt-3 grid flex-1 gap-3 overflow-hidden ${viewer === "compare" && capturedImage ? "grid-cols-2" : "grid-cols-1"}`}>
            {(viewer === "example" || viewer === "compare") && (
              <figure className="flex min-h-0 flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={EXAMPLES[task.id]} alt={`${x.example}: ${task.title}`} className="min-h-0 w-full flex-1 rounded-3xl object-contain" />
                <figcaption className="py-1.5 text-center text-xs font-bold text-amber-200">{x.example}</figcaption>
              </figure>
            )}
            {(viewer === "mine" || viewer === "compare") && capturedImage && (
              <figure className="flex min-h-0 flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={capturedImage} alt={x.viewMine} className="min-h-0 w-full flex-1 rounded-3xl object-contain" />
                <figcaption className="py-1.5 text-center text-xs font-bold text-emerald-200">{x.viewMine}</figcaption>
              </figure>
            )}
          </div>
          <p className="pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center text-[11px] text-white/50">
            {x.zoomCaption} · {task.id === "water" ? x.exampleWater : task.id === "prayer" ? x.examplePrayer : x.exampleFace}
          </p>
        </div>
      )}
    </div>
  );
}

/** بديل عند تعذّر الكاميرا داخل الصفحة: capture يفتح كاميرا الهاتف لا المعرض. */
function PhotoButton({ label, face, onChange }: { label: string; face: boolean; onChange: (e: ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="cursor-pointer text-xs text-emerald-300 underline">
      {label}
      <input type="file" accept="image/*" capture={face ? "user" : "environment"} className="hidden" onChange={onChange} />
    </label>
  );
}
