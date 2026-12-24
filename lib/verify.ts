/**
 * منسّق التحقق من صور الإثبات 📷 — هجين سحابي/محلي
 * ----------------------------------------------------------------
 * الترتيب الصارم لكل صورة:
 *  1) حارس الصور: رفض صورة المثال المرفقة وصورة سبق أن نجحت (dHash).
 *  2) إن توفر الإنترنت ومفتاح Groq: تحليل سحابي دلالي (lib/groqVerify)
 *     — حكم Groq نهائي عند الرد (لا يُستبدل بنجاح محلي أضعف أبداً)،
 *     مع فيتوهات محلية عند التناقض الصارخ فقط.
 *  3) بدون إنترنت/مفتاح/عند تعذر Groq: المحرك المحلي المُصلح تلقائياً
 *     (رؤية حاسوبية + شبكة وجه) بعتبة ثابتة لا تتساهل مع المحاولات.
 *
 * لا يوجد أي مسار «تأكيد يدوي رغم الفشل» — هذا كان أكبر ثغرة:
 * صوّر أي شيء مرتين ثم اضغط تأكيداً فيتوقف المنبه. أُزيل نهائياً.
 */

import {
  computeMetrics,
  verifyWaterTap,
  verifyPrayerMat,
  type PixelImage,
  type VisionCheck,
  type ImageMetrics,
} from "./vision";
import { analyzeFace, loadFaceEngine, eyeBandHeuristic } from "./face";
import {
  verifyWithGroq,
  combineOnlineVerdict,
  type GroqRejectReason,
} from "./groqVerify";
import {
  dHash,
  findDuplicatePhoto,
  rememberPassedPhoto,
  hammingDistance,
  EXAMPLE_HASH_MAX_DISTANCE,
} from "./photoGuard";

export type VerifyTask = "water" | "prayer" | "face";

/** "groq" = تحليل سحابي، "local" = تحليل على الجهاز */
export type VerifyEngine = "groq" | "local";

export interface CaptureVerify {
  valid: boolean;
  confidence: number;
  messageKey: string;
  checks: VisionCheck[];
  tips: string[];
  engine: VerifyEngine;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image decode failed"));
    img.src = dataUrl;
  });
}

function drawSquare(img: HTMLImageElement, size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d context");
  // اقتصاص مربع من المنتصف ثم رسم (يحافظ على التناظر)
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvas;
}

function toPixelImage(canvas: HTMLCanvasElement): PixelImage {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d context");
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: imageData.data };
}

/** تصغير الصورة لإرسال Groq: أطول ضلع 768 وJPEG — توازن دقة/حجم */
function toGroqImage(img: HTMLImageElement): string {
  const MAX = 768;
  const scale = Math.min(1, MAX / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return img.src;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

// ------------------------------------------------------------------
// حارس الصور: بصمات الصور المثال المرفقة + الصور الناجحة سابقاً
// ------------------------------------------------------------------
const exampleHashCache = new Map<VerifyTask, string | null>();

async function loadExampleHash(task: VerifyTask): Promise<string | null> {
  const cached = exampleHashCache.get(task);
  if (cached !== undefined) return cached;
  let hash: string | null = null;
  try {
    const res = await fetch(`/verify/${task}.webp`);
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      try {
        const img = await loadImage(url);
        hash = dHash(toPixelImage(drawSquare(img, 224)));
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  } catch {
    hash = null; // تعذر التحميل (أول فتح بلا كاش) — نتخطى الحارس بصمت
  }
  exampleHashCache.set(task, hash);
  return hash;
}

/** بعد فحص الحارس: رسالة رفض أو null عند القبول */
async function checkPhotoGuard(
  task: VerifyTask,
  hash: string
): Promise<{ messageKey: string; tip: string } | null> {
  // نفس الصورة التي نجحت من قبل (لأي مهمة) — لا إعادة استعمال
  if (findDuplicatePhoto(hash)) {
    return { messageKey: "msgDuplicatePhoto", tip: "tipDuplicatePhoto" };
  }
  // صورة المثال المرفقة مع التطبيق نفسها أو لقطة شاشة منها
  const exampleHash = await loadExampleHash(task);
  if (exampleHash && hammingDistance(hash, exampleHash) <= EXAMPLE_HASH_MAX_DISTANCE) {
    return { messageKey: "msgExamplePhoto", tip: "tipExamplePhoto" };
  }
  return null;
}

/** تسخين مبكر: محرك الوجه + بصمات الأمثلة (يُستدعى عند بدء الرنين) */
export function warmUpVerification(): void {
  try {
    void loadFaceEngine();
  } catch {
    /* تجاهل */
  }
  void Promise.all((["water", "prayer", "face"] as VerifyTask[]).map(loadExampleHash));
}

/** بديل: FaceDetector الأصلي + تحليل شريط العين */
async function fallbackFaceDetect(
  img: HTMLImageElement,
  gray: Float32Array,
  W: number,
  H: number
): Promise<{ found: boolean; count: number; areaRatio: number; eyesLikely: boolean } | null> {
  try {
    const FD = (window as unknown as { FaceDetector?: new (o?: object) => { detect: (i: unknown) => Promise<Array<{ boundingBox: { width: number; height: number } }>> } }).FaceDetector;
    if (!FD) return null;
    const detector = new FD({ fastMode: false, maxDetectedFaces: 3 });
    const faces = await detector.detect(img);
    if (!faces || faces.length === 0) return { found: false, count: 0, areaRatio: 0, eyesLikely: false };
    const box = faces[0].boundingBox;
    const areaRatio = (box.width * box.height) / Math.max(1, img.width * img.height);
    const { likely } = eyeBandHeuristic(gray, W, H);
    return { found: true, count: faces.length, areaRatio, eyesLikely: likely };
  } catch {
    return null;
  }
}

interface FaceLocalOutcome {
  result: Omit<CaptureVerify, "engine">;
  /** درجة الوجه المحلية لدمج Groq (0-100) */
  localScore: number;
  /** متوسط EAR إن وُجد وجه فعلي بالمحرك العصبي وإلا null */
  earAvg: number | null;
}

/** تحقق الوجه المحلي الكامل (شبكة عصبية + EAR) — كما كان مع إصلاحين:
 *  عتبة ثابتة، وشرط «وجه واحد فقط» (صورة عائلية/بوستر لا تمر). */
async function verifyFaceLocal(
  img: HTMLImageElement,
  pixels: PixelImage,
  metrics: ImageMetrics
): Promise<FaceLocalOutcome> {
  const big = drawSquare(img, 480);
  const face = await analyzeFace(big);
  const checks: VisionCheck[] = [];
  const tips: string[] = [];
  let score = 0;
  const add = (id: string, passed: boolean, weight: number, tipFail?: string) => {
    checks.push({ id, passed, weight });
    if (passed) score += weight;
    else if (tipFail) tips.push(tipFail);
  };

  const notBlank = metrics.edgeDensity > 0.012 && metrics.darkRatio < 0.85;
  add("photo", notBlank && metrics.brightness > 22 && metrics.brightness < 238, 8, "tipLight");
  add("sharp", metrics.sharpness > 25, 7, "tipSteady");

  const noFace = (earAvg: number | null): FaceLocalOutcome => ({
    result: {
      valid: false,
      confidence: 12,
      messageKey: "msgFaceNoFace",
      checks,
      tips: [...new Set(tips)].slice(0, 3),
    },
    localScore: score,
    earAvg,
  });

  if (!face.engineOk) {
    const N = pixels.width * pixels.height;
    const gray = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      gray[i] = (pixels.data[i * 4] + pixels.data[i * 4 + 1] + pixels.data[i * 4 + 2]) / 3;
    }
    const fb = await fallbackFaceDetect(img, gray, pixels.width, pixels.height);
    if (!fb || !fb.found) {
      add("faceFound", false, 30, "tipFaceCloser");
      add("faceSize", false, 15, "tipFaceCloser");
      add("singleFace", false, 0, "tipFaceSingle");
      add("eyesOpen", false, 40, "tipEyesOpen");
      return noFace(null);
    }
    const sizeOk = fb.areaRatio > 0.02;
    const singleOk = fb.count === 1;
    add("faceFound", true, 30);
    add("faceSize", sizeOk, 15, "tipFaceCloser");
    add("singleFace", singleOk, 0, "tipFaceSingle");
    add("eyesOpen", fb.eyesLikely, 40, "tipEyesOpen");
    const valid = fb.eyesLikely && sizeOk && singleOk && notBlank && score >= 55;
    return {
      result: {
        valid,
        confidence: Math.min(70, Math.max(20, Math.round(score * 0.8))),
        messageKey: valid ? "msgFaceOk" : fb.eyesLikely ? "msgFaceNoFace" : "msgEyesClosed",
        checks,
        tips: [...new Set(tips)].slice(0, 3),
      },
      localScore: score,
      earAvg: null,
    };
  }

  if (!face.found) {
    add("faceFound", false, 30, "tipFaceCloser");
    add("faceSize", false, 15, "tipFaceCloser");
    add("singleFace", false, 0, "tipFaceSingle");
    add("eyesOpen", false, 40, "tipEyesOpen");
    return noFace(null);
  }

  const sizeOk = face.areaRatio > 0.02;
  const singleOk = face.count === 1;
  const earAvg = (face.earLeft + face.earRight) / 2;
  add("faceFound", true, 30);
  add("faceSize", sizeOk, 15, "tipFaceCloser");
  add("singleFace", singleOk, 0, "tipFaceSingle");
  add("eyesOpen", face.eyesOpen, 40, "tipEyesOpen");

  // عتبة ثابتة لا تنخفض مع المحاولات + العينان المفتوحتان ووجه واحد شرطان قاطعان
  const valid = face.eyesOpen && sizeOk && singleOk && notBlank && score >= 60;
  const confidence = Math.max(5, Math.min(98, Math.round(score * 0.5 + face.confidence * 0.5)));

  let messageKey = "msgFaceOk";
  if (!valid) {
    messageKey = !face.eyesOpen ? "msgEyesClosed" : !singleOk ? "msgFaceNoFace" : !sizeOk ? "msgFaceSmall" : "msgFaceFail";
  }

  return {
    result: { valid, confidence, messageKey, checks, tips: [...new Set(tips)].slice(0, 3) },
    localScore: score,
    earAvg,
  };
}

/** ترجمة سبب رفض Groq لمفتاح رسالة + نصيحة حسب المهمة */
function groqRejectMessage(
  task: VerifyTask,
  reason: GroqRejectReason,
  groqReason: string
): { messageKey: string; tips: string[] } {
  const okKey = task === "water" ? "msgTapOk" : task === "prayer" ? "msgMatOk" : "msgFaceOk";
  const failKey = task === "water" ? "msgTapFail" : task === "prayer" ? "msgMatFail" : "msgFaceFail";
  switch (reason) {
    case "not_present":
      return {
        messageKey: task === "face" ? "msgFaceNoFace" : failKey,
        tips: [task === "water" ? "tipTapCloser" : task === "prayer" ? "tipMatWhole" : "tipFaceCloser"],
      };
    case "screen":
      return { messageKey: "msgScreenPhoto", tips: ["tipScreenPhoto"] };
    case "too_far":
      return {
        messageKey: task === "face" ? "msgFaceSmall" : failKey,
        tips: [task === "water" ? "tipTapCloser" : task === "prayer" ? "tipMatFill" : "tipFaceCloser"],
      };
    case "eyes_closed":
      return { messageKey: "msgEyesClosed", tips: ["tipEyesOpen"] };
    case "multiple_faces":
      return { messageKey: "msgFaceNoFace", tips: ["tipFaceSingle"] };
    case "photo_quality":
      return { messageKey: failKey, tips: ["tipLight", "tipSteady"] };
    case "low_confidence":
      // النموذج نفسه متردد — نطلب إعادة تصوير أوضح بدل التمرير
      return {
        messageKey: failKey,
        tips: [task === "water" ? "tipTapCloser" : task === "prayer" ? "tipMatColors" : "tipFaceRetry"],
      };
    case "inconsistent":
      return {
        messageKey: failKey,
        tips: [
          task === "water"
            ? groqReason === "wrong_object"
              ? "tipTapOnly"
              : "tipTapCloser"
            : task === "prayer"
              ? "tipMatCenter"
              : "tipFaceCloser",
        ],
      };
    case "ok":
      return { messageKey: okKey, tips: [] };
  }
}

export async function verifyCapture(
  dataUrl: string,
  task: VerifyTask,
  attempt = 0
): Promise<CaptureVerify> {
  // المحاولات لم تعد تخفض أي عتبة (أُغلق باب «صوّر أي شيء حتى يمر»)
  void attempt;
  const img = await loadImage(dataUrl);
  const small = drawSquare(img, 224);
  const pixels = toPixelImage(small);
  const metrics = computeMetrics(pixels);
  const photoHash = dHash(pixels);

  // 1) حارس الصور — قبل أي تحليل (يوفر أيضاً حصص Groq)
  const guardReject = await checkPhotoGuard(task, photoHash);
  if (guardReject) {
    return {
      valid: false,
      confidence: 10,
      messageKey: guardReject.messageKey,
      checks: [],
      tips: [guardReject.tip],
      engine: "local",
    };
  }

  // 2) التحقق المحلي (يُحسب دائماً: فحوصات للعرض + فيتوهات + مسار أوفلاين)
  let local: Omit<CaptureVerify, "engine">;
  let localScore: number;
  let earAvg: number | null = null;

  if (task === "water") {
    const r = verifyWaterTap(metrics, 0);
    localScore = r.score;
    local = {
      valid: r.valid,
      confidence: r.confidence,
      messageKey: r.valid ? "msgTapOk" : "msgTapFail",
      checks: r.checks,
      tips: r.tips,
    };
  } else if (task === "prayer") {
    const r = verifyPrayerMat(metrics, 0);
    localScore = r.score;
    local = {
      valid: r.valid,
      confidence: r.confidence,
      messageKey: r.valid ? "msgMatOk" : "msgMatFail",
      checks: r.checks,
      tips: r.tips,
    };
  } else {
    const faceLocal = await verifyFaceLocal(img, pixels, metrics);
    local = faceLocal.result;
    localScore = faceLocal.localScore;
    earAvg = faceLocal.earAvg;
  }

  const photoOk =
    metrics.edgeDensity > 0.012 && metrics.darkRatio < 0.85 && metrics.brightness > 22 && metrics.brightness < 238;

  // 3) التحليل السحابي عند التوفر — حكمه نهائي ما دام ردّ فعلاً
  const groq = await verifyWithGroq(toGroqImage(img), task);
  if (groq) {
    // درجة محلية بديلة للوجه عند الدمج (score خام بلا EAR كافٍ وحده)
    const combined = combineOnlineVerdict({
      task,
      groq,
      photoOk,
      localScore,
      skinRatio: metrics.skinRatio,
      rugColorRatio: metrics.rugColorRatio,
      metallicRatio: metrics.metallicRatio,
      earAvg,
    });
    if (combined.valid) {
      rememberPassedPhoto(task, photoHash);
      return {
        valid: true,
        confidence: combined.confidence,
        messageKey: task === "water" ? "msgTapOk" : task === "prayer" ? "msgMatOk" : "msgFaceOk",
        checks: local.checks,
        tips: [],
        engine: "groq",
      };
    }
    const mapped = groqRejectMessage(task, combined.reason, groq.reason);
    return {
      valid: false,
      confidence: combined.confidence,
      messageKey: mapped.messageKey,
      checks: local.checks,
      tips: [...new Set([...mapped.tips, ...local.tips])].slice(0, 3),
      engine: "groq",
    };
  }

  // 4) أوفلاين/بلا مفتاح: المحرك المحلي المُصلح
  if (local.valid) rememberPassedPhoto(task, photoHash);
  return { ...local, engine: "local" };
}
