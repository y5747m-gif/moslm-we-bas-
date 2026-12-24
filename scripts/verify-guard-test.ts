// اختبار انحدار حارس التحقق: لا تمرير بالمحاولات، لا صور مكررة/مثال،
// ودمج Groq الصارم — npx tsx scripts/verify-guard-test.ts
import {
  verifyWaterTap,
  verifyPrayerMat,
  type ImageMetrics,
  type PixelImage,
} from "../lib/vision";
import {
  parseGroqVerdict,
  normalizeGroqVerdict,
  combineOnlineVerdict,
  type OnlineCombineInput,
} from "../lib/groqVerify";
import { dHash, hammingDistance } from "../lib/photoGuard";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) {
    pass++;
    console.log(`✅ ${name}`);
  } else {
    fail++;
    console.log(`❌ ${name} ${detail}`);
  }
}

function metrics(over: Partial<ImageMetrics> = {}): ImageMetrics {
  return {
    brightness: 120,
    sharpness: 800,
    colorfulness: 20,
    edgeDensity: 0.12,
    xEdgeDensity: 0.06,
    yEdgeDensity: 0.06,
    metallicRatio: 0.15,
    darkFixtureRatio: 0.02,
    ceramicRatio: 0.2,
    highlightRatio: 0.01,
    coolReflectRatio: 0.05,
    skinRatio: 0.01,
    rugColorRatio: 0.02,
    rugCenterRatio: 0.02,
    meanSat: 0.15,
    lowSatRatio: 0.7,
    metalCenterRatio: 0.2,
    symmetry: 0.8,
    borderTransitions: 8,
    textureVar: 1500,
    blobRatio: 0.08,
    blobAspect: 2,
    darkRatio: 0.05,
    ...over,
  };
}

// ---- 1) عتبة ثابتة: المحاولات الكثيرة لا تمرّر صورة ضعيفة ----
// مقاييس تجتاز الأساسيات لكن بلا مغسلة/لمعة وبمعدن ضعيف
const borderline = metrics({
  highlightRatio: 0, // بلا لمعة (-6)
  ceramicRatio: 0.01, // بلا مغسلة (-6) — المجموع 88 نظرياً مع بقية الأساسية
  metallicRatio: 0.045, // معدن ضعيف لكن فوق حد الأساسي
});
const at0 = verifyWaterTap(borderline, 0);
const at99 = verifyWaterTap(borderline, 99);
check(
  "threshold fixed: attempt 99 does not lower the bar vs attempt 0",
  at0.valid === at99.valid && at0.score === at99.score,
  `a0=${at0.valid}/${at0.score} a99=${at99.valid}/${at99.score}`
);

// ---- 2) فيتو السجادة على الصنبور (كان أي شيء ملون يمر أحياناً) ----
const tapButRug = metrics({ rugColorRatio: 0.6, meanSat: 0.4, lowSatRatio: 0.2 });
const tapRugResult = verifyWaterTap(tapButRug, 5);
check("water: colorful rug photo is vetoed even after many attempts", !tapRugResult.valid, `score=${tapRugResult.score}`);
check("water: rug veto explains itself (tipNotMat)", tapRugResult.tips.includes("tipNotMat"), tapRugResult.tips.join(","));

// ---- 3) فيتو الوجه على الصنبور ----
check(
  "water: face photo (dense skin) is vetoed",
  !verifyWaterTap(metrics({ skinRatio: 0.55 }), 9).valid
);

// ---- 4) فيتو المعدن على المصلاة ----
check(
  "prayer: gray metallic scene is vetoed",
  !verifyPrayerMat(metrics({ metallicRatio: 0.3, meanSat: 0.1, rugColorRatio: 0.02, rugCenterRatio: 0.02 }), 9).valid
);
check(
  "prayer: chrome-dominant photo is vetoed",
  !verifyPrayerMat(metrics({ metallicRatio: 0.6 }), 9).valid
);

// ---- 5) تفسير حكم Groq ----
const good = parseGroqVerdict(
  '```json\n{"present":true,"real_scene":true,"eyes_open":true,"single_face":true,"confidence":92,"target_fill":55,"reason":"ok"}\n```'
);
check("groq parse: fenced JSON accepted", good?.present === true && good.confidence === 92);
check("groq parse: garbage rejected", parseGroqVerdict("no json here") === null);
check("groq parse: empty object rejected", normalizeGroqVerdict({}) === null);
const partial = normalizeGroqVerdict({ confidence: 88 });
check("groq parse: missing present fails safe (present=false)", partial !== null && partial.present === false);
const clamped = normalizeGroqVerdict({ present: true, real_scene: true, confidence: 140, target_fill: -5 });
check("groq parse: numbers clamped to 0-100", clamped?.confidence === 100 && clamped.targetFill === 0);

// ---- 6) دمج Groq: حكم نهائي صارم + فيتوهات ----
const base: OnlineCombineInput = {
  task: "water",
  groq: {
    present: true,
    realScene: true,
    eyesOpen: null,
    singleFace: null,
    confidence: 90,
    targetFill: 60,
    reason: "ok",
  },
  photoOk: true,
  localScore: 80,
  skinRatio: 0.01,
  rugColorRatio: 0.02,
  metallicRatio: 0.15,
  earAvg: null,
};
check("combine: strong groq pass passes", combineOnlineVerdict(base).valid === true);
check(
  "combine: screen photo rejected even with high confidence",
  combineOnlineVerdict({ ...base, groq: { ...base.groq, realScene: false, confidence: 99 } }).reason === "screen"
);
check(
  "combine: wrong object rejected",
  combineOnlineVerdict({ ...base, groq: { ...base.groq, present: false } }).reason === "not_present"
);
check(
  "combine: low confidence rejected (no attempt mercy)",
  combineOnlineVerdict({ ...base, groq: { ...base.groq, confidence: 50 } }).valid === false
);
check(
  "combine: tiny target in wide shot rejected",
  combineOnlineVerdict({ ...base, groq: { ...base.groq, targetFill: 8 } }).reason === "too_far"
);
check(
  "combine: local contradiction (face skin on tap task) vetoes groq pass",
  combineOnlineVerdict({ ...base, skinRatio: 0.5 }).reason === "inconsistent"
);
check(
  "combine: face with local EAR veto (eyes shut) rejected despite groq eyes_open",
  combineOnlineVerdict({
    ...base,
    task: "face",
    groq: { ...base.groq, eyesOpen: true, singleFace: true },
    earAvg: 0.08,
  }).reason === "eyes_closed"
);
check(
  "combine: face groq says eyes closed -> rejected",
  combineOnlineVerdict({
    ...base,
    task: "face",
    groq: { ...base.groq, eyesOpen: false, singleFace: true },
    earAvg: 0.3,
  }).valid === false
);
check(
  "combine: multiple faces rejected",
  combineOnlineVerdict({
    ...base,
    task: "face",
    groq: { ...base.groq, eyesOpen: true, singleFace: false },
    earAvg: 0.3,
  }).reason === "multiple_faces"
);
check(
  "combine: blank/dark photo rejected before groq trust",
  combineOnlineVerdict({ ...base, photoOk: false }).reason === "photo_quality"
);

// ---- 7) dHash: المطابق 0، والعكسي بعيد ----
function gradientImage(flip: boolean): PixelImage {
  const W = 90;
  const H = 80;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = flip ? (W - x) * 2 : x * 2;
      const i = (y * W + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { width: W, height: H, data };
}
const h1 = dHash(gradientImage(false));
const h2 = dHash(gradientImage(false));
const hFlip = dHash(gradientImage(true));
check("dhash: identical images distance 0", hammingDistance(h1, h2) === 0);
check("dhash: opposite gradient far apart (>40 bits)", hammingDistance(h1, hFlip) > 40, `d=${hammingDistance(h1, hFlip)}`);
check("dhash: length is 64 bits", h1.length === 64);

console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
process.exit(fail > 0 ? 1 : 0);
