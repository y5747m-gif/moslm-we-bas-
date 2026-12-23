// يولّد public/updates/latest.json — بيان «أحدث نسخة منشورة» الذي يفحصه
// التطبيق (خاصة داخل APK) ليعرف إن وُجد تحديث أحدث من نسخته.
// يعمل محلياً: npm run generate:updates
// وفي CI بعد بناء الـ APK (نفس خطوة apk-info) ليُعاد رفعه للفرع مع الـ APK.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RELEASE_NOTES, noteForVersion } from "../lib/releaseNotes";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
const version = String(pkg.version);

let sizeLabel: string | undefined;
let sizeBytes: number | undefined;
let versionCode: number | undefined;
const apkInfoPath = join(root, "public/downloads/apk-info.json");
if (existsSync(apkInfoPath)) {
  try {
    const info = JSON.parse(readFileSync(apkInfoPath, "utf8")) as Record<string, unknown>;
    // معلومات الحجم/الكود من apk-info صالحة فقط إذا كانت لنفس النسخة
    if (info.version === version) {
      if (typeof info.sizeLabel === "string") sizeLabel = info.sizeLabel;
      if (typeof info.sizeBytes === "number") sizeBytes = info.sizeBytes;
      if (typeof info.versionCode === "number") versionCode = info.versionCode;
    }
  } catch {
    /* تجاهل — الحجم اختياري في البيان */
  }
}

const note = noteForVersion(version);
const manifest = {
  version,
  ...(versionCode !== undefined ? { versionCode } : {}),
  ...(sizeLabel ? { sizeLabel } : {}),
  ...(sizeBytes !== undefined ? { sizeBytes } : {}),
  downloadUrl: "https://github.com/y5747m-gif/moslm-we-bas-/releases/latest/download/hatsally.apk",
  releasePageUrl: "https://github.com/y5747m-gif/moslm-we-bas-/releases/latest",
  updatedAt: new Date().toISOString(),
  // سجل تغييرات هذه النسخة (وإن لم يوجد سجل بعد نرسل السجلات كلها مرتبة)
  notes: note ? [note] : RELEASE_NOTES,
};

const outDir = join(root, "public/updates");
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "latest.json");
writeFileSync(outPath, JSON.stringify(manifest, null, 2) + "\n");
console.log("✅ updates/latest.json written:", manifest.version, sizeLabel || "(no size yet)");
