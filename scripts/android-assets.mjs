// يولّد كل أيقونات التطبيق (الويب + أندرويد) من الرسمة الأساسية assets/icon-source.png
//   node scripts/android-assets.mjs
// الرسمة: شعار ذهبي مسطّح فوق خلفية متدرجة، لذلك نستخرج الشعار بدقة (alpha matte)
// ونبني منه أيقونة أندرويد متكيّفة حقيقية وأيقونة إشعارات بيضاء وشاشة البداية.
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "assets/icon-source.png");
const res = join(root, "android/app/src/main/res");
const webDir = join(root, "public/icons");

const { data, info } = await sharp(SRC).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const px = (x, y) => [data[(y * W + x) * 3], data[(y * W + x) * 3 + 1], data[(y * W + x) * 3 + 2]];

/* ---------- 1) استخراج الشعار والخلفية ---------- */
const GOLD = px(580, 560); // داخل القبة
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const LOGO_BOTTOM = 830; // التوهج الأفقي في أسفل الرسمة ليس جزءاً من الشعار

const rough = new Uint8Array(W * H);
for (let y = 0; y < LOGO_BOTTOM; y += 1) {
  for (let x = 0; x < W; x += 1) if (dist(px(x, y), GOLD) < 170) rough[y * W + x] = 1;
}
const dilated = new Uint8Array(W * H);
const R = 5;
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    if (!rough[y * W + x]) continue;
    for (let dy = -R; dy <= R; dy += 1) {
      for (let dx = -R; dx <= R; dx += 1) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) dilated[yy * W + xx] = 1;
      }
    }
  }
}

// الخلفية: استيفاء أفقي تحت الشعار (التدرج عمودي تقريباً)
const bg = Buffer.from(data);
for (let y = 0; y < H; y += 1) {
  let x = 0;
  while (x < W) {
    if (!dilated[y * W + x]) {
      x += 1;
      continue;
    }
    let end = x;
    while (end < W && dilated[y * W + end]) end += 1;
    const left = px(Math.max(0, x - 1), y);
    const right = px(Math.min(W - 1, end), y);
    for (let i = x; i < end; i += 1) {
      const t = (i - x + 1) / (end - x + 1);
      for (let c = 0; c < 3; c += 1) bg[(y * W + i) * 3 + c] = Math.round(left[c] * (1 - t) + right[c] * t);
    }
    x = end;
  }
}

const logo = Buffer.alloc(W * H * 4);
const box = { x0: W, y0: H, x1: 0, y1: 0 };
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const i = y * W + x;
    let alpha = 0;
    if (dilated[i]) {
      const p = px(x, y);
      const b = [bg[i * 3], bg[i * 3 + 1], bg[i * 3 + 2]];
      const d = [GOLD[0] - b[0], GOLD[1] - b[1], GOLD[2] - b[2]];
      const len = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
      alpha = ((p[0] - b[0]) * d[0] + (p[1] - b[1]) * d[1] + (p[2] - b[2]) * d[2]) / len;
      alpha = Math.min(1, Math.max(0, (alpha - 0.08) / 0.84));
    }
    logo.set([GOLD[0], GOLD[1], GOLD[2], Math.round(alpha * 255)], i * 4);
    if (alpha > 0.5) {
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x);
      box.y1 = Math.max(box.y1, y);
    }
  }
}
const center = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
let radius = 0;
for (let y = box.y0; y <= box.y1; y += 1) {
  for (let x = box.x0; x <= box.x1; x += 1) {
    if (logo[(y * W + x) * 4 + 3] > 127) radius = Math.max(radius, Math.hypot(x - center.x, y - center.y));
  }
}

/** الشعار وحده فوق لوحة شفافة مربعة، ونصف قطره = `fit` من نصف اللوحة. */
async function logoOnCanvas(size, fit) {
  const scale = (size / 2) * fit / radius;
  const side = Math.ceil(2 * radius) + 4;
  const left = Math.round(center.x - side / 2);
  const top = Math.round(center.y - side / 2);
  const square = await sharp(logo, { raw: { width: W, height: H, channels: 4 } })
    .extend({ top: side, bottom: side, left: side, right: side, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const cropped = await sharp(square)
    .extract({ left: left + side, top: top + side, width: side, height: side })
    .resize(Math.round(side * scale), Math.round(side * scale))
    .png()
    .toBuffer();
  const meta = await sharp(cropped).metadata();
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: cropped, left: Math.round((size - meta.width) / 2), top: Math.round((size - meta.height) / 2) }])
    .png({ compressionLevel: 9, effort: 10 });
}

/* ---------- 2) أيقونات الويب ---------- */
const art = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
const webPng = { compressionLevel: 9, effort: 10, palette: true, quality: 92, dither: 1 };

mkdirSync(webDir, { recursive: true });
for (const size of [192, 512]) {
  await sharp(art).resize(size, size).png(webPng).toFile(join(webDir, `icon-${size}x${size}.png`));
  // maskable: المنطقة الآمنة دائرة قطرها 80% — نصغّر الرسمة ونمدّ حوافها
  const inner = Math.round(size * 0.88);
  const pad = Math.floor((size - inner) / 2);
  const small = await sharp(art).resize(inner, inner).png().toBuffer();
  await sharp(small)
    .extend({ top: pad, left: pad, bottom: size - inner - pad, right: size - inner - pad, extendWith: "copy" })
    .png(webPng)
    .toFile(join(webDir, `icon-maskable-${size}x${size}.png`));
}
await sharp(art).resize(180, 180).png(webPng).toFile(join(webDir, "apple-touch-icon.png"));
console.log("✅ web icons");

/* ---------- 3) أيقونات أندرويد ---------- */
const roundedMask = (size, r) =>
  Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}"/></svg>`);
const masked = async (size, r) =>
  sharp(await sharp(art).resize(size, size).ensureAlpha().png().toBuffer())
    .composite([{ input: roundedMask(size, r), blend: "dest-in" }])
    .png({ compressionLevel: 9, effort: 10 });

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [density, k] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${density}`);
  mkdirSync(dir, { recursive: true });
  const legacy = Math.round(48 * k);
  await (await masked(legacy, legacy * 0.2)).toFile(join(dir, "ic_launcher.png"));
  await (await masked(legacy, legacy / 2)).toFile(join(dir, "ic_launcher_round.png"));
  // طبقة المقدمة 108dp والشعار داخل دائرة الأمان (66dp)
  await (await logoOnCanvas(Math.round(108 * k), 66 / 108)).toFile(join(dir, "ic_launcher_foreground.png"));
}
console.log("✅ launcher mipmaps");

mkdirSync(join(res, "drawable-nodpi"), { recursive: true });
await (await logoOnCanvas(640, 0.94)).toFile(join(res, "drawable-nodpi/splash_logo.png"));

// خلفية الأيقونة المتكيّفة: تدرج متجه مأخوذ من عمود وسط الخلفية الأصلية
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const column = [0, 140, 300, 460, 600, 700, 780, 850, 925, 1023].map((y) => {
  // صف التوهج الأفقي (925) نأخذه من الجانب حتى لا يتحول إلى شريط ذهبي بعرض الأيقونة
  const x = y === 925 ? 40 : 512;
  const c = [0, 1, 2].map((i) => bg[(y * W + x) * 3 + i]);
  const offset = (18 + (72 * y) / 1023) / 108;
  return `                <item android:offset="${offset.toFixed(3)}" android:color="${hex(c)}" />`;
});
writeFileSync(
  join(res, "drawable/ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/android-assets.mjs -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient android:type="linear" android:startX="0" android:startY="0" android:endX="0" android:endY="108">
${column.join("\n")}
            </gradient>
        </aapt:attr>
    </path>
    <!-- توهج الأفق -->
    <group android:pivotY="82" android:scaleY="0.07">
        <path android:pathData="M30,82a24,24 0,1 0,48 0a24,24 0,1 0,-48 0">
            <aapt:attr name="android:fillColor">
                <gradient android:type="radial" android:centerX="54" android:centerY="82" android:gradientRadius="24">
                    <item android:offset="0" android:color="#E6${hex(GOLD).slice(1)}" />
                    <item android:offset="1" android:color="#00${hex(GOLD).slice(1)}" />
                </gradient>
            </aapt:attr>
        </path>
    </group>
</vector>
`,
);
console.log("✅ splash logo + adaptive background");
