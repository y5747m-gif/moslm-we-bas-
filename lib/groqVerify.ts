/**
 * التحليل السحابي لصور الإثبات عبر Groq ☁️
 * ----------------------------------------------------------------
 * عند توفر الإنترنت: نموذج رؤية (Vision) على Groq يفحص الصورة دلالياً
 * (هل هذا صنبور حقيقي؟ مصلاة حقيقية؟ وجه بشري بعينين مفتوحتين؟)
 * وعند غياب الإنترنت / المفتاح / تعذر الاتصال: يرجع المنسّق في
 * lib/verify.ts تلقائياً للمحرك المحلي على الجهاز (lib/vision + lib/face).
 *
 * ترتيب مصادر المفتاح:
 *  1) مفتاح يضعه المستخدم بنفسه من الإعدادات — يُحفظ على جهازه فقط
 *     (localStorage) ولا يغادر الجهاز إلا كطلب Groq مباشر منه.
 *  2) مسار الخادم POST /api/verify (نسخة الويب على Vercel مثلاً):
 *     المفتاح GROQ_API_KEY يعيش على الخادم server-side ولا يظهر للمستخدم.
 *  3) NEXT_PUBLIC_GROQ_API_KEY المضرس زمن البناء (بنية APK الثابتة):
 *     ⚠️ يصبح المفتاح داخل حزمة التطبيق ويمكن استخراجه منها — يُستخدم
 *     فقط إن لم يوجد مصدر آخر، ويُنصح بمفتاح مقيد/خاص لكل مستخدم.
 *
 * آمن للاستيراد من الخادم (route.ts) والمتصفح معاً: لا لمس لـ window
 * إلا محمياً بـ typeof، ولا أسرار في أعلى الوحدة.
 */

export type GroqTask = "water" | "prayer" | "face";

/** حكم Groq المُطبَّع — نفس الشكل القادم من الخادم أو من Groq مباشرة */
export interface GroqVerdict {
  /** الهدف المطلوب موجود بوضوح في الصورة */
  present: boolean;
  /** مشهد حقيقي مباشر (ليس صورة من شاشة/ورق/بوستر/صورة أخرى) */
  realScene: boolean;
  /** (للوجه فقط) كلتا العينين مفتوحتان بوضوح — null لغير الوجه */
  eyesOpen: boolean | null;
  /** (للوجه فقط) وجه واحد فقط في الصورة — null لغير الوجه */
  singleFace: boolean | null;
  /** 0-100 ثقة النموذج في الحكم */
  confidence: number;
  /** 0-100 نسبة ما يشغله الهدف من الإطار تقريباً */
  targetFill: number;
  /** كود سبب قصير من النموذج: ok | no_target | wrong_object | screen_or_print | blurry | too_far | eyes_closed | multiple_faces | other */
  reason: string;
  model?: string;
}

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const FALLBACK_MODEL = "meta-llama/llama-4-maverick-17b-128e-instruct";
const REQUEST_TIMEOUT_MS = 14_000;

/** النماذج البصرية بالترتيب: الأساسي (قابل للضبط) ثم الاحتياطي عند رفض النموذج */
export function groqModels(): string[] {
  const custom =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_GROQ_MODEL?.trim() : "";
  const primary = custom || DEFAULT_MODEL;
  return [...new Set([primary, FALLBACK_MODEL])];
}

// ------------------------------------------------------------------
// برومبت التحقق الصارم لكل مهمة (مضاد للغش بالصور الجاهزة/الشاشات)
// ------------------------------------------------------------------
const ANTI_CHEAT =
  "You are a strict verification system inside a wake-up alarm app. The user must photograph the REAL physical thing with the live camera to stop the alarm ringing. Be strict and skeptical: a wrong object, a photo of a screen/poster/printout/another photo/product picture, or an example/stock image must FAIL. " +
  "Respond with ONLY a JSON object (no markdown, no explanation) in exactly this shape: " +
  '{"present": boolean, "real_scene": boolean, "eyes_open": boolean|null, "single_face": boolean|null, "confidence": number 0-100, "target_fill": number 0-100, "reason": "ok|no_target|wrong_object|screen_or_print|blurry|too_far|eyes_closed|multiple_faces|other"}';

const TASK_PROMPTS: Record<GroqTask, string> = {
  water:
    ANTI_CHEAT +
    " TASK: Is there a REAL water tap/faucet (the metal tap over a sink — bathroom or kitchen faucet with a spout and handle/levers) photographed directly in a real scene, close enough that the tap clearly occupies a good part of the frame? " +
    "FAIL if: no tap is visible; the tap fills only a tiny part of a wide room shot (reason too_far); it is a sink without a visible tap; it is a different metal object (spoon, shower head, pipe, keys, scissors, kettle); a person's face/body is the main subject; the image is a photo of a screen/poster/print/another photo (real_scene=false); too blurry or dark to identify." +
    ' Set eyes_open=null and single_face=null. target_fill = percentage of the frame the tap occupies.',
  prayer:
    ANTI_CHEAT +
    " TASK: Is there a REAL prayer mat / sajjada rug (a fabric prayer rug with a woven pattern and a distinct border, laid out on the floor) photographed directly in a real scene? " +
    "FAIL if: no rug/mat is visible; it is a bare floor, tiles, carpet flooring of a whole room, a bedsheet/blanket/towel, or a mosque interior without a distinct personal prayer mat in focus; it is a photo of a screen/poster/print/catalog image of a rug (real_scene=false); the mat is tiny/far away (reason too_far); too blurry or dark to identify." +
    ' Set eyes_open=null and single_face=null. target_fill = percentage of the frame the prayer mat occupies.',
  face:
    ANTI_CHEAT +
    " TASK: Is this a LIVE real human face close to the camera with BOTH eyes clearly open? " +
    "present=true only if exactly one real human face is clearly visible filling a good part of the frame. eyes_open=true only if BOTH eyes are clearly open and looking toward the camera — FAIL if eyes are closed, sleeping, heavily squinting, covered by sunglasses/hair/hand, or the person is wearing a mask covering the eyes. " +
    "real_scene=false (FAIL) if it is a photo of a screen, printed photo, poster, magazine, or a face on a phone/TV display, or if it is a doll/mannequin/statue face. single_face=false if more than one face is visible. " +
    ' target_fill = percentage of the frame the face occupies.',
};

export function buildGroqPrompt(task: GroqTask): string {
  return TASK_PROMPTS[task];
}

// ------------------------------------------------------------------
// تطبيع/تفسير رد النموذج (محمي ضد JSON ناقص أو مشوش)
// ------------------------------------------------------------------
function boolOrNull(v: unknown): boolean | null {
  return typeof v === "boolean" ? v : null;
}

function clampPercent(v: unknown): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return Math.max(0, Math.min(100, n));
}

/** تحويل أي كائن JSON قادم من النموذج لحكم موحد — null إن لم يكن حكماً أصلاً */
export function normalizeGroqVerdict(raw: unknown, model?: string): GroqVerdict | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  // حكم صالح يحتاج مؤشراً واحداً على الأقل للحضور أو الثقة
  if (typeof o.present !== "boolean" && typeof o.real_scene !== "boolean" && typeof o.confidence !== "number") {
    return null;
  }
  return {
    // غياب present يُعامل «غير موجود» (فشل آمن) لا كنجاح
    present: o.present === true,
    realScene: o.real_scene !== false,
    eyesOpen: boolOrNull(o.eyes_open),
    singleFace: boolOrNull(o.single_face),
    confidence: clampPercent(o.confidence),
    targetFill: clampPercent(o.target_fill),
    reason: typeof o.reason === "string" && o.reason ? o.reason : "other",
    model,
  };
}

/** استخراج JSON من نص النموذج (قد يحتوي غلاف markdown أو مقدمة) */
export function parseGroqVerdict(content: string): GroqVerdict | null {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return normalizeGroqVerdict(JSON.parse(content.slice(start, end + 1)));
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------
// دمج حكم Groq مع بوابات محلية مضادة للغش (قواعد صارمة، بلا تساهل تدريجي)
// ------------------------------------------------------------------
export type GroqRejectReason =
  | "ok"
  | "photo_quality"
  | "not_present"
  | "screen"
  | "low_confidence"
  | "too_far"
  | "eyes_closed"
  | "multiple_faces"
  | "inconsistent";

export interface OnlineCombineInput {
  task: GroqTask;
  groq: GroqVerdict;
  /** الصورة ليست فارغة/مظلمة تماماً (بوابة جودة أساسية من المحرك المحلي) */
  photoOk: boolean;
  /** درجة المحرك المحلي 0-100 — اتفاق حد أدنى يمنع تمرير صور غريبة تماماً */
  localScore: number;
  skinRatio: number;
  rugColorRatio: number;
  metallicRatio: number;
  /** متوسط EAR المحلي إن وجد المحرك وجهاً — فيتو عند إغلاق العينين يقينياً */
  earAvg: number | null;
}

const MIN_GROQ_CONFIDENCE = 65;
const MIN_LOCAL_SCORE = 25;
const MIN_TARGET_FILL: Record<GroqTask, number> = { water: 25, prayer: 30, face: 15 };

export function combineOnlineVerdict(input: OnlineCombineInput): {
  valid: boolean;
  confidence: number;
  reason: GroqRejectReason;
} {
  const { task, groq } = input;
  const fail = (reason: GroqRejectReason, cap = 40) => ({
    valid: false,
    confidence: Math.max(5, Math.min(cap, Math.round(groq.confidence))),
    reason,
  });

  if (!input.photoOk) return fail("photo_quality");
  if (!groq.present) return fail("not_present");
  if (!groq.realScene) return fail("screen");
  if (groq.confidence < MIN_GROQ_CONFIDENCE) return fail("low_confidence", 60);
  if (groq.targetFill < MIN_TARGET_FILL[task]) return fail("too_far");

  if (task === "face") {
    if (groq.eyesOpen !== true) return fail("eyes_closed");
    if (groq.singleFace === false) return fail("multiple_faces");
    // فيتو محلي: المحرك العصبي وجد وجهاً والعينان مغلقتان يقينياً (EAR منخفض جداً)
    if (input.earAvg !== null && input.earAvg < 0.13) return fail("eyes_closed");
  }

  // فيتوهات تناقض محلية: حكم Groq إيجابي لكن بصمة الصورة تناقضه تماماً
  if (task === "water" && input.skinRatio > 0.3) return fail("inconsistent");
  if (task === "water" && input.rugColorRatio > 0.35) return fail("inconsistent");
  if (task === "prayer" && input.metallicRatio > 0.45) return fail("inconsistent");
  if (input.localScore < MIN_LOCAL_SCORE) return fail("inconsistent");

  return { valid: true, confidence: Math.round(Math.max(MIN_GROQ_CONFIDENCE, Math.min(98, groq.confidence))), reason: "ok" };
}

// ------------------------------------------------------------------
// مفتاح المستخدم على جهازه (من الإعدادات) — لا يغادر الجهاز إلا لطلب Groq
// ------------------------------------------------------------------
const DEVICE_KEY_STORAGE = "hatsally-groq-key";

export function getDeviceGroqKey(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(DEVICE_KEY_STORAGE)?.trim() || null;
  } catch {
    return null;
  }
}

export function saveDeviceGroqKey(key: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (key && key.trim()) localStorage.setItem(DEVICE_KEY_STORAGE, key.trim());
    else localStorage.removeItem(DEVICE_KEY_STORAGE);
  } catch {
    /* وضع خاص/مقيد — تجاهل */
  }
}

/** هل توجد نسخة مضمنة وقت البناء؟ (للإشارة في الإعدادات فقط) */
export function hasBuildGroqKey(): boolean {
  return typeof process !== "undefined" ? !!process.env.NEXT_PUBLIC_GROQ_API_KEY?.trim() : false;
}

// ------------------------------------------------------------------
// نداء Groq المباشر (من الجهاز بمفتاحه، أو من الخادم بمفتاح الخادم)
// ------------------------------------------------------------------
function withTimeoutSignal(ms: number): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(t) };
}

export async function callGroqVision(
  apiKey: string,
  imageDataUrl: string,
  task: GroqTask,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<GroqVerdict | null> {
  for (const model of groqModels()) {
    const { signal, done } = withTimeoutSignal(timeoutMs);
    try {
      const res = await fetch(GROQ_URL, {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: buildGroqPrompt(task) },
                { type: "image_url", image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (!res.ok) {
        // 400/404 غالباً نموذج مرفوض — جرّب التالي؛ 401 مفتاح خاطئ — لا فائدة من التكرار
        if (res.status === 400 || res.status === 404) continue;
        if (res.status === 401 || res.status === 403) return null;
        continue;
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== "string") return null;
      const verdict = parseGroqVerdict(content);
      if (!verdict) return null;
      return { ...verdict, model };
    } catch {
      done();
      // انقطاع شبكة/مهلة — مجرّب النموذج التالي لن يفيد، لكنه رخيص وآمن
      continue;
    } finally {
      done();
    }
  }
  return null;
}

// ------------------------------------------------------------------
// مسار خادم الويب POST /api/verify ثم نداء مباشر — واجهة المنسّق الوحيدة
// ------------------------------------------------------------------
let serverRouteAvailable: boolean | null = null;

type ServerRouteOutcome =
  | { kind: "verdict"; verdict: GroqVerdict }
  | { kind: "no-server" }
  | { kind: "error" };

async function callServerRoute(imageDataUrl: string, task: GroqTask): Promise<ServerRouteOutcome> {
  const { signal, done } = withTimeoutSignal(REQUEST_TIMEOUT_MS + 2000);
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imageDataUrl, task }),
    });
    if (res.status === 404) return { kind: "no-server" };
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!data) return { kind: "error" };
    if (data.configured === false) return { kind: "no-server" };
    const verdict = normalizeGroqVerdict(data);
    return verdict ? { kind: "verdict", verdict } : { kind: "error" };
  } catch {
    return { kind: "error" };
  } finally {
    done();
  }
}

/**
 * محاولة التحليل السحابي. تعيد null عند «غير متاح» (لا إنترنت، لا مفتاح،
 * خطأ اتصال) فيرجع المنادي للمحرك المحلي — ولا تعيد «ناجح» أبداً عند الفشل.
 * إن ردّ Groq بحكم (حتى لو رفض) يُعاد الحكم كما هو.
 */
export async function verifyWithGroq(imageDataUrl: string, task: GroqTask): Promise<GroqVerdict | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;

  // 1) مفتاح المستخدم نفسه على الجهاز — الأفضل أمنياً وحصةً
  const deviceKey = getDeviceGroqKey();
  if (deviceKey) return callGroqVision(deviceKey, imageDataUrl, task);

  // 2) خادم الويب (لا يُجرَّب في بناء APK الثابت — NEXT_PUBLIC_STATIC_EXPORT)
  const staticExport = typeof process !== "undefined" && process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
  if (!staticExport && serverRouteAvailable !== false) {
    const outcome = await callServerRoute(imageDataUrl, task);
    if (outcome.kind === "verdict") {
      serverRouteAvailable = true;
      return outcome.verdict;
    }
    if (outcome.kind === "no-server") serverRouteAvailable = false;
    // عند خطأ الخادم نجرّب النداء المباشر بمفتاح البناء إن وُجد ثم يرجع (null) للمحلي
  }

  // 3) مفتاح مضمّن وقت البناء (APK/ويب ثابت) — انظر تحذير التضمين في الأعلى
  const buildKey = typeof process !== "undefined" ? process.env.NEXT_PUBLIC_GROQ_API_KEY?.trim() : "";
  if (buildKey) return callGroqVision(buildKey, imageDataUrl, task);

  return null;
}
