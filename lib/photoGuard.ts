/**
 * حارس الصور المكررة/المثال 🛡️
 * ----------------------------------------------------------------
 * يمنع أبسط خدعتين بالنسخة المحلية (وبالسحابية معاً):
 *  1) رفع صورة المثال المرفقة مع التطبيق (/verify/*.webp) أو لقطة منها
 *     كأنها صورة حقيقية — تُقارن ببصمة dHash مع الصور المثال.
 *  2) إعادة استعمال نفس الصورة الناجحة لمهمة أخرى (نفس اللقطة للصنبور
 *     والمصلاة مثلاً) — كل صورة ناجحة تُحفظ بصمتها ويُرفض تكرارها.
 *
 * dHash: متوسط رمادي لشبكة 9×8 ثم مقارنة كل خلية بجارتها اليمنى =
 * 64 بتاً مقاومة لتغير الحجم والجودة قليلاً. المسافة ≤ الحد = شبه مكررة.
 * يعمل على PixelImage الخام فيعمل في المتصفح ويُختبر في Node.
 */

import type { PixelImage } from "./vision";

/** صورة مطابقة للمثال المرفق إن كانت المسافة ≤ هذا الحد (من 64) */
export const EXAMPLE_HASH_MAX_DISTANCE = 8;
/** صورة معاد استعمالها إن كانت المسافة ≤ هذا الحد (من 64) */
export const DUPLICATE_HASH_MAX_DISTANCE = 6;

const COLS = 9;
const ROWS = 8;

/** بصمة dHash من صورة بكسلات خام — سلسلة 64 حرفاً '0'/'1' */
export function dHash(img: PixelImage): string {
  const { width: W, height: H, data } = img;
  const cells = new Float32Array(COLS * ROWS);
  const counts = new Float32Array(COLS * ROWS);
  for (let y = 0; y < H; y++) {
    const cy = Math.min(ROWS - 1, Math.floor((y / H) * ROWS));
    for (let x = 0; x < W; x++) {
      const cx = Math.min(COLS - 1, Math.floor((x / W) * COLS));
      const i = y * W + x;
      const cell = cy * COLS + cx;
      cells[cell] += (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
      counts[cell]++;
    }
  }
  for (let i = 0; i < cells.length; i++) cells[i] /= Math.max(1, counts[i]);

  let hash = "";
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS - 1; x++) {
      hash += cells[y * COLS + x] > cells[y * COLS + x + 1] ? "1" : "0";
    }
  }
  return hash;
}

/** عدد البتات المختلفة بين بصمتين */
export function hammingDistance(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let d = Math.abs(a.length - b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) d++;
  return d;
}

// ------------------------------------------------------------------
// سجل الصور الناجحة (localStorage + ذاكرة احتياطية عند المنع)
// ------------------------------------------------------------------
export interface PassedPhoto {
  task: string;
  hash: string;
  ts: number;
}

const STORAGE_KEY = "hatsally-passed-photo-hashes-v1";
let memoryPhotos: PassedPhoto[] = [];

function readStoredPhotos(): PassedPhoto[] {
  try {
    if (typeof localStorage === "undefined") return memoryPhotos;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryPhotos;
    const parsed = JSON.parse(raw) as PassedPhoto[];
    if (Array.isArray(parsed)) memoryPhotos = parsed;
  } catch {
    /* تجاهل — تبقى نسخة الذاكرة */
  }
  return memoryPhotos;
}

export function getPassedPhotos(): PassedPhoto[] {
  return readStoredPhotos();
}

/** تسجيل صورة نجحت في التحقق كي لا تُعاد لاحقاً (لأي مهمة) */
export function rememberPassedPhoto(task: string, hash: string): void {
  const photos = readStoredPhotos();
  photos.push({ task, hash, ts: Date.now() });
  // أبقِ آخر 20 بصمة فقط (أكثر من حاجة أي جلسة منبه)
  memoryPhotos = photos.slice(-20);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryPhotos));
    }
  } catch {
    /* الذاكرة تكفي لهذه الجلسة */
  }
}

/** هل هذه البصمة شبه مطابقة لصورة سبق أن نجحت؟ */
export function findDuplicatePhoto(hash: string): PassedPhoto | null {
  for (const p of readStoredPhotos()) {
    if (hammingDistance(p.hash, hash) <= DUPLICATE_HASH_MAX_DISTANCE) return p;
  }
  return null;
}

/** مسح السجل (يُستدعى عند اكتمال/إلغاء جلسة رنين في المنسّق إن لزم) */
export function clearPassedPhotos(): void {
  memoryPhotos = [];
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* تجاهل */
  }
}
