/**
 * سجل تغييرات التطبيق 📜 — مصدر رسائل «ما الجديد» والتحديثات
 * ------------------------------------------------------------------
 * عند كل نسخة جديدة:
 *  1) أضف سجلاً جديداً في أعلى RELEASE_NOTES بنفس رقم النسخة.
 *  2) ارفع رقم النسخة في كل الأماكن (package.json + android/app/build.gradle
 *     + app/layout.tsx + public/sw.js + APP_VERSION هنا).
 * عند فتح التطبيق بنسخة أحدث من التي رآها المستخدم تظهر له رسالة
 * «ما الجديد» تلقائياً مرة واحدة (انظر app/page.tsx).
 * ويُستخدَم نفس السجل في توليد public/updates/latest.json الذي يفحصه
 * التطبيق ليعرف إن وُجد تحديث أحدث من نسخته.
 */

export const APP_VERSION = "5.9.0";

export interface ReleaseNote {
  version: string;
  ar: string[];
  en: string[];
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "5.9.0",
    ar: [
      "لا غفوة بعد اليوم: حُذف زر الغفوة نهائياً من التطبيق ومن محرك الهاتف الأصلي — الرنين لا يتوقف إلا بعد تصوير الصنبور والمصلاة ووجهك بعينين مفتوحتين",
      "تشديد إضافي ضد الخداع: التصوير بالكاميرا الحية فقط أثناء الرنين الحقيقي، ورفض صور الشاشات والصور الجاهزة والمعاد استعمالها",
    ],
    en: [
      "No snooze anymore: the snooze button and the native snooze path are removed for good — the alarm only stops after you photograph the tap, the prayer mat, and your face with eyes open",
      "Extra anti-cheat hardening: live-camera capture only during a real ring, and rejection of screen, pre-made or reused photos",
    ],
  },
  {
    version: "5.8.0",
    ar: [
      "تحقق أذكى بالصور: عند توفر الإنترنت يحلل نموذج Groq صورة الصنبور والمصلاة والوجه بعينين مفتوحتين ويرفض صور الشاشات والصور الجاهزة، وبدون إنترنت ينتقل التحقق تلقائياً للتحليل على جهازك",
      "أُغلقت ثغرات الخداع: أُلغي «التأكيد على أي حال» نهائياً، ولا تُقبل صورة مثال التطبيق أو صورة سبق استعمالها، والتصوير بالكاميرا الحية فقط أثناء الرنين الحقيقي",
      "غفوة واحدة فقط لكل رنين يفرضها محرك الهاتف الأصلي نفسه حتى لو أُغلق التطبيق",
      "أضف مفتاح Groq الخاص بك من الإعدادات (قسم تحليل الصور السحابي) ليُحفظ على جهازك ويُستخدم أولاً عند الاتصال",
    ],
    en: [
      "Smarter photo verification: when online, a Groq vision model checks your tap, prayer mat and face-with-eyes-open photos and rejects screen/pre-made photos; offline it automatically switches to on-device analysis",
      "Cheat holes closed: “confirm anyway” is gone for good, the app's example photo and previously used photos are rejected, and live-camera capture only during a real ring",
      "Only one snooze per ring, enforced by the native phone engine itself — even if you close the app",
      "Add your own Groq key in Settings (Cloud image analysis) to keep it on your device and use it first when online",
    ],
  },
  {
    version: "5.7.0",
    ar: [
      "اختر نغمة المنبه من هاتفك: أي ملف صوتي أو أي نغمة من نغمات الهاتف، وترنّ حتى والتطبيق مغلق",
      "ضبط كل الصفحات في منتصف الشاشة: لم تعد صفحة المنبه مقصوصة من الجهة اليسرى",
      "الشريط العلوي لا يخرج عن الشاشة ولا يختفي خلف ساعة الهاتف",
    ],
    en: [
      "Use your own alarm tone: any audio file or ringtone on your phone, and it rings even when the app is closed",
      "All pages are now centered on the screen: the Alarm page is no longer cut off at the side",
      "The top bar fits the screen and no longer hides behind the phone's status bar",
    ],
  },
  {
    version: "5.6.0",
    ar: [
      "إشعار داخل التطبيق عند توفر تحديث جديد مع تفاصيل ما الجديد وزر تحديث بضغطة واحدة",
      "فحص تلقائي للنسخة الجديدة عند فتح التطبيق (وتطبيق أندرويد يفحص النسخة البعيدة فعلياً)",
      "تحديث تطبيق أندرويد من داخل التطبيق: تنزيل ثم تثبيت فوق النسخة الحالية دون حذف بياناتك أو إعدادات منبهك",
      "رسالة «ما الجديد» تظهر مرة واحدة بعد كل تحديث تلخص أهم التغييرات",
      "زر فحص التحديثات يدوياً في صفحة الإعدادات مع حالة النسخة الحالية",
    ],
    en: [
      "In-app notice when a new update is available, with change details and a one-tap update button",
      "Automatic check for a newer build when the app opens (the Android app really checks the remote build)",
      "Update the Android app from inside the app: download, then install over your current copy — your data and alarm settings are kept",
      "A “What's new” message after every update summarizing the changes",
      "A manual “Check for updates” button in Settings showing your current version status",
    ],
  },
  {
    version: "5.5.0",
    ar: [
      "تقسيم التطبيق لصفحات: الرئيسية والمنبه وتعلم العلوم الشرعية والإعدادات",
      "اختيار نغمة المنبه من الإعدادات مع معاينة",
      "بطاقة قناة يوتيوب تعلم دينك لتنجو وتسعد في خانة تعلم العلوم الشرعية",
      "الفتوى صارت رسالة عند دخول التطبيق من مصدر موثق بدل قسم مثبت في الواجهة",
      "تحسين مستكشف الصور: عرض مكبر ومقارنة بالمثال وشبكة توجيه",
    ],
    en: [
      "The app is now split into pages: Home, Alarm, Learn Islamic sciences, and Settings",
      "Choose the alarm tone in Settings with previews",
      "YouTube channel card for Islamic learning in the Learn page",
      "The fatwa is now an on-entry message from a verified source instead of a pinned section",
      "Improved photo explorer: zoomed view, example comparison, and guide grid",
    ],
  },
];

/** قارن نسختين دلاليتين: موجب إذا كان a أحدث، سالب إذا كان b أحدث، صفر إذا تساوتا. */
export function compareVersions(a: string, b: string): number {
  const pa = String(a || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}

/** سجلات النسخ الأحدث من `from` (الأحدث أولاً) — لرسالة «ما الجديد» بعد تحديث. */
export function notesNewerThan(from: string): ReleaseNote[] {
  return RELEASE_NOTES.filter((n) => compareVersions(n.version, from) > 0);
}

export function noteForVersion(version: string): ReleaseNote | undefined {
  return RELEASE_NOTES.find((n) => n.version === version);
}

export function latestReleaseNote(): ReleaseNote {
  return RELEASE_NOTES[0];
}
