"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Clock,
  Smartphone,
  Droplets,
  Eye,
  Volume2,
  BellRing,
  Check,
  Camera,
  Download,
  Moon,
  Zap,
  ShieldAlert,
  ShieldCheck,
  Loader2,
  Sparkles,
  Play,
  RotateCcw,
  MapPin,
  Timer,
  Vibrate,
  User,
  AlarmClock,
  X,
  Settings,
  Battery,
  Wifi,
  Signal,
  HardDrive,
  WifiOff,
  Bell,
  ArrowDown,
  MoreVertical,
  Sun,
  Globe,
  Heart,
  Home,
  GraduationCap,
  ExternalLink,
  Music,
  RefreshCw,
  KeyRound,
} from "lucide-react";
import { verifyCapture, warmUpVerification, type VerifyTask, type VerifyEngine } from "../lib/verify";
import { getDeviceGroqKey, saveDeviceGroqKey, hasBuildGroqKey } from "../lib/groqVerify";
import { decideAlarm, computeNextRing, getTodayKey } from "../lib/schedule";
import { checkCritical, enforceRinging, relaxAfterRinging, openNativeAppOr } from "../lib/permissions";
import PermissionsPanel from "./components/PermissionsPanel";
import DhikrPanel from "./components/DhikrPanel";
import QuranReader from "./components/QuranReader";
import NawawiReader from "./components/NawawiReader";
import { NewYearOpening, SeasonCards, FatwaOnEntry } from "./components/Season";
import { APP_VERSION, compareVersions, notesNewerThan, type ReleaseNote } from "../lib/releaseNotes";
import { fetchRemoteUpdate, type RemoteUpdate } from "../lib/updates";
import AlarmOverlay, { type OverlayStage } from "./components/AlarmOverlay";
import CustomTonePicker from "./components/CustomTonePicker";
import { loadWebTone, pickNativeTone, removeWebTone, saveWebTone, toneError, type ToneError, type ToneSource } from "../lib/customTone";
import { AlarmPower } from "../lib/alarmPower";
import { Siren, VIBRATION, isAlarmToneId, type AlarmToneId, type SirenLevel } from "../lib/alarmSound";
import {
  SESSION_KEY,
  MAX_SNOOZES,
  stageForElapsed,
  snoozeDurationMs,
  parseSession,
  resumeSession,
  type AlarmSession,
} from "../lib/alarmSession";
import QRCode from "react-qr-code";
import { VERSES } from "../lib/sacredTexts";
import type { VisionCheck } from "../lib/vision";
import {
  isNativeApp as checkNativeApp,
  isAndroidDevice,
  isIosDevice,
  nativeSpeak,
  stopNativeSpeech,
  scheduleNativeAlarm,
  cancelNativeAlarm,
  snoozeNativeAlarm,
  startNativeRinging,
  syncNativeAlarm,
  getNativeAlarmState,
  testNativeRing,
  nativeEngineAvailable,
  notifyNative,
  requestNativePermissions,
  guardBackButtonWhileRinging,
  onNativeAlarmTap,
  downloadUpdateApk,
  openUpdateInstaller,
  getApkInfo,
  APK_RELEASE_URL,
  type ApkInfo,
  type NativeAlarmState,
} from "../lib/native";

type AlarmStage = "idle" | "ringing" | "annoying" | "extreme" | "snoozed" | "verification" | "completed";

const isRingingStage = (s: AlarmStage) => s === "ringing" || s === "annoying" || s === "extreme";
/** يمكن أن يبدأ منبه جديد (حتى لو بقيت شاشة النجاح مفتوحة من أمس) */
const canStartRing = (s: AlarmStage) => s === "idle" || s === "completed";
type VerificationId = "water" | "prayer" | "face";
type Language = "ar" | "en";
type Theme = "light" | "dark";

interface VerificationTask {
  id: VerificationId;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  completed: boolean;
  image: string | null;
}

/** يحفظ إعدادات المنبه التي يقرأها فحص المتصفح. */
function saveAlarmSettings(name: string, time: string, days: number[], duration: number | "forever", tone: AlarmToneId = "default") {
  try {
    localStorage.setItem("hatsally-user-name", name);
    localStorage.setItem("hatsally-alarm-time", time);
    localStorage.setItem("hatsally-alarm-days", JSON.stringify(days));
    localStorage.setItem("hatsally-alarm-duration", String(duration));
    localStorage.setItem("hatsally-alarm-tone", tone);
  } catch {}
}

function readSavedAlarm() {
  const read = (key: string) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  let days = [0, 1, 2, 3, 4, 5, 6];
  try {
    const saved = JSON.parse(read("hatsally-alarm-days") || "null");
    if (Array.isArray(saved)) days = saved;
  } catch {}
  const duration = read("hatsally-alarm-duration");
  return {
    time: read("hatsally-alarm-time") || "05:00",
    days,
    startDate: read("hatsally-alarm-start-date"),
    durationDays: !duration || duration === "forever" ? ("forever" as const) : parseInt(duration, 10),
    lastFiredKey: read("hatsally-last-fired"),
  };
}

const translations = {
  ar: {
    appName: "هتصلي يعني هتصلي",
    appNameShort: "هتصلي",
    appSub: "منبه الفجر الذكي",
    tagline: "منبه الفجر الذي لا يتركك حتى تقوم",
    taglineInstalled: "مثبت على هاتفك ويعمل بدون إنترنت",
    taglineReady: "قابل للتثبيت على الهاتف - يعمل بدون إنترنت",
    heroTitle1: "منبه يثبت على هاتفك",
    heroTitle2: "ولا يتركك حتى تصلي",
    heroDesc: "يناديك باسمك ويشتد صوته حتى تصوّر صنبور المياه والمصلاة ووجهك. تطبيق أندرويد يرنّ وهو مغلق وحتى في الوضع الصامت، ونسخة المتصفح تعمل ما دامت الصفحة مفتوحة.",
    duaSentence: "تم تصميم هذا البرنامج لإيقاظك لصلاة الفجر وجميع الصلوات فلا تنسانا من صالح دعائكم 🤍",
    feature1: "يثبت كتطبيق أصلي",
    feature2: "يعمل بدون نت",
    feature3: "أندرويد: يرنّ وهو مغلق",
    featureName: "يناديك باسمك",
    featureEscalate: "تصعيد مزعج تدريجي",
    featureCamera: "تحقق بالتصوير",
    tryNow: "جرّب المنبه الآن",
    downloadPhone: "حمّل على هاتفك",
    installNow: "ثبّت المنبه على هاتفك الآن",
    installedBadge: "مثبت على هاتفك ✓ يعمل بدون إنترنت",
    installedShort: "مثبت ✓",
    installedOnPhone: "مثبت على الهاتف",
    readyToInstall: "جاهز للتثبيت",
    installBannerTitle: "ثبت منبه هتصلي على هاتفك الآن 📲",
    installBannerDesc: "تطبيق أندرويد يرنّ حتى لو أُغلق أو كان الهاتف صامتاً",
    installBtn: "ثبّت الآن",
    howItWorks: "كيف يعمل",
    step1Title: "ثبّت بضغطة واحدة",
    step1Desc: "على أندرويد حمّل ملف APK وثبّته، أو أضف الموقع إلى الشاشة الرئيسية من قائمة المتصفح",
    step1Time: "تثبيت فوري",
    step2Title: "يناديك باسمك ثم يزعجك",
    step2Desc: "يبدأ بنداء لطيف باسمك، بعد 5 دقائق جرس مزعج، بعد 10 دقائق كابوس لا يحتمل حتى تستيقظ",
    step2Time: "تصعيد ذكي",
    step3Title: "يتحقق بالتصوير",
    step3Desc: "لن يتوقف حتى تصور صنبور المياه والمصلاة ووجهك وعيناك مفتوحتان لإثبات أنك مستيقظ",
    step3Time: "تحقق إجباري",
    demoTitle: "اضبط اسمك وثبّت المنبه الآن",
    demoDesc: "أدخل اسمك ووقت الصلاة ثم اضبط المنبه، أو جرّب الرنين الآن",
    settings: "إعدادات المنبه",
    fastMode: "وضع التجربة السريعة",
    maleVoice: "صوت رجل 👨",
    maleVoiceDesc: "يناديك بصوت رجل عميق وواضح - مستمر حتى التحقق",
    aiAnalyzing: "جاري التحليل بالذكاء الاصطناعي... 🤖",
    aiCheckingWater: "يفحص صنبور المياه... 🚰",
    aiCheckingPrayer: "يفحص سجادة الصلاة... 🕌",
    aiCheckingFace: "يفحص الوجه والعينين... 👁️",
    aiSuccessWater: "صنبور مياه حقيقي ✓",
    aiSuccessPrayer: "مصلاة حقيقية ✓",
    aiSuccessFace: "وجه وعينان مفتوحتان ✓",
    aiFailWater: "لا يبدو صنبور مياه، حاول مرة أخرى",
    aiFailPrayer: "لا يبدو مصلاة، حاول مرة أخرى",
    aiFailFace: "لم يتم التعرف على وجه أو العينان مغلقتان",
    aiFailNoFace: "لم يتم العثور على وجه",
    aiFailEyesClosed: "العينان مغلقتان - افتح عينيك جيداً!",
    aiConfidence: "نسبة الثقة",
    cameraPermission: "صلاحية الكاميرا مطلوبة 📷",
    cameraPermissionDesc: "يحتاج التطبيق لصلاحية الكاميرا للتحقق من استيقاظك ووضوئك",
    allowCamera: "السماح بالكاميرا",
    cameraDenied: "تم رفض صلاحية الكاميرا",
    cameraDeniedDesc: "الرجاء السماح بالكاميرا من إعدادات المتصفح",
    cameraDeniedHint: "إن كنت رفضت سابقاً: اسمح للكاميرا من إعدادات المتصفح أو التطبيق ثم أعد المحاولة",
    cameraBusy: "الكاميرا مشغولة",
    cameraBusyDesc: "تطبيق آخر يستخدم الكاميرا - أغلقه ثم أعد المحاولة",
    cameraMissing: "لا توجد كاميرا",
    cameraMissingDesc: "تعذّر العثور على كاميرا - جرّب الرفع من المعرض",
    cameraRetry: "إعادة المحاولة",
    nextRing: "الرنين القادم",
    nextRingNone: "لا رنين مجدول - راجع الأيام والمدة",
    tapToOpenCamera: "اضغط لفتح الكاميرا",
    verificationSoundOn: "🔊 الصوت مستمر حتى إكمال التحقق",
    verificationProgress: "التحقق مستمر - الصوت لن يتوقف",
    aiPowered: "فحص بالذكاء الاصطناعي",
    yourName: "اسمك (سيناديك به المنبه)",
    namePlaceholder: "مثال: أحمد، محمد، فاطمة...",
    wakeTime: "وقت الاستيقاظ",
    installApp: "ثبّت المنبه على هاتفك الآن",
    installing: "جاري التثبيت على هاتفك...",
    installedSuccess: "تم التثبيت على هاتفك ✓",
    setOnly: "اضبط فقط",
    tryRing: "جرّب الرنين",
    alarmSet: "المنبه مضبوط على",
    willWake: "سيوقظ",
    ringingNow: "يرن الآن - نداء لطيف",
    annoyingMode: "وضع الإزعاج - جرس إنذار",
    nightmareMode: "وضع الكابوس - لا يُحتمل!",
    ringingSince: "يرن منذ",
    wokeUp: "استيقظت ✓",
    snooze: "غفوة",
    sec: "ث",
    min: "د",
    hello: "مرحباً",
    heroFajr: "يا بطل الفجر",
    nextAlarm: "المنبه القادم",
    faucet: "صنبور",
    prayerMat: "المصلاة",
    face: "الوجه",
    installStatus: "حالة التثبيت",
    notInstalled: "غير مثبت",
    installOnPhone: "ثبّت المنبه على الهاتف",
    set: "مضبوط",
    setYourTime: "مثبت ✓ اضبط وقتك",
    installFirst: "ثبّت أولاً ثم اضبط",
    wakeUpName: "استيقظ يا",
    getUpNow: "قم يا",
    wakeNow: "استيقظ الآن!!",
    fajrTime: "حان وقت صلاة الفجر",
    annoyingBell: "🔔 جرس إنذار مزعج",
    nightmare: "🚨 كابوس لا يُحتمل",
    willNotStop: "لن يتوقف حتى تثبت استيقاظك بالتصوير",
    proveWake: "إثبات الاستيقاظ",
    waterTap: "صنبور المياه",
    waterDesc: "صور صنبور المياه لإثبات الوضوء",
    prayerDesc: "صور سجادة الصلاة",
    faceDesc: "التقط صورة لوجهك وعيناك مفتوحتان",
    openCamera: "فتح الكاميرا",
    uploadFromGallery: "رفع من المعرض",
    aimWater: "وجّه الكاميرا نحو صنبور المياه",
    aimPrayer: "وجّه الكاميرا نحو المصلاة",
    aimFace: "انظر للكاميرا وافتح عينيك جيداً",
    capture: "التقاط",
    cancel: "إلغاء",
    confirm: "تأكيد",
    retake: "إعادة",
    waterDetected: "تم التعرف على صنبور المياه ✓ أحسنت الوضوء",
    prayerDetected: "تم التعرف على سجادة الصلاة ✓ هيا اذهب للمسجد فصلي",
    faceDetected: "تم التأكد أن عينيك مفتوحتان ✓ صباح النشاط!",
    done: "تم ✓",
    goToMosque: "هيا اذهب للمسجد فصلي",
    navHome: "الرئيسية",
    navAlarm: "المنبه",
    navLearn: "تعلم العلوم الشرعية",
    navSettings: "الإعدادات",
    learnTitle: "تعلم العلوم الشرعية",
    learnDesc: "مكتبة التطبيق الشرعية وقناة يوتيوب للدروس والمحاضرات",
    youtubeChannelName: "تعلم دينك لتنجو وتسعد",
    youtubeChannelDesc: "دروس وخطب في العقيدة والفقه والسلوك، وشرح رياض الصالحين وجامع العلوم والحكم وما لا يسع المسلم جهله — شاهدها على يوتيوب",
    youtubeWatch: "مشاهدة القناة على يوتيوب",
    toneTitle: "نغمة المنبه 🔊",
    toneDesc: "اختر نغمة من هاتفك أو من نغمات التطبيق واسمع معاينة لها. النغمة تُحفظ وتُستخدم في الرنين القادم، وفي تطبيق أندرويد تُطبَّق على صوت جهازك الأصلي.",
    tonePreview: "معاينة",
    tonePlaying: "تُسمَع الآن…",
    toneSaved: "النغمة محفوظة — ستُستخدم في الرنين القادم",
    updateAvailableTitle: "تحديث جديد متوفر 🎉",
    updateAvailableMsg: "وصل إصدار أحدث من هتصلي مع تحسينات جديدة — حدّث الآن بضغطة واحدة دون حذف بياناتك أو إعدادات منبهك",
    updateNowBtn: "حدّث الآن",
    updateLaterBtn: "لاحقاً",
    whatsNewTitle: "ما الجديد في هتصلي؟",
    whatsNewClose: "رائع — ابدأ",
    checkUpdatesNow: "فحص عن تحديثات",
    checkingUpdate: "جارٍ الفحص عن آخر نسخة…",
    upToDateMsg: "أنت على آخر نسخة ✓",
    currentVersionLabel: "نسختك الحالية",
    latestVersionLabel: "أحدث نسخة منشورة",
    updateDownloadStarted: "بدأ تنزيل التحديث — تابع التقدم في شريط الإشعارات، وعند اكتماله اضغط «تثبيت التحديث»",
    updateInstallBtn: "تثبيت التحديث",
    updateInstallPermission: "اسمح للتطبيق بالتثبيت من «مصادر غير معروفة» في الإعدادات التي فُتحت الآن، ثم عد واضغط «تثبيت التحديث» مرة أخرى",
    updateCheckFailed: "تعذّر الفحص الآن — تحقق من الإنترنت وحاول مجدداً",
    updateSectionTitle: "تحديثات التطبيق 🔄",
    updateSectionDesc: "يفحص التطبيق تلقائياً عند فتحه إن وُجدت نسخة أحدث، ويعرض لك ما الجديد قبل التحديث. التحديث يثبّت فوق النسخة الحالية فتبقى كل بياناتك وإعدادات منبهك.",
    wellDone: "أحسنت! أثبت استيقاظك ووضوءك",
    nowPray: "الآن قم لصلاة الفجر، فهي خير من النوم",
    wakeTimeLabel: "وقت الاستيقاظ",
    newAlarm: "منبه جديد",
    neverStops: "لن يتوقف حتى تثبت أنك مستيقظ حقاً",
    neverStopsDesc: 'بعد أن تضغط "أنا مستيقظ"، سيطلب منك التطبيق تصوير ثلاث أشياء للتأكد أنك قمت من السرير وتوضأت',
    waterStepTitle: "صنبور المياه",
    waterStepDesc: "صوّر صنبور المياه في الحمام لإثبات أنك قمت وتوضأت. التصوير يكون بالكاميرا مباشرة.",
    prayerStepTitle: "المصلاة / سجادة الصلاة",
    prayerStepDesc: "صوّر مكان صلاتك أو سجادة الصلاة. هذا يثبت أنك ذهبت لمكان الصلاة ومستعد للصلاة.",
    faceStepTitle: "وجهك وعيناك مفتوحتان",
    faceStepDesc: "التقط سيلفي لوجهك وعيناك مفتوحتان بشكل واضح. يستخدم ذكاء اصطناعي للتأكد أنك لست نائماً وعيناك مفتوحتان.",
    step1: "الخطوة 1",
    step2: "الخطوة 2",
    step3: "الخطوة 3",
    directOnly: "صوّر مباشرة بالكاميرا",
    downloadSectionTitle: "ثبّت المنبه على هاتفك",
    downloadSectionInstalledTitle: "المنبه مثبت ويعمل!",
    downloadSectionSub: "بضغطة واحدة يصبح تطبيق",
    downloadSectionInstalledSub: "يعمل حتى بدون إنترنت",
    downloadSectionDesc: "للرنين والتطبيق مغلق أو الهاتف صامت ثبّت تطبيق أندرويد (APK). أما تثبيت المتصفح فيعمل بدون إنترنت ما دام التطبيق مفتوحاً.",
    downloadSectionInstalledDesc: "المنبه الآن على هاتفك. في نسخة المتصفح أبقِ التطبيق مفتوحاً ليلاً، وتطبيق أندرويد (APK) يرنّ حتى لو أُغلق.",
    installNowBtn: "ثبّت الآن على هاتفك",
    installedBtn: "مثبت على الهاتف ✓",
    manageAlarm: "إدارة المنبه",
    installOptions: "خيارات التثبيت",
    lightOnly: "تطبيق خفيف",
    veryLight: "بلا إعلانات ولا حسابات",
    offline: "بدون إنترنت",
    worksOffline: "يعمل offline",
    evenClosed: "أندرويد",
    alwaysNotify: "يرنّ وهو مغلق",
    scanToDownload: "امسح للتحميل",
    openAppBtn: "افتح التطبيق إن كان مثبتاً",
    permTitle: "أذونات المنبه",
    permRecheck: "إعادة الفحص",
    permRequired: "مطلوب",
    permGrant: "سماح",
    permOpenSettings: "الإعدادات",
    permNote: "أنت من يمنح هذه الأذونات للبرنامج. المنبه لا يُفعَّل إلا بعد منح الأذونات المطلوبة حتى يوقظك الفجر بالقوة.",
    perm_notifications: "الإشعارات",
    perm_notificationsDesc: "لرنين المنبه حتى لو كان التطبيق مغلقاً",
    perm_camera: "الكاميرا",
    perm_cameraDesc: "للتحقق البصري: الصنبور والمصلاة والوجه",
    perm_exactAlarm: "المنبه الدقيق",
    perm_exactAlarmDesc: "للرنين في الموعد المضبوط تماماً (في التطبيق فقط)",
    perm_battery: "تجاهل تحسين البطارية",
    perm_batteryDesc: "حتى لا يقتل النظام المنبه أثناء نومك (في التطبيق فقط)",
    perm_dnd: "تجاوز عدم الإزعاج",
    perm_dndDesc: "للرنين بأقصى صوت حتى في الوضع الصامت (مستحسن)",
    guardTitle: "🛡 الحارس الأصلي يعمل - المنبه لا يموت",
    guardTitleOff: "🛡 الحارس متوقف - اضبط المنبه ليبدأ",
    guardPinned: "📌 إشعار مثبت في شريط الإشعارات (يعود إن مسحته)",
    guardPinnedOff: "📌 الإشعار المثبت غير مفعّل الآن",
    guardSystemAlarm: "⏰ موعد مسجّل داخل نظام أندرويد (AlarmManager)",
    guardNoSystemAlarm: "⏰ لا يوجد موعد مسجّل في النظام - اضغط «اضبط المنبه» مرة أخرى",
    guardWorksClosed: "يعمل حتى بعد إغلاق التطبيق أو سحبه من التطبيقات الأخيرة أو إعادة تشغيل الهاتف 🔋",
    guardTest: "🔬 اختبر الرنين الحقيقي بعد 20 ثانية",
    guardTesting: "⏳ هاتفك سيقرع فعلاً خلال 20 ثانية - نفس مسار الفجر",
    guardOldApk: "النسخة المثبتة قديمة ولا تحتوي المحرك الأصلي الجديد - حمّل آخر APK وثبّته ليعمل المنبه بعد الإغلاق",
    guardPermsTitle: "أذونات القوة الكاملة",
    guardPermExact: "منبه دقيق",
    guardPermBattery: "بطارية",
    guardPermNotifications: "إشعارات",
    guardPermFullScreen: "شاشة كاملة",
    guardRingingNow: "🚨 المحرك الأصلي يرنّ الآن - لن يتوقف إلا بالتصوير",
    permWizardTitle: "امنح الأذونات أولاً 🔐",
    permWizardDesc: "حتى يوقظك الفجر بالقوة، امنح البرنامج هذه الأذونات. أنت المتحكم - يمكنك سحبها من إعدادات الهاتف في أي وقت.",
    permWizardLater: "لاحقاً",
    permWizardActivate: "تم - فعّل المنبه",
    footerMade: "يثبت كتطبيق أصلي - يعمل بدون إنترنت",
    footerRights: "© 2026 هتصلي يعني هتصلي",
    footerWorld: "صُنع للمسلمين حول العالم",
    footerInstalled: "مثبت على هاتفك",
    footerPhones: "مثبت على أكثر من 2000 هاتف",
    downloadModalTitle: "ثبّت هتصلي على هاتفك",
    downloadModalDesc: "سيصبح منبه الفجر تطبيق أصلي يوقظك",
    installingTitle: "جاري التثبيت...",
    installingDesc: "يثبت المنبه كتطبيق أصلي على هاتفك",
    successTitle: "تم التثبيت بنجاح! 🎉",
    successDesc1: "منبه هتصلي الآن مثبت على هاتفك كتطبيق أصلي",
    successDesc2: "سيوقظك الساعة",
    findIcon: "ابحث عن أيقونة هتصلي",
    onHomeScreen: "على الشاشة الرئيسية لهاتفك",
    worksWithoutNet: "يعمل بدون إنترنت",
    alarmWorksOffline: "المنبه يعمل بدون إنترنت",
    notifyEvenClosed: "تطبيق أندرويد",
    notifyDesc: "يرنّ حتى لو أُغلق التطبيق أو أُعيد تشغيل الهاتف",
    excellentOpen: "ممتاز - افتح التطبيق",
    installAsPWA: "ثبّت كتطبيق أصلي (PWA)",
    recommended: "موصى به ✓",
    downloadAPK: "تحميل ملف APK",
    manualMethod: "طريقة التثبيت اليدوي:",
    android: "أندرويد",
    androidDesc: 'القائمة ⋮ ثم "تثبيت التطبيق" أو "Add to Home Screen"',
    iphone: "آيفون",
    iphoneDesc: 'زر المشاركة ⎙ ثم "إضافة إلى الشاشة الرئيسية"',
    safe: "بلا حسابات ولا إعلانات — صور التحقق تُفحص على جهازك، وعند الاتصال بالإنترنت وتوفر مفتاح Groq تُرسل للتحليل السحابي",
    installingProgress: "جاري تثبيت المنبه على هاتفك...",
    willAppearSoon: "سيظهر كتطبيق أصلي على الشاشة الرئيسية خلال ثوان",
    alarmDaysTitle: "أيام التكرار 📅",
    alarmDaysDesc: "اختر الأيام التي تريد أن يعمل فيها المنبه",
    selectDays: "اختر الأيام",
    daysCount: "عدد الأيام",
    durationTitle: "مدة عمل المنبه ⏳",
    durationDesc: "اختر كم يوم سيظل المنبه يعمل",
    forever: "دائم ♾️",
    days7: "7 أيام",
    days14: "14 يوم",
    days30: "30 يوم",
    customDays: "مخصص",
    daysLabel: "يوم",
    daysLabelPlural: "أيام",
    alarmWillWorkFor: "سيعمل المنبه لمدة",
    alarmPersistentTitle: "لا يتوقف إلا بالتصوير 🔒",
    alarmPersistentDesc: "على أندرويد يرنّ حتى بعد إغلاق التطبيق. في المتصفح أبقِ الصفحة مفتوحة.",
    cannotClose: "بالتصوير فقط",
    hardToCloseTitle: "لا يوجد زر إيقاف 🔒",
    hardToCloseDesc: "يتوقف فقط بعد تصوير صنبور المياه والمصلاة ووجهك",
    notificationWillReturn: "إن مسحت الإشعار يعود",
    snoozeLimited: "غفوة واحدة فقط (٥ دقائق)",
    snoozeUsed: "تم استخدام الغفوة - لن يتوقف الآن!",
    holdToSnooze: "اضغط مطولاً 3 ثواني للغفوة",
    days: {
      sat: "السبت",
      sun: "الأحد",
      mon: "الاثنين",
      tue: "الثلاثاء",
      wed: "الأربعاء",
      thu: "الخميس",
      fri: "الجمعة",
    },
    daysShort: {
      sat: "س",
      sun: "ح",
      mon: "ن",
      tue: "ث",
      wed: "ر",
      thu: "خ",
      fri: "ج",
    },
    everyday: "كل يوم",
    weekdays: "أيام العمل",
    weekend: "عطلة نهاية الأسبوع",
    alarmWorksAfterClose: "يعمل حتى بعد إغلاق التطبيق والهاتف",
    alarmWorksAfterCloseDesc: "المنبه محفوظ في النظام وسيعمل حتى لو أغلقت التطبيق أو حذفت الإشعار أو أعدت تشغيل الهاتف",
    persistentAlarm: "منبه دائم",
    appUpdated: "تم تحديث التطبيق! 🎉",
    appUpdatedDesc: "التطبيق تم تحديثه تلقائياً إلى الإصدار الجديد",
    appUpdatedDetail: "وصل الإصدار الجديد",
    refreshNow: "تحديث الآن",
    updating: "جاري التحديث...",
    newVersion: "إصدار جديد",
    autoUpdate: "تحديث تلقائي",
    autoUpdateDesc: "التحديثات تصل لجميع المستخدمين تلقائياً",
    maleVoiceImproved: "صوت رجل 👨",
    maleVoiceImprovedDesc: "يناديك باسمك حتى تقوم",
    language: "اللغة",
    theme: "المظهر",
    light: "فاتح",
    dark: "داكن",
    // تحميل APK الحقيقي
    apkOptionTitle: "تحميل تطبيق الأندرويد (APK)",
    apkOptionDesc: "ملف حقيقي يُثبّت كتطبيق مستقل على هاتفك",
    apkDownloadBtn: "تحميل ملف APK الآن",
    apkDownloading: "جاري التحقق من الملف...",
    apkDownloadedTitle: "بدأ تنزيل التطبيق ⬇️",
    apkDownloadedDesc: "تابع التنزيل من شريط الإشعارات، وعند اكتماله افتح الملف وثبّته:",
    apkOpenDownloads: "افتح ملف hatsally.apk من مجلد التنزيلات",
    apkStep1Title: "افتح ملف التحميل",
    apkStep1Desc: "افتح hatsally.apk من الإشعار أو مجلد التنزيلات",
    apkStep2Title: "اسمح بالتثبيت",
    apkStep2Desc: 'إذا طلب الهاتف، اسمح بـ "التثبيت من مصادر غير معروفة"',
    apkStep3Title: "ثبّت وافتح التطبيق",
    apkStep3Desc: "اضغط تثبيت ثم افتح هتصلي واضبط منبهك 🕌",
    apkVersion: "الإصدار",
    apkSize: "الحجم",
    apkPreparing: "جاري تجهيز ملف APK على الخادم... حاول بعد دقائق",
    apkBuildStatus: "يُبنى تلقائياً مع كل تحديث جديد",
    apkError: "تعذّر تحميل الملف - تحقق من الإنترنت وحاول مجدداً",
    apkRetry: "إعادة المحاولة",
    apkReleaseLink: "تحميل من GitHub مباشرة",
    orDivider: "أو",
    pwaOptionTitle: "تثبيت سريع من المتصفح",
    pwaOptionDesc: "بدون تحميل ملفات - يعمل على كل الأجهزة",
    nativeRunningTitle: "يعمل داخل التطبيق الأصلي ✓",
    nativeRunningDesc: "أنت تستخدم نسخة APK - المنبه والصوت يعملان بقدرات الهاتف الكاملة",
    // نتائج التحقق البصري الحقيقي
    msgTapOk: "صنبور مياه حقيقي ✓",
    msgTapFail: "لا يبدو صنبور مياه - حاول مجدداً",
    msgMatOk: "مصلاة حقيقية ✓",
    msgMatFail: "لا تبدو مصلاة - حاول مجدداً",
    msgFaceOk: "وجه وعينان مفتوحتان ✓",
    msgFaceFail: "تعذر تأكيد الوجه - حاول مجدداً",
    msgFaceNoFace: "لا يوجد وجه - أظهر وجهك للكاميرا",
    msgFaceSmall: "الوجه بعيد - اقترب أكثر",
    msgEyesClosed: "العينان مغلقتان - افتحهما جيداً!",
    msgScreenPhoto: "يبدو أنها صورة من شاشة أو مطبوعة — صوّر الشيء الحقيقي مباشرة",
    msgExamplePhoto: "هذه هي الصورة المثال المرفقة مع التطبيق! صوّر الشيء الحقيقي بنفسك",
    msgDuplicatePhoto: "هذه الصورة استُخدمت من قبل في التحقق — صوّر صورة جديدة",
    cl_photo: "صورة واضحة",
    cl_sharp: "ثبات",
    cl_metal: "معدن",
    cl_chrome: "كروم",
    cl_shape: "شكل الصنبور",
    cl_solid: "جسم متماسك",
    cl_shine: "لمعة",
    cl_sink: "مغسلة",
    cl_symmetry: "تناظر",
    cl_colors: "ألوان سجاد",
    cl_texture: "نسيج",
    cl_border: "إطار",
    cl_pattern: "زخارف",
    cl_rich: "امتلاء",
    cl_faceFound: "وجه بشري",
    cl_faceSize: "قرب الوجه",
    cl_singleFace: "وجه واحد فقط",
    cl_eyesOpen: "عينان مفتوحتان",
    tipLight: "حسّن الإضاءة حولك",
    tipSteady: "ثبت يدك أثناء التصوير",
    tipTapCloser: "اقترب من الصنبور حتى يملأ الصورة",
    tipTapAngle: "صوّر الصنبور من الأمام مباشرة",
    tipTapLight: "أضئ الصنبور ليظهر لمعان المعدن",
    tipTapSink: "أظهر المغسلة مع الصنبور",
    tipTapOnly: "اجعل الصنبور وحده في الصورة",
    tipNotFace: "هذه صورة وجه وليست المطلوب",
    tipNotTap: "هذا صنبور وليس مصلاة",
    tipNotMat: "هذه تبدو سجادة/مصلاة وليست صنبوراً",
    tipMatCenter: "وسّط السجادة في الصورة",
    tipMatWhole: "أظهر السجادة كاملة بحدودها",
    tipMatCloser: "اقترب لتظهر الزخارف",
    tipMatColors: "تأكد من ظهور ألوان السجادة",
    tipMatFill: "املأ الصورة بالسجادة",
    tipFaceCloser: "قرّب وجهك من الكاميرا",
    tipEyesOpen: "افتح عينيك واسعاً وانظر للكاميرا",
    tipFaceRetry: "أعد التصوير بإضاءة أفضل",
    tipFaceSingle: "أظهر وجهك وحده في الصورة",
    tipScreenPhoto: "لا تصوّر الشاشات أو الصور المطبوعة — صوّر الواقع مباشرة بالكاميرا",
    tipExamplePhoto: "صوّر الشيء الحقيقي مباشرة بكاميرا التطبيق الآن",
    tipDuplicatePhoto: "كل خطوة تحتاج صورة جديدة مختلفة عن السابقة",
    attemptsLabel: "المحاولات",
    engineCloud: "تحليل سحابي بالذكاء الاصطناعي (Groq)",
    engineLocal: "تحليل على الجهاز بدون إنترنت",
    groqKeyTitle: "تحليل الصور السحابي (Groq) ☁️",
    groqKeyDesc: "عند توفر الإنترنت يحلّل نموذج رؤية على Groq صورتك (الصنبور/المصلاة/الوجه والعينان مفتوحتان) بدقة عالية ويرفض الصور الجاهزة وصور الشاشات. وبدون إنترنت ينتقل التحقق تلقائياً للمحرك على جهازك. الصق مفتاح Groq الخاص بك ليُحفظ على هذا الجهاز فقط.",
    groqKeyPlaceholder: "gsk_…الصق مفتاحك هنا",
    groqKeySave: "حفظ المفتاح على الجهاز",
    groqKeyClear: "مسح المفتاح",
    groqKeySaved: "مفتاحك محفوظ على هذا الجهاز ✓ — سيُستخدم أولاً عند توفر الإنترنت",
    groqKeyBuild: "مفتاح الخادم/البناء مفعّل ✓ — يمكنك أيضاً إضافة مفتاحك الخاص على الجهاز",
    groqKeyNone: "لا يوجد مفتاح Groq على الجهاز — بدون مفتاح خادم يعمل التحقق على الجهاز فقط (بدون إنترنت)",
    groqKeyPrivacy: "🔒 المفتاح يُحفظ على جهازك فقط ولا يُرسل إلا لطلبات Groq من هذا الجهاز",
  },
  en: {
    appName: "HatSally - You WILL Pray",
    appNameShort: "HatSally",
    appSub: "Smart Fajr Alarm",
    tagline: "The Fajr alarm that won't let you sleep in",
    taglineInstalled: "Installed on your phone - Works offline",
    taglineReady: "Installable on phone - Works offline",
    heroTitle1: "An alarm that installs",
    heroTitle2: "and won't let you sleep",
    heroDesc: "It calls you by name and gets louder until you photograph the tap, your prayer mat and your face. The Android app rings while closed, even on silent; the web version works while the page stays open.",
    duaSentence: "This app was designed to wake you up for Fajr and all prayers, please don't forget us in your prayers 🤍",
    feature1: "Installs as native app",
    feature2: "Works offline",
    feature3: "Android: rings while closed",
    featureName: "Calls you by name",
    featureEscalate: "Gradual annoying escalation",
    featureCamera: "Photo verification",
    tryNow: "Try Alarm Now",
    downloadPhone: "Download to Phone",
    installNow: "Install Alarm on Your Phone Now",
    installedBadge: "Installed ✓ works offline",
    installedShort: "Installed ✓",
    installedOnPhone: "Installed on Phone",
    readyToInstall: "Ready to install",
    installBannerTitle: "Install HatSally alarm on your phone now 📲",
    installBannerDesc: "The Android app rings even when closed or your phone is on silent",
    installBtn: "Install Now",
    howItWorks: "How it works",
    step1Title: "One-tap install",
    step1Desc: "On Android, download and install the APK, or add the site to your home screen from the browser menu",
    step1Time: "Instant install",
    step2Title: "Calls you then annoys you",
    step2Desc: "Starts with gentle call by name, after 5 min annoying alarm, after 10 min unbearable nightmare until you wake",
    step2Time: "Smart escalation",
    step3Title: "Photo verification",
    step3Desc: "Won't stop until you photograph water tap, prayer mat, and your face with eyes open to prove you're awake",
    step3Time: "Forced verification",
    demoTitle: "Set your name and install now",
    demoDesc: "Enter your name and prayer time, then set the alarm — or try a ring now",
    settings: "Alarm Settings",
    fastMode: "Fast demo mode",
    maleVoice: "Male Voice 👨",
    maleVoiceDesc: "Deep male voice - continues until verified",
    aiAnalyzing: "AI Analyzing... 🤖",
    aiCheckingWater: "Checking water tap... 🚰",
    aiCheckingPrayer: "Checking prayer mat... 🕌",
    aiCheckingFace: "Checking face & eyes... 👁️",
    aiSuccessWater: "Real water tap ✓",
    aiSuccessPrayer: "Real prayer mat ✓",
    aiSuccessFace: "Face & open eyes ✓",
    aiFailWater: "Doesn't look like water tap, try again",
    aiFailPrayer: "Doesn't look like prayer mat, try again",
    aiFailFace: "Face not detected or eyes closed",
    aiFailNoFace: "No face found",
    aiFailEyesClosed: "Eyes closed - open your eyes wide!",
    aiConfidence: "Confidence",
    cameraPermission: "Camera Permission Required 📷",
    cameraPermissionDesc: "App needs camera permission to verify you're awake",
    allowCamera: "Allow Camera",
    cameraDenied: "Camera permission denied",
    cameraDeniedDesc: "Please allow camera from browser settings",
    cameraDeniedHint: "If you denied before: allow camera in browser/app settings then retry",
    cameraBusy: "Camera busy",
    cameraBusyDesc: "Another app is using the camera - close it and retry",
    cameraMissing: "No camera found",
    cameraMissingDesc: "Could not find a camera - try uploading from gallery",
    cameraRetry: "Retry",
    nextRing: "Next ring",
    nextRingNone: "No ring scheduled - check days and duration",
    tapToOpenCamera: "Tap to open camera",
    verificationSoundOn: "🔊 Sound continues until verification complete",
    verificationProgress: "Verification in progress - sound won't stop",
    aiPowered: "AI Powered Check",
    yourName: "Your name (alarm will call you)",
    namePlaceholder: "e.g. Ahmed, Mohamed, Fatima...",
    wakeTime: "Wake up time",
    installApp: "Install Alarm on Your Phone Now",
    installing: "Installing on your phone...",
    installedSuccess: "Installed on your phone ✓",
    setOnly: "Set only",
    tryRing: "Try ringing",
    alarmSet: "Alarm set for",
    willWake: "Will wake",
    ringingNow: "Ringing now - gentle call",
    annoyingMode: "Annoying mode - alarm bell",
    nightmareMode: "Nightmare mode - unbearable!",
    ringingSince: "Ringing since",
    wokeUp: "I'm awake ✓",
    snooze: "Snooze",
    sec: "s",
    min: "m",
    hello: "Hello",
    heroFajr: "Fajr hero",
    nextAlarm: "Next alarm",
    faucet: "Tap",
    prayerMat: "Prayer Mat",
    face: "Face",
    installStatus: "Install status",
    notInstalled: "Not installed",
    installOnPhone: "Install Alarm on Phone",
    set: "Set",
    setYourTime: "Installed ✓ Set your time",
    installFirst: "Install first then set",
    wakeUpName: "Wake up",
    getUpNow: "Get up",
    wakeNow: "Wake up NOW!!",
    fajrTime: "Fajr prayer time",
    annoyingBell: "🔔 Annoying alarm bell",
    nightmare: "🚨 Unbearable nightmare",
    willNotStop: "Won't stop until you prove you're awake",
    proveWake: "Prove you're awake",
    waterTap: "Water Tap",
    waterDesc: "Photograph water tap to prove wudu",
    prayerDesc: "Photograph prayer mat",
    faceDesc: "Take photo of your face with eyes open",
    openCamera: "Open Camera",
    uploadFromGallery: "Upload from gallery",
    aimWater: "Point camera to water tap",
    aimPrayer: "Point camera to prayer mat",
    aimFace: "Look at camera with eyes wide open",
    capture: "Capture",
    cancel: "Cancel",
    confirm: "Confirm",
    retake: "Retake",
    waterDetected: "Water tap detected ✓ Good wudu",
    prayerDetected: "Prayer mat detected ✓ Come on, go to the mosque and pray",
    faceDetected: "Eyes open confirmed ✓ Morning energy!",
    done: "Done ✓",
    goToMosque: "Come on, go to the mosque and pray",
    navHome: "Home",
    navAlarm: "Alarm",
    navLearn: "Learn Islamic sciences",
    navSettings: "Settings",
    learnTitle: "Learn Islamic sciences",
    learnDesc: "The app's Islamic library plus a YouTube channel for lessons and lectures",
    youtubeChannelName: "تعلم دينك لتنجو وتسعد (Learn your deen)",
    youtubeChannelDesc: "Lessons and lectures on creed, fiqh and conduct, including Riyad as-Salihin, Jami' al-Ulum wa'l-Hikam and more — watch them on YouTube",
    youtubeWatch: "Watch the channel on YouTube",
    toneTitle: "Alarm tone 🔊",
    toneDesc: "Choose a tone from your phone or from the app, and preview it. The tone is saved for the next ring; in the Android app it maps to your phone's native sound.",
    tonePreview: "Preview",
    tonePlaying: "Playing now…",
    toneSaved: "Tone saved — it will be used at the next ring",
    updateAvailableTitle: "A new update is available 🎉",
    updateAvailableMsg: "A newer HatSally release is here — update now in one tap without losing your data or alarm settings",
    updateNowBtn: "Update now",
    updateLaterBtn: "Later",
    whatsNewTitle: "What's new in HatSally?",
    whatsNewClose: "Great — let's go",
    checkUpdatesNow: "Check for updates",
    checkingUpdate: "Checking for the latest version…",
    upToDateMsg: "You are on the latest version ✓",
    currentVersionLabel: "Your current version",
    latestVersionLabel: "Latest published version",
    updateDownloadStarted: "Update download started — follow it in the notification shade, then tap “Install update” when it finishes",
    updateInstallBtn: "Install update",
    updateInstallPermission: "Allow installs from “unknown sources” for this app in the settings that just opened, then come back and tap “Install update” again",
    updateCheckFailed: "Check failed — verify your connection and try again",
    updateSectionTitle: "App updates 🔄",
    updateSectionDesc: "The app automatically checks on open whether a newer build exists and shows you what's new before updating. Updates install over your current copy, keeping all your data and alarm settings.",
    wellDone: "Well done! You proved you're awake and made wudu",
    nowPray: "Now go pray Fajr, it's better than sleep",
    wakeTimeLabel: "Wake time",
    newAlarm: "New alarm",
    neverStops: "Won't stop until you prove you're really awake",
    neverStopsDesc: 'After tapping "I\'m awake", the app will ask you to photograph three things to ensure you got out of bed and made wudu',
    waterStepTitle: "Water Tap",
    waterStepDesc: "Photograph the bathroom tap to show you got up and made wudu, using the camera live.",
    prayerStepTitle: "Prayer Mat",
    prayerStepDesc: "Photograph your prayer place or mat. This proves you went to prayer place and ready to pray.",
    faceStepTitle: "Your face with eyes open",
    faceStepDesc: "Take selfie with eyes clearly open. Uses AI to ensure you're not sleeping and eyes are open.",
    step1: "Step 1",
    step2: "Step 2",
    step3: "Step 3",
    directOnly: "Take each photo live with the camera",
    downloadSectionTitle: "Install alarm on your phone",
    downloadSectionInstalledTitle: "Alarm installed and working!",
    downloadSectionSub: "One tap becomes native app",
    downloadSectionInstalledSub: "Works even offline",
    downloadSectionDesc: "To ring while closed or on silent, install the Android app (APK). The browser install works offline while the app stays open.",
    downloadSectionInstalledDesc: "The alarm is on your phone. With the browser version keep it open overnight; the Android app (APK) rings even when closed.",
    installNowBtn: "Install Now on Your Phone",
    installedBtn: "Installed on Phone ✓",
    manageAlarm: "Manage Alarm",
    installOptions: "Install Options",
    lightOnly: "Lightweight",
    veryLight: "No ads, no accounts",
    offline: "Offline",
    worksOffline: "Works offline",
    evenClosed: "Android",
    alwaysNotify: "Rings while closed",
    scanToDownload: "Scan to download",
    openAppBtn: "Open the app if installed",
    permTitle: "Alarm permissions",
    permRecheck: "Recheck",
    permRequired: "Required",
    permGrant: "Allow",
    permOpenSettings: "Settings",
    permNote: "You grant these permissions to the app. The alarm arms only after required permissions are granted, so Fajr wakes you up forcefully.",
    perm_notifications: "Notifications",
    perm_notificationsDesc: "To ring even when the app is closed",
    perm_camera: "Camera",
    perm_cameraDesc: "For visual verification: tap, mat and face",
    perm_exactAlarm: "Exact alarm",
    perm_exactAlarmDesc: "To ring at the exact set time (in-app only)",
    perm_battery: "Ignore battery optimization",
    perm_batteryDesc: "So the system never kills the alarm while you sleep (in-app only)",
    perm_dnd: "Override Do Not Disturb",
    perm_dndDesc: "To ring at max volume even in silent mode (recommended)",
    guardTitle: "🛡 Native guard is on - the alarm cannot die",
    guardTitleOff: "🛡 Guard is off - set your alarm to start it",
    guardPinned: "📌 Pinned notification (comes back if you swipe it away)",
    guardPinnedOff: "📌 Pinned notification is not active yet",
    guardSystemAlarm: "⏰ Alarm registered inside Android (AlarmManager)",
    guardNoSystemAlarm: "⏰ No alarm registered in the system - press \"Set alarm\" again",
    guardWorksClosed: "Works even after closing the app, swiping it away from recents, or rebooting the phone 🔋",
    guardTest: "🔬 Test the real ring in 20 seconds",
    guardTesting: "⏳ Your phone will really ring in 20 seconds - same path as Fajr",
    guardOldApk: "The installed build is old and has no native alarm engine - download the latest APK so the alarm works after closing the app",
    guardPermsTitle: "Full-power permissions",
    guardPermExact: "Exact alarm",
    guardPermBattery: "Battery",
    guardPermNotifications: "Notifications",
    guardPermFullScreen: "Full screen",
    guardRingingNow: "🚨 The native engine is ringing now - it only stops after photos",
    permWizardTitle: "Grant permissions first 🔐",
    permWizardDesc: "So Fajr wakes you up forcefully, grant the app these permissions. You're in control - revoke anytime from phone settings.",
    permWizardLater: "Later",
    permWizardActivate: "Done - arm the alarm",
    footerMade: "Installs as native app - Works offline",
    footerRights: "© 2026 HatSally",
    footerWorld: "Made for Muslims worldwide",
    footerInstalled: "Installed on your phone",
    footerPhones: "Installed on 2000+ phones",
    downloadModalTitle: "Install HatSally on your phone",
    downloadModalDesc: "Fajr alarm will become native app waking you at",
    installingTitle: "Installing...",
    installingDesc: "Installing alarm as native app on your phone",
    successTitle: "Installed Successfully! 🎉",
    successDesc1: "HatSally alarm now installed as native app",
    successDesc2: "Will wake you at",
    findIcon: "Find HatSally icon",
    onHomeScreen: "On your phone home screen",
    worksWithoutNet: "Works without internet",
    alarmWorksOffline: "The alarm works offline",
    notifyEvenClosed: "Android app",
    notifyDesc: "Rings even after closing the app or restarting the phone",
    excellentOpen: "Excellent - Open App",
    installAsPWA: "Install as Native App (PWA)",
    recommended: "Recommended ✓",
    downloadAPK: "Download APK File",
    manualMethod: "Manual install method:",
    android: "Android",
    androidDesc: 'Menu ⋮ then "Install App" or "Add to Home Screen"',
    iphone: "iPhone",
    iphoneDesc: 'Share button ⎙ then "Add to Home Screen"',
    safe: "No accounts, no ads — photos are checked on your device, and when online with a Groq key configured they are sent for cloud analysis",
    installingProgress: "Installing alarm on your phone...",
    willAppearSoon: "Will appear as native app on home screen in seconds",
    alarmDaysTitle: "Repeat Days 📅",
    alarmDaysDesc: "Choose days alarm should work",
    selectDays: "Select Days",
    daysCount: "Days Count",
    durationTitle: "Alarm Duration ⏳",
    durationDesc: "How many days alarm will work",
    forever: "Forever ♾️",
    days7: "7 days",
    days14: "14 days",
    days30: "30 days",
    customDays: "Custom",
    daysLabel: "day",
    daysLabelPlural: "days",
    alarmWillWorkFor: "Alarm will work for",
    alarmPersistentTitle: "Only photos stop it 🔒",
    alarmPersistentDesc: "On Android it rings even after the app is closed. In a browser, keep the page open.",
    cannotClose: "Photos only",
    hardToCloseTitle: "There is no off button 🔒",
    hardToCloseDesc: "It stops only after you photograph the tap, the prayer mat and your face",
    notificationWillReturn: "Swipe the notification away and it comes back",
    snoozeLimited: "One snooze only (5 min)",
    snoozeUsed: "Snooze used - won't stop now!",
    holdToSnooze: "Hold 3 seconds to snooze",
    days: {
      sat: "Saturday",
      sun: "Sunday",
      mon: "Monday",
      tue: "Tuesday",
      wed: "Wednesday",
      thu: "Thursday",
      fri: "Friday",
    },
    daysShort: {
      sat: "Sa",
      sun: "Su",
      mon: "Mo",
      tue: "Tu",
      wed: "We",
      thu: "Th",
      fri: "Fr",
    },
    everyday: "Everyday",
    weekdays: "Weekdays",
    weekend: "Weekend",
    alarmWorksAfterClose: "Works even after closing app and phone",
    alarmWorksAfterCloseDesc: "Alarm saved in system and will work even if you close app, dismiss notification, or restart phone",
    persistentAlarm: "Persistent Alarm",
    appUpdated: "App Updated! 🎉",
    appUpdatedDesc: "App automatically updated to new version",
    appUpdatedDetail: "A new version is here",
    refreshNow: "Refresh Now",
    updating: "Updating...",
    newVersion: "New version",
    autoUpdate: "Auto Update",
    autoUpdateDesc: "Updates reach all users automatically",
    maleVoiceImproved: "Male voice 👨",
    maleVoiceImprovedDesc: "Calls you by name until you get up",
    language: "Language",
    theme: "Theme",
    light: "Light",
    dark: "Dark",
    // Real APK download
    apkOptionTitle: "Download Android App (APK)",
    apkOptionDesc: "A real file installed as a standalone app on your phone",
    apkDownloadBtn: "Download APK File Now",
    apkDownloading: "Checking the file...",
    apkDownloadedTitle: "Your download has started ⬇️",
    apkDownloadedDesc: "Watch the notification bar; when it finishes, open the file to install:",
    apkOpenDownloads: "Open hatsally.apk from Downloads folder",
    apkStep1Title: "Open the downloaded file",
    apkStep1Desc: "Open hatsally.apk from notification or Downloads folder",
    apkStep2Title: "Allow installation",
    apkStep2Desc: 'If asked, allow "Install from unknown sources"',
    apkStep3Title: "Install & open the app",
    apkStep3Desc: "Tap Install then open HatSally and set your alarm 🕌",
    apkVersion: "Version",
    apkSize: "Size",
    apkPreparing: "APK is being prepared on the server... try again in minutes",
    apkBuildStatus: "Built automatically with every new update",
    apkError: "Download failed - check internet and retry",
    apkRetry: "Retry",
    apkReleaseLink: "Download directly from GitHub",
    orDivider: "or",
    pwaOptionTitle: "Quick browser install",
    pwaOptionDesc: "No file download - works on all devices",
    nativeRunningTitle: "Running inside native app ✓",
    nativeRunningDesc: "You are using the APK version - alarm & voice use full phone capabilities",
    // Real visual verification results
    msgTapOk: "Real water tap ✓",
    msgTapFail: "Not a water tap - try again",
    msgMatOk: "Real prayer mat ✓",
    msgMatFail: "Not a prayer mat - try again",
    msgFaceOk: "Face with open eyes ✓",
    msgFaceFail: "Face not confirmed - try again",
    msgFaceNoFace: "No face - show your face",
    msgFaceSmall: "Face too far - get closer",
    msgEyesClosed: "Eyes closed - open them wide!",
    msgScreenPhoto: "This looks like a photo of a screen or print — photograph the real thing directly",
    msgExamplePhoto: "This is the example photo bundled with the app! Photograph the real thing yourself",
    msgDuplicatePhoto: "This photo was already used for verification — take a new photo",
    cl_photo: "Clear photo",
    cl_sharp: "Steady",
    cl_metal: "Metal",
    cl_chrome: "Chrome",
    cl_shape: "Tap shape",
    cl_solid: "Solid body",
    cl_shine: "Shine",
    cl_sink: "Sink",
    cl_symmetry: "Symmetry",
    cl_colors: "Rug colors",
    cl_texture: "Texture",
    cl_border: "Border",
    cl_pattern: "Patterns",
    cl_rich: "Fill",
    cl_faceFound: "Human face",
    cl_faceSize: "Face close",
    cl_singleFace: "Single face",
    cl_eyesOpen: "Eyes open",
    tipLight: "Improve lighting around you",
    tipSteady: "Hold steady while capturing",
    tipTapCloser: "Get closer until tap fills the photo",
    tipTapAngle: "Photograph the tap straight from front",
    tipTapLight: "Light the tap to show metal shine",
    tipTapSink: "Show the sink with the tap",
    tipTapOnly: "Keep only the tap in the photo",
    tipNotFace: "This is a face photo, not what's needed",
    tipNotTap: "This is a tap, not a prayer mat",
    tipNotMat: "This looks like a rug/prayer mat, not a tap",
    tipMatCenter: "Center the mat in the photo",
    tipMatWhole: "Show the whole mat with its borders",
    tipMatCloser: "Get closer to show patterns",
    tipMatColors: "Make sure mat colors are visible",
    tipMatFill: "Fill the photo with the mat",
    tipFaceCloser: "Bring your face closer to camera",
    tipEyesOpen: "Open your eyes wide, look at camera",
    tipFaceRetry: "Retake with better lighting",
    tipFaceSingle: "Show only your face in the photo",
    tipScreenPhoto: "Don't photograph screens or prints — photograph reality directly with the camera",
    tipExamplePhoto: "Photograph the real thing directly with the in-app camera now",
    tipDuplicatePhoto: "Each step needs a new, different photo",
    attemptsLabel: "Attempts",
    engineCloud: "Cloud AI analysis (Groq)",
    engineLocal: "On-device analysis (offline)",
    groqKeyTitle: "Cloud image analysis (Groq) ☁️",
    groqKeyDesc: "When online, a Groq vision model analyzes your photo (tap / prayer mat / face with eyes open) accurately and rejects pre-made or screen photos. Offline, verification automatically switches to the on-device engine. Paste your own Groq key to store it on this device only.",
    groqKeyPlaceholder: "gsk_…paste your key here",
    groqKeySave: "Save key on this device",
    groqKeyClear: "Clear key",
    groqKeySaved: "Your key is saved on this device ✓ — it will be used first when online",
    groqKeyBuild: "Server/build key active ✓ — you can also add your own device key",
    groqKeyNone: "No Groq key on this device — without a server key, verification runs on-device only (offline)",
    groqKeyPrivacy: "🔒 The key is stored on this device only and is sent only in Groq requests from this device",
  },
};

const YOUTUBE_CHANNEL_URL = "https://youtube.com/channel/UCv0g_v1C6JcZALvrkDu98AQ";

/** أيقونة يوتيوب (lucide الحديثة أزالت أيقونات العلامات) */
function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s9.4 0 9.4-.6a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4L15.8 12z" />
    </svg>
  );
}

type AppTab = "home" | "alarm" | "learn" | "settings";

const ALARM_TONE_OPTIONS: { id: Exclude<AlarmToneId, "custom">; arName: string; enName: string; arDesc: string; enDesc: string }[] = [
  { id: "default", arName: "الافتراضي", enName: "Default", arDesc: "جرس هادئ لطيف", enDesc: "Gentle soft bell" },
  { id: "bells", arName: "أجراس الفجر", enName: "Fajr bells", arDesc: "أجراس عالية متتابعة", enDesc: "Bright ringing bells" },
  { id: "classic", arName: "منبه كلاسيكي", enName: "Classic alarm", arDesc: "نبضات منتظمة قوية", enDesc: "Steady strong beeps" },
  { id: "warm", arName: "نغمة دافئة", enName: "Warm tone", arDesc: "أوتار هادئة منخفضة", enDesc: "Soft low chords" },
  { id: "urgent", arName: "تنبيه قوي", enName: "Urgent alert", arDesc: "نبضات سريعة منذ البداية", enDesc: "Fast pulses from the start" },
];

export default function Page() {
  const [language, setLanguage] = useState<Language>("ar");
  const [theme, setTheme] = useState<Theme>("dark");
  const [userName, setUserName] = useState("");
  const [alarmTime, setAlarmTime] = useState("05:00");
  const [isAlarmActive, setIsAlarmActive] = useState(false);
  const [alarmStage, setAlarmStage] = useState<AlarmStage>("idle");
  const [timeSinceRinging, setTimeSinceRinging] = useState(0);
  const [fastMode, setFastMode] = useState(true);
  // null أثناء التوليد المسبق حتى لا يختلف النص بين الخادم والمتصفح
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [verificationTasks, setVerificationTasks] = useState<VerificationTask[]>([]);
  const [currentVerificationIndex, setCurrentVerificationIndex] = useState(0);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [showPermWizard, setShowPermWizard] = useState(false);
  const [showDhikr, setShowDhikr] = useState(false);
  const [reader, setReader] = useState<"quran" | "nawawi" | null>(null);
  // التطبيق مقسّم لصفحات بدل واجهة طولية واحدة
  const [activeTab, setActiveTab] = useState<AppTab>("home");
  const [alarmTone, setAlarmTone] = useState<AlarmToneId>("default");
  const [tonePreviewing, setTonePreviewing] = useState<AlarmToneId | null>(null);
  // نغمة المستخدم من هاتفه: null = لم يختر بعد
  const [customToneName, setCustomToneName] = useState<string | null>(null);
  const [customToneBusy, setCustomToneBusy] = useState(false);
  const [customToneError, setCustomToneError] = useState<ToneError | null>(null);
  const tonePreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeReader = useCallback(() => setReader(null), []);
  const [permChecking, setPermChecking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<{ valid: boolean; confidence: number; message: string; checks: VisionCheck[]; tips: string[]; engine?: VerifyEngine } | null>(null);
  // مفتاح Groq الخاص بالمستخدم على جهازه (الإعدادات) — فارغ = مفتاح الخادم/البناء أو المحلي فقط
  const [groqKeyInput, setGroqKeyInput] = useState("");
  const [groqKeyStatus, setGroqKeyStatus] = useState<"device" | "build" | "none">("none");
  useEffect(() => {
    const deviceKey = getDeviceGroqKey();
    if (deviceKey) {
      setGroqKeyInput(deviceKey);
      setGroqKeyStatus("device");
    } else {
      setGroqKeyStatus(hasBuildGroqKey() ? "build" : "none");
    }
  }, []);
  const handleSaveGroqKey = () => {
    const key = groqKeyInput.trim();
    saveDeviceGroqKey(key || null);
    setGroqKeyInput(key);
    setGroqKeyStatus(key ? "device" : hasBuildGroqKey() ? "build" : "none");
  };
  const [cameraPermissionError, setCameraPermissionError] = useState(false);
  const [cameraErrorCode, setCameraErrorCode] = useState("");
  const [cameraStreamActive, setCameraStreamActive] = useState(false);

  // New: Days and Duration + Hard to close
  const [selectedDays, setSelectedDays] = useState<number[]>([0,1,2,3,4,5,6]); // 0=Sun ... 6=Sat
  const [durationDays, setDurationDays] = useState<number | 'forever'>('forever'); // forever or 7/14/30
  const [customDuration, setCustomDuration] = useState<number>(30);
  const [alarmStartDate, setAlarmStartDate] = useState<string | null>(null);
  const [snoozeCount, setSnoozeCount] = useState(0);
  const [snoozeUntil, setSnoozeUntil] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  /** بداية الرنين الحالي، وأول رنين لهذا الموعد (للتصعيد وحفظ الجلسة) */
  const ringStartRef = useRef(0);
  const firstRingRef = useRef(0);
  const sirenRef = useRef<Siren | null>(null);
  const siren = useCallback(() => (sirenRef.current ??= new Siren()), []);
  // لا نحفظ الجلسة أو الإعدادات قبل قراءة المحفوظ منها
  const [hydrated, setHydrated] = useState(false);
  // معلومات الجهاز تُقرأ بعد التحميل (قراءتها أثناء العرض كانت تسبب خطأ Hydration)
  const [device, setDevice] = useState({ android: false, ios: false, pageUrl: "" });

  // PWA Install states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installStep, setInstallStep] = useState<"idle" | "installing" | "success">("idle");
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default");
  // Auto-update states - v5
  const [showUpdateBanner, setShowUpdateBanner] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{ version: string; message: string } | null>(null);
  const [justUpdated, setJustUpdated] = useState(false);
  const [appVersion] = useState(APP_VERSION);
  // نظام التحديثات: رسالة ما الجديد + فحص النسخة البعيدة + تنفيذ التحديث
  const [whatsNewNotes, setWhatsNewNotes] = useState<ReleaseNote[]>([]);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [remoteUpdate, setRemoteUpdate] = useState<RemoteUpdate | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateAction, setUpdateAction] = useState<"idle" | "downloading" | "downloaded">("idle");

  // Native APK + real APK download states
  const [isNativeApp, setIsNativeApp] = useState(false);
  // حالة المحرك الأصلي (الحارس + الإشعار المثبت + الموعد المسجل في النظام)
  const [nativeState, setNativeState] = useState<NativeAlarmState | null>(null);
  const [nativeEngineOk, setNativeEngineOk] = useState<boolean | null>(null);
  const [nativeHydrated, setNativeHydrated] = useState(false);
  const [guardTesting, setGuardTesting] = useState(false);
  const [apkInfo, setApkInfo] = useState<ApkInfo | null>(null);
  const [apkDownloading, setApkDownloading] = useState(false);
  const [apkDownloaded, setApkDownloaded] = useState(false);
  const [apkError, setApkError] = useState<string | null>(null);
  const alarmStageRef = useRef<AlarmStage>("idle");
  // قفل يمنع الرنين المزدوج: محرك الويب + المحرك الأصلي + مستمع التنبيه
  // قد يكتشفون الموعد في نفس اللحظة (صوت ونداء مضاعف = كارثة 😅)
  const ringLockRef = useRef(false);
  /** وقت آخر إنهاء/غفوة: لتجاهل قراءة رنين قديمة من المحرك الأصلي */
  const completedAtRef = useRef(0);
  const snoozedAtRef = useRef(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const t = translations[language];
  // ترجمة ديناميكية لمفاتيح الفحوصات والنصائح القادمة من محرك التحقق
  const tr = (key: string): string => ((t as unknown as Record<string, string>)[key] || key);
  const isDark = theme === "dark";
  const isRTL = language === "ar";

  /** التنقل بين صفحات التطبيق: يبدّل الصفحة ويصعد للأعلى ويحفظ موضعك */
  const goToTab = (tab: AppTab) => {
    setActiveTab(tab);
    try { localStorage.setItem("hatsally-tab", tab); } catch {}
    if (typeof window !== "undefined") requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  };
  const appTabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: t.navHome, icon: <Home className="w-4 h-4" /> },
    { id: "alarm", label: t.navAlarm, icon: <AlarmClock className="w-4 h-4" /> },
    { id: "learn", label: t.navLearn, icon: <GraduationCap className="w-4 h-4" /> },
    { id: "settings", label: t.navSettings, icon: <Settings className="w-4 h-4" /> },
  ];

  // Initialize verification tasks based on language
  useEffect(() => {
    setVerificationTasks([
      {
        id: "water",
        title: t.waterTap,
        subtitle: t.waterDesc,
        icon: <Droplets className="w-6 h-6" />,
        completed: false,
        image: null,
      },
      {
        id: "prayer",
        title: t.prayerMat,
        subtitle: t.prayerDesc,
        icon: <div className="text-xl">🕌</div>,
        completed: false,
        image: null,
      },
      {
        id: "face",
        title: language === "ar" ? "وجهك وعيناك مفتوحتان" : "Your face with eyes open",
        subtitle: t.faceDesc,
        icon: <Eye className="w-6 h-6" />,
        completed: false,
        image: null,
      },
    ]);
  }, [language, t.waterTap, t.waterDesc, t.prayerMat, t.prayerDesc, t.faceDesc]);

  // Preload male voices for alarm - v5 improved
  useEffect(() => {
    if ("speechSynthesis" in window) {
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const arVoices = voices.filter(v => v.lang.toLowerCase().includes("ar"));
          const enVoices = voices.filter(v => v.lang.toLowerCase().includes("en"));
          console.log(`🎙️ [Male Voice v5] Available voices: ${voices.length}, Arabic: ${arVoices.length}, English: ${enVoices.length}`);
          console.log("Arabic voices:", arVoices.map(v => `${v.name} (${v.lang}) - ${v.name.toLowerCase().includes('female') ? 'FEMALE' : 'MALE?'}`));
          console.log("English voices:", enVoices.slice(0,10).map(v => `${v.name} (${v.lang})`));
          // Try to find best male voice
          const testAr = voices.filter(v => v.lang.toLowerCase().includes("ar"));
          const maleCandidates = testAr.filter(v => {
            const n = v.name.toLowerCase();
            return !n.includes("female") && !n.includes("sara") && !n.includes("laila");
          });
          console.log(`🎙️ [Male Voice v5] Male Arabic candidates:`, maleCandidates.map(v => v.name));
          if (maleCandidates.length > 0) {
            console.log(`✅ Best male voice selected: ${maleCandidates[0].name}`);
          }
        }
      };
      loadVoices();
      // Voices may load async
      window.speechSynthesis.onvoiceschanged = loadVoices;
      // Force load
      window.speechSynthesis.getVoices();
      // Retry after 500ms
      setTimeout(loadVoices, 500);
      setTimeout(loadVoices, 1500);
    }
  }, []);

  // PWA & Theme & Language init
  useEffect(() => {
    const savedLang = localStorage.getItem("hatsally-lang") as Language;
    const savedTheme = localStorage.getItem("hatsally-theme") as Theme;
    const savedName = localStorage.getItem("hatsally-user-name");
    const savedTime = localStorage.getItem("hatsally-alarm-time");
    const savedDays = localStorage.getItem("hatsally-alarm-days");
    const savedDuration = localStorage.getItem("hatsally-alarm-duration");
    const savedStartDate = localStorage.getItem("hatsally-alarm-start-date");
    const savedActive = localStorage.getItem("hatsally-alarm-active");
    const savedTone = localStorage.getItem("hatsally-alarm-tone");
    if (isAlarmToneId(savedTone)) { setAlarmTone(savedTone); siren().setTone(savedTone); }
    const savedTab = localStorage.getItem("hatsally-tab") as AppTab | null;
    if (savedTab === "alarm" || savedTab === "learn" || savedTab === "settings" || savedTab === "home") setActiveTab(savedTab);
    
    if (savedLang) setLanguage(savedLang);
    if (savedTheme) setTheme(savedTheme);
    else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      setTheme("light");
    }
    if (savedName) setUserName(savedName);
    if (savedTime) setAlarmTime(savedTime);
    if (savedDays) {
      try { setSelectedDays(JSON.parse(savedDays)); } catch {}
    }
    if (savedDuration) {
      if (savedDuration === 'forever') setDurationDays('forever');
      else {
        const num = parseInt(savedDuration);
        if (!isNaN(num)) setDurationDays(num);
      }
    }
    if (savedStartDate) setAlarmStartDate(savedStartDate);
    if (savedActive === 'true') setIsAlarmActive(true);

    // أُغلقت الصفحة أو أُعيد تحميلها أثناء المنبه؟ نكمل من حيث توقفنا
    if (!checkNativeApp()) {
      const now = Date.now();
      const saved = parseSession(localStorage.getItem(SESSION_KEY), now);
      if (saved) {
        const session = resumeSession(saved, now);
        ringStartRef.current = session.startedAt;
        firstRingRef.current = session.firstRingAt;
        ringLockRef.current = true;
        setSnoozeCount(session.snoozeCount);
        setSnoozeUntil(session.snoozeUntil);
        setCurrentVerificationIndex(session.verificationIndex);
        setAlarmStage(session.stage);
      }
    }
    setDevice({ android: isAndroidDevice(), ios: isIosDevice(), pageUrl: window.location.href.split("?")[0] });
    setHydrated(true);

    const checkStandalone = () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true;
      setIsInstalled(standalone || localStorage.getItem("hatsally-installed") === "true");
    };
    checkStandalone();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
      setShowInstallBanner(true);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setShowInstallBanner(false);
      localStorage.setItem("hatsally-installed", "true");
      setInstallStep("success");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    if ("Notification" in window) {
      setNotificationPermission(Notification.permission);
    }

    const timer = setTimeout(() => {
      if (!localStorage.getItem("hatsally-banner-dismissed") && !isInstalled) {
        setShowInstallBanner(true);
      }
    }, 3000);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- تشغيل مرة واحدة عند التحميل فقط
  }, []);

  // Native APK detection + fetch real APK info for download button
  useEffect(() => {
    alarmStageRef.current = alarmStage;
  }, [alarmStage]);

  useEffect(() => {
    // هل نعمل داخل تطبيق APK أصلي؟
    if (checkNativeApp()) {
      setIsNativeApp(true);
      setIsInstalled(true);
      setShowInstallBanner(false);
      localStorage.setItem("hatsally-installed", "true");
      localStorage.setItem("hatsally-native", "true");
      void requestNativePermissions();
      void guardBackButtonWhileRinging(
        () =>
          alarmStageRef.current === "ringing" ||
          alarmStageRef.current === "annoying" ||
          alarmStageRef.current === "extreme" ||
          alarmStageRef.current === "verification"
      );
      console.log("📱 Running inside native APK - full phone capabilities enabled");
    }
    // جلب معلومات آخر نسخة APK لزر التحميل
    void getApkInfo().then((info) => {
      if (info) {
        setApkInfo(info);
        console.log("📦 APK info:", info.available ? `${info.version} (${info.sizeLabel})` : "not built yet");
      }
    });
  }, []);

  // Auto-update system v5 - ensures all users get updates automatically
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Check for pending update from SW
    const pendingUpdate = localStorage.getItem("hatsally-update-pending");
    const lastUpdate = localStorage.getItem("hatsally-last-update");
    if (pendingUpdate === "true" && lastUpdate) {
      try {
        const info = JSON.parse(lastUpdate);
        setUpdateInfo({ version: info.version || appVersion, message: info.message || (language === "ar" ? "تم تحديث التطبيق تلقائياً" : "App updated automatically") });
        setShowUpdateBanner(true);
        // Auto hide after 8 seconds and clear flag
        setTimeout(() => {
          setShowUpdateBanner(false);
          localStorage.removeItem("hatsally-update-pending");
        }, 8000);
      } catch {}
    }

    // Check if just updated (after reload)
    const justUpdatedFlag = localStorage.getItem("hatsally-just-updated");
    const updateTime = localStorage.getItem("hatsally-update-time");
    if (justUpdatedFlag === "true" && updateTime) {
      const diff = Date.now() - parseInt(updateTime);
      if (diff < 15000) {
        setJustUpdated(true);
        setUpdateInfo({ version: appVersion, message: language === "ar" ? "تم تحديث التطبيق إلى الإصدار الجديد ✓" : "App updated to new version ✓" });
        setShowUpdateBanner(true);
        setTimeout(() => {
          setJustUpdated(false);
          setShowUpdateBanner(false);
          localStorage.removeItem("hatsally-just-updated");
          localStorage.removeItem("hatsally-update-time");
          localStorage.removeItem("hatsally-update-pending");
        }, 6000);
      } else {
        localStorage.removeItem("hatsally-just-updated");
      }
    }

    // Listen for custom events from layout.tsx script
    const handleAppUpdated = (e: any) => {
      const detail = e.detail || {};
      console.log("🎉 App updated event:", detail);
      setUpdateInfo({ version: detail.version || appVersion, message: detail.message || (language === "ar" ? "تم تحديث التطبيق تلقائياً" : "App updated automatically") });
      setShowUpdateBanner(true);
      setJustUpdated(true);
      // Vibrate to notify
      if ("vibrate" in navigator) navigator.vibrate([100, 50, 100, 50, 200]);
      setTimeout(() => {
        setShowUpdateBanner(false);
        setJustUpdated(false);
      }, 8000);
    };

    const handleAppJustUpdated = (e: any) => {
      const detail = e.detail || {};
      setUpdateInfo({ version: detail.version || appVersion, message: language === "ar" ? "تم تحديث التطبيق بنجاح! 🎉" : "App updated successfully! 🎉" });
      setShowUpdateBanner(true);
      setJustUpdated(true);
      setTimeout(() => {
        setShowUpdateBanner(false);
        setJustUpdated(false);
      }, 6000);
    };

    const handleSWUpdateFound = () => {
      console.log("🆕 SW update found - preparing auto-update for all users");
      setUpdateInfo({ version: appVersion, message: language === "ar" ? "جاري تحديث التطبيق تلقائياً..." : "Updating app automatically..." });
      setShowUpdateBanner(true);
    };

    window.addEventListener("app-updated" as any, handleAppUpdated);
    window.addEventListener("app-just-updated" as any, handleAppJustUpdated);
    window.addEventListener("sw-update-found" as any, handleSWUpdateFound);

    // Periodic check for updates every 15 minutes + on visibility
    let updateCheckInterval: any = null;
    const checkForUpdates = () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready.then(reg => {
          reg.update().then(() => {
            console.log("🔍 Auto-update check completed");
          }).catch(() => {});
        });
      }
    };

    updateCheckInterval = setInterval(checkForUpdates, 15 * 60 * 1000); // every 15 min

    const handleVisibility = () => {
      if (!document.hidden) {
        checkForUpdates();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("app-updated" as any, handleAppUpdated);
      window.removeEventListener("app-just-updated" as any, handleAppJustUpdated);
      window.removeEventListener("sw-update-found" as any, handleSWUpdateFound);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (updateCheckInterval) clearInterval(updateCheckInterval);
    };
  }, [language, appVersion]);

  /** فحص النسخة البعيدة: يعرض بنر التحديث (ويُشعِر في شريط النظام داخل APK مرة لكل نسخة) */
  const checkForRemoteUpdate = useCallback(
    async (manual = false): Promise<RemoteUpdate | null> => {
      if (manual) setUpdateChecking(true);
      try {
        try { localStorage.setItem("hatsally-last-update-check", String(Date.now())); } catch {}
        const found = await fetchRemoteUpdate(APP_VERSION, { native: isNativeApp });
        if (found) {
          setRemoteUpdate(found);
          setUpdateMsg(null);
          try {
            const dismissed = localStorage.getItem("hatsally-update-dismissed-version");
            const notifiedKey = `hatsally-update-notified-${found.version}`;
            if (isNativeApp && dismissed !== found.version && !localStorage.getItem(notifiedKey)) {
              localStorage.setItem(notifiedKey, "true");
              void notifyNative(
                language === "ar" ? "🎉 تحديث جديد من هتصلي" : "🎉 New HatSally update",
                language === "ar"
                  ? `وصل إصدار ${found.version} — افتح التطبيق للتحديث بضغطة واحدة`
                  : `Version ${found.version} is ready — open the app to update in one tap`
              );
            }
          } catch {}
          return found;
        }
        if (manual) setUpdateMsg(t.upToDateMsg);
        return null;
      } catch {
        if (manual) setUpdateMsg(t.updateCheckFailed);
        return null;
      } finally {
        if (manual) setUpdateChecking(false);
      }
    },
    [isNativeApp, language, t.upToDateMsg, t.updateCheckFailed]
  );

  // رسالة «ما الجديد»: تظهر مرة واحدة بعد أي تحديث (نسخة أحدث من آخر نسخة رآها المستخدم)
  useEffect(() => {
    if (!hydrated) return;
    try {
      const seen = localStorage.getItem("hatsally-seen-version");
      let from = seen;
      if (!seen) {
        // مستخدم قديم بلا سجل نسخ: إن كان على جهازه أي إعدادات فهو يعرف نسخة 5.5.0 كأساس
        const hasPriorData =
          localStorage.getItem("hatsally-user-name") ||
          localStorage.getItem("hatsally-alarm-active") ||
          localStorage.getItem("hatsally-installed");
        from = hasPriorData ? "5.5.0" : APP_VERSION;
        if (!hasPriorData) localStorage.setItem("hatsally-seen-version", APP_VERSION);
      }
      if (from && compareVersions(APP_VERSION, from) > 0) {
        const notes = notesNewerThan(from);
        if (notes.length) {
          setWhatsNewNotes(notes);
          const id = setTimeout(() => setShowWhatsNew(true), 1600);
          return () => clearTimeout(id);
        }
        localStorage.setItem("hatsally-seen-version", APP_VERSION);
      }
    } catch {}
  }, [hydrated]);

  // فحص النسخة البعيدة عند فتح التطبيق وعند العودة إليه (مرة كل ساعة كحد أقصى)
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const run = () => {
      if (cancelled || document.hidden) return;
      void checkForRemoteUpdate(false);
    };
    const first = setTimeout(run, isNativeApp ? 2500 : 4000);
    const onVisible = () => {
      if (document.hidden) return;
      try {
        const last = parseInt(localStorage.getItem("hatsally-last-update-check") || "0", 10);
        if (Date.now() - last < 60 * 60 * 1000) return;
      } catch {}
      run();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [hydrated, isNativeApp, checkForRemoteUpdate]);

  useEffect(() => {
    localStorage.setItem("hatsally-lang", language);
    document.documentElement.lang = language;
    document.documentElement.dir = isRTL ? "rtl" : "ltr";
  }, [language, isRTL]);

  useEffect(() => {
    localStorage.setItem("hatsally-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem("hatsally-alarm-tone", alarmTone); } catch {}
    siren().setTone(alarmTone);
  }, [alarmTone, hydrated, siren]);

  // نسخة المتصفح: استرجع نغمة المستخدم المحفوظة
  useEffect(() => {
    if (checkNativeApp()) return;
    void loadWebTone().then((tone) => {
      if (tone) {
        siren().setCustomSource(tone.blob);
        setCustomToneName(tone.name);
      } else {
        setAlarmTone((current) => (current === "custom" ? "default" : current));
      }
    });
  }, [siren]);

  // داخل APK: النغمة تُحفظ في المحرك الأصلي فور اختيارها، ولو لم يُضبط المنبه بعد
  useEffect(() => {
    if (!isNativeApp || !nativeHydrated) return;
    void AlarmPower.setTone({ tone: alarmTone }).catch((e) => console.warn("[Native] setTone failed:", e));
  }, [isNativeApp, nativeHydrated, alarmTone]);

  useEffect(() => {
    const tick = () => setCurrentTime(new Date());
    const first = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, []);

  // المتصفح لا يسمح بالصوت قبل أول تفاعل: نجهّز الصفارة عند أول لمسة
  useEffect(() => {
    const unlock = () => siren().prime();
    window.addEventListener("pointerup", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerup", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [siren]);

  useEffect(() => {
    return () => {
      sirenRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  /** إيقاف كل صوت واهتزاز (عند الغفوة أو الاكتمال) */
  const silence = useCallback(() => {
    sirenRef.current?.stop();
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    void stopNativeSpeech();
    try { navigator.vibrate?.(0); } catch {}
  }, []);

  const [verificationAttempts, setVerificationAttempts] = useState(0);
  // Improved AI Image Analysis - much more lenient for face
  // محرك التحقق الحقيقي: رؤية حاسوبية للصنبور/المصلاة + شبكة عصبية للوجه
  // messageKey يُترجم عبر قاموس اللغة الحالي
  const analyzeImageWithAI = useCallback(async (
    imageDataUrl: string,
    taskId: VerificationId,
    attempt: number
  ): Promise<{ valid: boolean; confidence: number; message: string; checks: VisionCheck[]; tips: string[]; engine: VerifyEngine }> => {
    const task = taskId as VerifyTask;
    const r = await verifyCapture(imageDataUrl, task, attempt);
    const dict = translations[language] as unknown as Record<string, string>;
    return {
      valid: r.valid,
      confidence: r.confidence,
      message: dict[r.messageKey] || r.messageKey,
      checks: r.checks,
      tips: r.tips,
      engine: r.engine,
    };
  }, [language]);

  // Helper: Get best male voice - v5 improved for real male voice
  const getBestMaleVoice = useCallback((langCode: string) => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return null;
    
    const langVoices = voices.filter(v => v.lang.toLowerCase().includes(langCode.toLowerCase()));
    const searchPool = langVoices.length > 0 ? langVoices : voices;
    
    // Tier 1: Explicit male keywords
    let male = searchPool.find(v => {
      const n = v.name.toLowerCase();
      return n.includes("male") && !n.includes("female");
    });
    if (male) return male;
    
    // Tier 2: Known male Arabic/English names - most reliable
    const maleNames = [
      // Arabic male
      "maged", "majed", "majid", "naayf", "nayef", "naif", "tarik", "tariq", "omar", "ahmed", "ahmad", "mohamed", "mohammed", "khalid", "abdullah", "youssef", "yousef",
      // English male
      "david", "mark", "alex", "daniel", "james", "john", "michael", "robert", "thomas", "william", "george", "paul", "steven", "kevin", "brian", "google uk english male", "google us english male"
    ];
    male = searchPool.find(v => {
      const n = v.name.toLowerCase();
      return maleNames.some(mn => n.includes(mn));
    });
    if (male) return male;
    
    // Tier 3: Non-female voices (filter out known female)
    const femaleKeywords = ["female", "woman", "sara", "laila", "zara", "samantha", "karen", "moira", "tessa", "veena", "fiona", "susan", "lisa", "anna", "emma", "olivia", "amelie", "alice"];
    male = searchPool.find(v => {
      const n = v.name.toLowerCase();
      return !femaleKeywords.some(fk => n.includes(fk));
    });
    if (male) return male;
    
    // Tier 4: First voice of language, or first overall
    return langVoices[0] || voices[0] || null;
  }, []);

  const speakVerification = useCallback((taskId: VerificationId, name: string) => {
    let text = "";
    if (language === "ar") {
      if (taskId === "water") text = `يا ${name} صور صنبور المياه الآن لإثبات الوضوء! هيا يا ${name}!`;
      else if (taskId === "prayer") text = `أحسنت يا ${name}! الآن صور المصلاة يا ${name}! ممتاز يا بطل!`;
      else text = `ممتاز يا ${name}! الآن صور وجهك وعيناك مفتوحتان يا ${name}! افتح عينيك جيدا يا ${name}!`;
    } else {
      if (taskId === "water") text = `${name} photograph water tap now to prove wudu! Come on ${name}!`;
      else if (taskId === "prayer") text = `Good ${name}! Now photograph prayer mat ${name}! Excellent!`;
      else text = `Excellent ${name}! Now photograph your face with eyes open ${name}! Open your eyes wide ${name}!`;
    }
    sirenRef.current?.duck();
    // داخل تطبيق APK: النطق عبر محرك الهاتف الأصلي (WebView لا يدعم speechSynthesis)
    if (isNativeApp) {
      void nativeSpeak(text, { lang: language === "ar" ? "ar-SA" : "en-US", rate: 0.92, pitch: 0.7 });
      return;
    }
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "ar" ? "ar-SA" : "en-US";
    // Force male characteristics: very low pitch, slightly slower
    utterance.rate = 0.88;
    utterance.pitch = 0.45; // Very low for male
    utterance.volume = 1;
    
    const bestMale = getBestMaleVoice(language === "ar" ? "ar" : "en");
    if (bestMale) {
      utterance.voice = bestMale;
      console.log(`🎙️ [Male Voice v5] Verification using: ${bestMale.name} (${bestMale.lang}) pitch ${utterance.pitch}`);
    }
    
    window.speechSynthesis.speak(utterance);
  }, [language, getBestMaleVoice, isNativeApp]);

  const speakWakeUp = useCallback(
    (name: string, urgent = false) => {
      const text = urgent
        ? language === "ar"
          ? `استيقظ يا ${name}! استيقظ حالاً يا ${name}! وقت الصلاة قد حان! قم يا ${name}!`
          : `Wake up ${name}! Wake up now ${name}! Prayer time is here! Get up ${name}!`
        : language === "ar"
        ? `استيقظ يا ${name}... استيقظ يا ${name}... حان وقت الفجر يا ${name}... قم للصلاة يا ${name}`
        : `Wake up ${name}... Wake up ${name}... It's Fajr time ${name}... Get up for prayer ${name}`;

      sirenRef.current?.duck();
      // داخل تطبيق APK: النطق عبر محرك الهاتف الأصلي (WebView لا يدعم speechSynthesis)
      if (isNativeApp) {
        void nativeSpeak(text, { lang: language === "ar" ? "ar-SA" : "en-US", rate: urgent ? 1.0 : 0.9, pitch: urgent ? 0.75 : 0.65 });
        return;
      }
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === "ar" ? "ar-SA" : "en-US";
      // Force MALE voice: very low pitch 0.35-0.55, slower rate
      utterance.rate = urgent ? 0.95 : 0.82;
      utterance.pitch = urgent ? 0.55 : 0.38; // Extremely low for deep male voice
      utterance.volume = 1;

      const bestMale = getBestMaleVoice(language === "ar" ? "ar" : "en");
      if (bestMale) {
        utterance.voice = bestMale;
        console.log(`🎙️ [Male Voice v5] WakeUp using: ${bestMale.name} (${bestMale.lang}) pitch ${utterance.pitch} rate ${utterance.rate} urgent ${urgent}`);
      } else {
        console.log(`🎙️ [Male Voice v5] No male voice found, using low pitch ${utterance.pitch} to force male sound`);
      }

      window.speechSynthesis.speak(utterance);
    },
    [language, getBestMaleVoice, isNativeApp]
  );

  const triggerAlarm = useCallback((opts?: { demo?: boolean; nativeOrigin?: boolean; startedAt?: number }) => {
    const demo = opts?.demo === true;
    const fromNativeEngine = opts?.nativeOrigin === true;
    // داخل APK لا تكتب React حالة fired ولا تبدأ Native من JS؛ AlarmReceiver
    // والخدمة الأصلية هما المصدر الوحيد. هذا الفرع للويب فقط.
    if (!demo && !fromNativeEngine) {
      if (ringLockRef.current) {
        console.log("🔒 ring already started - ignoring duplicate trigger");
        return;
      }
      ringLockRef.current = true;
      try { localStorage.setItem("hatsally-last-fired", getTodayKey(new Date())); } catch {}
    }
    ringStartRef.current = opts?.startedAt || Date.now();
    firstRingRef.current = ringStartRef.current;
    setIsDemo(demo);
    setSnoozeCount(0);
    setSnoozeUntil(0);
    setTimeSinceRinging(0);
    setVerificationTasks((prev) => prev.map((task) => ({ ...task, completed: false, image: null })));
    setCurrentVerificationIndex(0);
    setVerificationAttempts(0);
    setCapturedImage(null);
    setAiResult(null);
    setAlarmStage("ringing");
    // تسخين محرك كشف الوجه مبكراً حتى يكون جاهزاً عند التحقق
    warmUpVerification();
    // الصوت والاهتزاز يتبعان مرحلة المنبه (انظر «محرك الصوت» أدناه)، وداخل APK
    // يرنّ AlarmRinger بالفعل فالواجهة هنا مجرد عرض للحالة.
    if (!fromNativeEngine) void enforceRinging();
  }, []);

  // نص الرنين القادم + العد التنازلي الحي (يُعاد حسابه كل ثانية مع عدّاد currentTime)
  const renderNextRing = () => {
    if (!currentTime) return null;
    const next = computeNextRing(new Date(currentTime), { time: alarmTime, days: selectedDays, startDate: alarmStartDate, durationDays });
    if (!next) return <span className="opacity-70">{t.nextRingNone}</span>;
    const diffMs = Math.max(0, next.getTime() - currentTime.getTime());
    const h = Math.floor(diffMs / 3600000);
    const m = Math.floor((diffMs % 3600000) / 60000);
    const s = Math.floor((diffMs % 60000) / 1000);
    const weekday = next.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", { weekday: "long" });
    const hh = String(next.getHours()).padStart(2, "0");
    const mm = String(next.getMinutes()).padStart(2, "0");
    const countdown = language === "ar" ? `بعد ${h}س ${m}د ${s}ث` : `in ${h}h ${m}m ${s}s`;
    return <span>{t.nextRing}: <span className="font-bold">{weekday} {hh}:{mm}</span> <span className="font-mono">({countdown})</span></span>;
  };

  // الفحص الموحد للموعد: العدّاد الدوري + اللحاق عند الفتح/الاستئناف (الضغط على التنبيه وهو مغلق)
  // يقرأ الإعدادات المحفوظة (لا قيم الحقول أثناء الكتابة) حتى لا يرنّ
  // المنبه على وقت لم يكتمل إدخاله بعد.
  const runAlarmCheck = useCallback(() => {
    if (isNativeApp || !isAlarmActive || !canStartRing(alarmStage)) return;
    const decision = decideAlarm(new Date(), readSavedAlarm());
    if (decision.action === "ring") {
      console.log("⏰ Time reached - ringing!");
      triggerAlarm();
    } else if (decision.action === "missed") {
      // فات أكثر من المهلة: علّم اليوم حتى لا يتكرر
      try { localStorage.setItem("hatsally-last-fired", getTodayKey(new Date())); } catch {}
    } else if (decision.action === "expired") {
      setIsAlarmActive(false);
      try { localStorage.setItem("hatsally-alarm-active", "false"); } catch {}
      void cancelNativeAlarm();
    }
  }, [isNativeApp, isAlarmActive, alarmStage, triggerAlarm]);

  // فكّ قفل الرنين عندما يعود المنبه للخمول أو يكتمل التحقق
  useEffect(() => {
    if (alarmStage === "idle" || alarmStage === "completed") ringLockRef.current = false;
  }, [alarmStage]);

  // فحص كل ثانية + اللحاق بالرنين عند فتح التطبيق أو العودة إليه
  useEffect(() => {
    if (isNativeApp) return;
    const first = setTimeout(runAlarmCheck, 0);
    const interval = setInterval(runAlarmCheck, 1000);
    const onReturn = () => { if (!document.hidden) runAlarmCheck(); };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
    };
  }, [isNativeApp, runAlarmCheck]);

  // مرجع دائم لآخر نسخة من triggerAlarm (لمستمع التنبيه الأصلي)
  const triggerAlarmRef = useRef(triggerAlarm);
  triggerAlarmRef.current = triggerAlarm;

  // الضغط على تنبيه المنبه الأصلي يبدأ الرنين فوراً (التطبيق كان مغلقاً أو في الخلفية)
  useEffect(() => {
    if (!isNativeApp) return;
    let off: (() => void) | null = null;
    void onNativeAlarmTap(() => {
      // الضغط على الإشعار لا يثبت حلول الموعد؛ اقرأ حالة Android أولاً.
      void getNativeAlarmState().then((st) => {
        if (st?.ringing && canStartRing(alarmStageRef.current)) {
          triggerAlarmRef.current({ nativeOrigin: true, startedAt: st.ringStartedAt });
        }
      });
    }).then((fn) => { off = fn; });
    return () => { if (off) off(); };
  }, [isNativeApp]);

  // ==================================================================
  // المحرك الأصلي: الحارس + الإشعار المثبت + المنبه الدقيق 🛡
  // ==================================================================

  /**
   * تسليح المنبه في النظام الأصلي (وليس في الـ WebView فقط):
   * يحفظ الإعدادات في أندرويد، يجدولها بـ AlarmManager.setAlarmClock،
   * ويشغّل خدمة الحارس التي تعرض إشعاراً مثبتاً لا يمكن إزالته وتُبقى
   * المنبه يعمل حتى بعد إغلاق التطبيق أو إعادة تشغيل الهاتف.
   */
  const armNativeEngine = useCallback(
    async (opts?: { keepLastFired?: boolean; startDate?: string | null }): Promise<boolean> => {
      if (!isNativeApp) return false;
      const ok = await scheduleNativeAlarm({
        time: alarmTime,
        name: userName,
        days: selectedDays,
        lang: language,
        startDate: opts && "startDate" in opts ? opts.startDate : alarmStartDate,
        durationDays,
        keepLastFired: opts?.keepLastFired,
        tone: alarmTone,
      });
      const st = await getNativeAlarmState();
      if (st) setNativeState(st);
      return ok;
    },
    [isNativeApp, alarmTime, userName, selectedDays, language, alarmStartDate, durationDays, alarmTone]
  );

  // اكتشاف المحرك الأصلي مرة واحدة (لعرض حالة الحارس بدقة)
  useEffect(() => {
    if (!isNativeApp) return;
    void nativeEngineAvailable().then((ok) => setNativeEngineOk(ok));
  }, [isNativeApp]);

  /**
   * استطلاع حالة المحرك الأصلي كل 5 ثوانٍ + عند العودة للتطبيق.
   * هذا ما يجعل الواجهة تبدأ الرنين فوراً عندما يرنّ المحرك الأصلي
   * والتطبيق كان مغلقاً تماماً (إشعار ملء الشاشة فتحه).
   */
  useEffect(() => {
    if (!isNativeApp) return;
    let stopped = false;
    const poll = async (withSync: boolean) => {
      if (withSync) await syncNativeAlarm();
      const st = await getNativeAlarmState();
      if (stopped || !st) return;
      setNativeState(st);
      if (!nativeHydrated) {
        // داخل APK تكون SharedPreferences هي المصدر الأساسي، وReact مجرد عرض.
        setAlarmTime(st.time || "05:00");
        setUserName(st.name || "");
        setSelectedDays(st.days.split(",").map(Number).filter((d) => d >= 0 && d <= 6));
        setDurationDays(st.durationDays === -1 ? "forever" : st.durationDays);
        if (isAlarmToneId(st.tone)) setAlarmTone(st.tone);
        setCustomToneName(st.hasCustomTone ? st.customToneName || "" : null);
        setAlarmStartDate(st.startMillis > 0 ? new Date(st.startMillis).toISOString() : null);
        setIsAlarmActive(st.armed);
        setNativeHydrated(true);
      }
      const stage = alarmStageRef.current;
      const fresh = st.ringing && st.ringStartedAt > completedAtRef.current;
      if (st.snoozeUntil > Date.now() && canStartRing(stage)) {
        // غفوة أصلية ما زالت قائمة (أُعيد فتح التطبيق أثناءها)
        setSnoozeCount(1);
        setSnoozeUntil(st.snoozeUntil);
        setAlarmStage("snoozed");
      } else if (fresh && stage === "snoozed" && st.ringStartedAt > snoozedAtRef.current) {
        ringStartRef.current = st.ringStartedAt;
        setSnoozeUntil(0);
        setAlarmStage("ringing");
      } else if (fresh && canStartRing(stage)) {
        console.log("⏰ Native engine is ringing → showing the alarm screen");
        triggerAlarmRef.current({ nativeOrigin: true, startedAt: st.ringStartedAt });
      } else if (st.verificationRequired && !st.ringing && stage === "idle") {
        setAlarmStage("verification");
      }
    };
    void poll(true);
    const id = window.setInterval(() => void poll(false), 5000);
    const onReturn = () => {
      if (!document.hidden) void poll(true); // مزامنة بعد العودة من إعدادات النظام
    };
    const onNativeFire = () => void poll(true); // حدث من MainActivity عند فتح المنبه للتطبيق
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("hatsallyAlarmFire" as never, onNativeFire as never);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("hatsallyAlarmFire" as never, onNativeFire as never);
    };
  }, [isNativeApp, nativeHydrated]);

  /**
   * شفاء ذاتي: أي تغيير في الوقت/الأيام/المدة/الاسم يعيد تسليح المحرك
   * الأصلي تلقائياً (الخلل القديم كان يترك الجدولة القديمة في النظام!).
   */
  useEffect(() => {
    if (!isNativeApp || !nativeHydrated || !isAlarmActive) return;
    const id = window.setTimeout(() => {
      void (async () => {
        // Android SharedPreferences هو المصدر؛ لا تنقل lastFired من localStorage.
        await armNativeEngine({ keepLastFired: true });
      })();
    }, 900);
    return () => window.clearTimeout(id);
  }, [isNativeApp, nativeHydrated, isAlarmActive, alarmTime, selectedDays, durationDays, alarmStartDate, userName, language, armNativeEngine]);

  /** اختبار حقيقي: يرنّ الهاتف فعلاً بعد delaySeconds عبر نفس مسار الفجر */
  const handleTestNativeRing = useCallback(async () => {
    if (guardTesting) return;
    setGuardTesting(true);
    try {
      const st = await testNativeRing(20);
      if (st) setNativeState(st);
      if (!st) {
        // لا يوجد محرك أصلي (متصفح أو نسخة قديمة) → تجربة داخل الصفحة
        triggerAlarmRef.current({ demo: true });
      }
    } finally {
      window.setTimeout(() => setGuardTesting(false), 3000);
    }
  }, [guardTesting]);

  // Listen to SW messages for persistent alarm + auto-update - must be after triggerAlarm
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const handleSWMessage = (event: MessageEvent) => {
        const data = event.data;
        if (!data) return;
        if (data.type === "ALARM_TRIGGERED" || data.type === "NOTIFICATION_WAKE") {
          if (isNativeApp) return; // APK trusts AlarmReceiver only
          // لا نكرر رنين يوم رنّ بالفعل (إشعار قديم أو فحص متأخر من الـ SW)
          let lastFired: string | null = null;
          try { lastFired = localStorage.getItem("hatsally-last-fired"); } catch {}
          if (canStartRing(alarmStageRef.current) && lastFired !== getTodayKey(new Date())) triggerAlarm();
        }
        if (data.type === "NOTIFICATION_RESURRECTED") {
          sirenRef.current?.ensure();
        }
        if (data.type === "APP_UPDATED") {
          console.log("🎉 APP_UPDATED via SW message:", data.version);
          setUpdateInfo({ version: data.version || appVersion, message: data.message || (language === "ar" ? "تم تحديث التطبيق تلقائياً" : "App updated automatically") });
          setShowUpdateBanner(true);
          setJustUpdated(true);
          if ("vibrate" in navigator) navigator.vibrate([100, 50, 100, 50, 200]);
          // Auto hide after 8 sec
          setTimeout(() => {
            setShowUpdateBanner(false);
            setJustUpdated(false);
          }, 8000);
          // Store for after reload
          localStorage.setItem("hatsally-last-update", JSON.stringify({ version: data.version, timestamp: Date.now(), message: data.message }));
          localStorage.setItem("hatsally-update-pending", "true");
        }
        if (data.type === "VERSION_INFO") {
          console.log("📦 Version info:", data.version);
        }
      };
      navigator.serviceWorker.addEventListener("message", handleSWMessage);
      return () => navigator.serviceWorker.removeEventListener("message", handleSWMessage);
    }
  }, [isNativeApp, triggerAlarm, language, appVersion]);

  // منع الإغلاق السهل أثناء الرنين/الغفوة/التحقق (ليس في التجربة)
  const blocking = !isDemo && (isRingingStage(alarmStage) || alarmStage === "verification" || alarmStage === "snoozed");
  useEffect(() => {
    if (!blocking) return;
    const title = language === "ar" ? `⏰ المنبه لا يزال يعمل - ${userName}` : `⏰ Alarm still on - ${userName}`;
    const body = language === "ar" ? "لن يتوقف إلا بتصوير الصنبور والمصلاة ووجهك" : "Only the three photos stop it";
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = title;
      return e.returnValue;
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) return;
      if (isNativeApp) {
        void notifyNative(title, body);
      } else if ("Notification" in window && Notification.permission === "granted") {
        try {
          new Notification(title, { body, icon: "/icons/icon-192x192.png", requireInteraction: true, tag: "persistent-alarm" });
        } catch {}
      }
    };
    history.pushState(null, "", location.href);
    const handlePopState = () => history.pushState(null, "", location.href);
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [blocking, language, userName, isNativeApp]);

  /* ------------------------------------------------------------------ */
  /* محرك الصوت: الصوت والاهتزاز يتبعان مرحلة المنبه ولا يتوقفان وحدهما  */
  /* ------------------------------------------------------------------ */
  const soundLevel: SirenLevel | null =
    alarmStage === "ringing" ? "gentle"
    : alarmStage === "annoying" ? "annoying"
    : alarmStage === "extreme" ? "extreme"
    : alarmStage === "verification" ? "verify"
    : null;
  // داخل APK يرنّ المحرك الأصلي؛ صوت المتصفح فقط إن لم يوجد محرك أصلي
  const webSound = !isNativeApp || nativeEngineOk === false;
  const muted = isDemo && isMuted; // الكتم للتجربة فقط، لا للمنبه الحقيقي
  const currentTaskId = verificationTasks[currentVerificationIndex]?.id;

  useEffect(() => {
    if (!soundLevel || muted || !webSound) {
      sirenRef.current?.stop();
      return;
    }
    let cancelled = false;
    void siren().play(soundLevel).then((ok) => {
      if (!cancelled) setSoundBlocked(!ok);
    });
    return () => {
      cancelled = true;
    };
  }, [soundLevel, muted, webSound, siren]);

  useEffect(() => {
    const resume = () => {
      if (!document.hidden) sirenRef.current?.ensure();
    };
    document.addEventListener("visibilitychange", resume);
    return () => document.removeEventListener("visibilitychange", resume);
  }, []);

  // اهتزاز متكرر + نداء بالاسم
  useEffect(() => {
    if (!soundLevel || muted) return;
    const buzz = () => {
      try { navigator.vibrate?.(VIBRATION[soundLevel]); } catch {}
    };
    if (webSound) buzz();
    const vibrateTimer = webSound ? setInterval(buzz, 4000) : null;
    const say = () => {
      if (!userName) return;
      if (soundLevel === "verify") speakVerification(currentTaskId ?? "water", userName);
      else if (!isNativeApp) speakWakeUp(userName, soundLevel !== "gentle");
    };
    const firstSay = setTimeout(say, soundLevel === "verify" ? 600 : 1500);
    const voiceTimer = setInterval(say, soundLevel === "verify" ? 14000 : 8000);
    return () => {
      clearTimeout(firstSay);
      clearInterval(voiceTimer);
      if (vibrateTimer) clearInterval(vibrateTimer);
      try { navigator.vibrate?.(0); } catch {}
    };
  }, [soundLevel, muted, webSound, currentTaskId, userName, isNativeApp, speakWakeUp, speakVerification]);

  // عدّاد الرنين + التصعيد (محسوب من الساعة حتى لا يتأخر في الخلفية)
  useEffect(() => {
    if (!isRingingStage(alarmStage)) return;
    const tick = () => {
      const elapsed = Math.floor((Date.now() - ringStartRef.current) / 1000);
      setTimeSinceRinging(elapsed);
      const next = stageForElapsed(elapsed, isDemo && fastMode);
      if (next !== alarmStage) {
        setAlarmStage(next);
        if (!isDemo && !isNativeApp) {
          navigator.serviceWorker?.controller?.postMessage({ type: "TRIGGER_ALARM", name: userName, stage: next });
        }
      }
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [alarmStage, isDemo, fastMode, isNativeApp, userName]);

  // انتهاء الغفوة ← رنين من جديد
  useEffect(() => {
    if (alarmStage !== "snoozed") return;
    const check = () => {
      if (Date.now() < snoozeUntil) return;
      ringStartRef.current = Date.now();
      setTimeSinceRinging(0);
      setSnoozeUntil(0);
      setAlarmStage("ringing");
      if (!isNativeApp) void enforceRinging();
    };
    const id = setInterval(check, 500);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [alarmStage, snoozeUntil, isNativeApp]);

  // حفظ الجلسة: إعادة التحميل أثناء المنبه لا تُسكته
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (isDemo || isNativeApp || alarmStage === "idle" || alarmStage === "completed") {
        localStorage.removeItem(SESSION_KEY);
        return;
      }
      const session: AlarmSession = {
        stage: alarmStage,
        startedAt: ringStartRef.current,
        firstRingAt: firstRingRef.current || ringStartRef.current,
        snoozeCount,
        snoozeUntil,
        verificationIndex: currentVerificationIndex,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {}
  }, [hydrated, isDemo, isNativeApp, alarmStage, snoozeCount, snoozeUntil, currentVerificationIndex]);

  // تعديل الوقت/الأيام والمنبه مضبوط: احفظ وأبلغ الـ SW (نسخة المتصفح)
  useEffect(() => {
    if (!hydrated || isNativeApp || !isAlarmActive) return;
    const id = setTimeout(() => {
      saveAlarmSettings(userName, alarmTime, selectedDays, durationDays, alarmTone);
      navigator.serviceWorker?.controller?.postMessage({
        type: "SET_ALARM",
        time: alarmTime,
        name: userName,
        days: selectedDays,
        duration: durationDays,
        tone: alarmTone,
        startDate: alarmStartDate,
        lang: language,
        keepLastFired: true,
      });
    }, 1500);
    return () => clearTimeout(id);
  }, [hydrated, isNativeApp, isAlarmActive, userName, alarmTime, selectedDays, durationDays, alarmStartDate, language, alarmTone]);

  const handleSetAlarm = async () => {
    siren().prime(); // داخل لمسة المستخدم حتى يُسمح بالصوت وقت المنبه
    if (!userName.trim()) {
      alert(language === "ar" ? "الرجاء إدخال اسمك أولاً" : "Please enter your name first");
      return;
    }
    if (selectedDays.length === 0) {
      alert(language === "ar" ? "اختر يوماً واحداً على الأقل" : "Select at least one day");
      return;
    }
    // نفحص الأذونات، لكن لا نترك المستخدم بلا منبه أبداً:
    // يُسلَّح المنبه في النظام فوراً، ثم نعرض معالج الأذونات لإكمال القوة الكاملة.
    const crit = await checkCritical();
    const startDate = new Date().toISOString();
    saveAlarmSettings(userName, alarmTime, selectedDays, durationDays, alarmTone);
    localStorage.setItem("hatsally-alarm-start-date", startDate);
    localStorage.setItem("hatsally-alarm-active", "true");
    // تسليح جديد = يوم جديد: امسح علامة الرنين السابق حتى يرنّ اليوم لو أعيد الضبط
    try { localStorage.removeItem("hatsally-last-fired"); } catch {}
    setAlarmStartDate(startDate);
    setSnoozeCount(0);
    setIsAlarmActive(true);
    setAlarmStage("idle");
    setTimeSinceRinging(0);
    if (!isNativeApp && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: "SET_ALARM",
        time: alarmTime,
        name: userName,
        days: selectedDays,
        duration: durationDays,
        tone: alarmTone,
        startDate: startDate,
        lang: language
      });
    }
    // داخل تطبيق APK: تسليح المحرك الأصلي (منبه دقيق + حارس + إشعار مثبت)
    // يعمل حتى لو أُغلق التطبيق تماماً أو أُعيد تشغيل الهاتف
    if (isNativeApp) {
      const armedInAndroid = await armNativeEngine({ startDate });
      if (armedInAndroid) {
        void notifyNative(
          language === "ar" ? "✅ تم ضبط منبه هتصلي" : "✅ HatSally alarm set",
          language === "ar"
            ? `سيوقظك المنبه الساعة ${alarmTime} يا ${userName} - الحارس يعمل والإشعار مثبت في الشريط 🔒`
            : `Alarm will wake you at ${alarmTime}, ${userName} - guard is on with a pinned notification 🔒`
        );
      } else {
        // لا نعرض نجاحاً كاذباً: افتح الأذونات واطلب من المستخدم إصلاحها.
        setShowPermWizard(true);
        alert(
          language === "ar"
            ? "تعذّر تسجيل الموعد داخل نظام أندرويد. امنح أذونات الإشعارات والمنبه الدقيق والبطارية، ثم اضغط ضبط المنبه مرة أخرى."
            : "Android could not register this alarm. Grant notifications, exact alarm, and battery permissions, then set the alarm again."
        );
      }
    }
    // الأذونات الناقصة: افتح المعالج بعد التسليح (المنبه صار مسلحاً وينقصه بعض القوة فقط)
    if (!crit.ok) setShowPermWizard(true);
    if ("Notification" in window && isInstalled && Notification.permission === "granted") {
      try {
        new Notification(language === "ar" ? "✅ تم ضبط منبه هتصلي" : "✅ HatSally alarm set", {
          body: language === "ar" ? `سيوقظك المنبه الساعة ${alarmTime} يا ${userName} - ${selectedDays.length===7? t.everyday : selectedDays.length+' أيام'} - ${durationDays==='forever'? t.forever : durationDays+' يوم'}` : `Alarm will wake you at ${alarmTime}, ${userName}`,
          icon: "/icons/icon-192x192.png",
        });
      } catch {}
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsCameraOpen(false);
    setCameraStreamActive(false);
  };

  const handleWakeUp = () => {
    // الصوت لا يتوقف: ينتقل إلى نغمة التحقق حتى تكتمل الصور الثلاث
    if (alarmStage === "snoozed" && isNativeApp) void startNativeRinging();
    setSnoozeUntil(0);
    setAlarmStage("verification");
    setCurrentVerificationIndex(0);
    setVerificationAttempts(0);
    setCapturedImage(null);
    setAiResult(null);
    // فتح الكاميرا تلقائياً للمهمة الأولى (داخل ضغطة المستخدم فيُقبل طلب الصلاحية)
    void openCamera(verificationTasks[0]?.id);
  };

  const handleSnooze = () => {
    if (snoozeCount >= MAX_SNOOZES) return;
    const duration = snoozeDurationMs(isDemo && fastMode);
    silence();
    snoozedAtRef.current = Date.now();
    setSnoozeCount((count) => count + 1);
    setSnoozeUntil(Date.now() + duration);
    setAlarmStage("snoozed");
    // المحرك الأصلي هو من يعيد الرنين حتى لو أُغلق التطبيق
    if (isNativeApp) void snoozeNativeAlarm(Math.round(duration / 1000));
  };

  // تنزيل مباشر من نفس الموقع: لا فتح GitHub ولا تحويل المستخدم لصفحة أخرى.
  const handleDownloadAPK = async () => {
    if (isNativeApp) return;
    // النافذة أولاً: فيها حالة التنزيل وخطوات التثبيت (وتعليمات آيفون)
    setShowDownloadModal(true);
    if (isIosDevice()) return;
    setApkError(null);
    setApkDownloaded(false);
    setApkDownloading(true);
    try {
      const res = await fetch("/downloads/hatsally.apk", { method: "HEAD", cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const link = document.createElement("a");
      link.href = "/downloads/hatsally.apk";
      link.download = "hatsally.apk";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setApkDownloaded(true); // «بدأ التنزيل» — المتصفح لا يخبرنا بانتهائه
    } catch (error) {
      console.error("Direct APK download failed", error);
      setApkError(t.apkError);
    } finally {
      setApkDownloading(false);
    }
  };

  const closeDownloadModal = () => {
    setShowDownloadModal(false);
    setApkDownloaded(false);
    setApkError(null);
  };

  const handleInstallApp = async () => {
    if (!userName.trim()) {
      alert(language === "ar" ? "الرجاء إدخال اسمك أولاً قبل التثبيت" : "Please enter your name before installing");
      goToTab("alarm");
      return;
    }
    setInstallStep("installing");
    try {
      localStorage.setItem("hatsally-user-name", userName);
      localStorage.setItem("hatsally-alarm-time", alarmTime);
      // لا نضع installed true إلا بعد نجاح التثبيت الفعلي
      if ("Notification" in window && Notification.permission === "default") {
        const permission = await Notification.requestPermission();
        setNotificationPermission(permission);
      }
      if (deferredPrompt) {
        // PWA install prompt الحقيقي - يثبت التطبيق كـ standalone
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log("PWA install outcome:", outcome);
        if (outcome === "accepted") {
          setIsInstalled(true);
          setIsInstallable(false);
          setShowInstallBanner(false);
          localStorage.setItem("hatsally-installed", "true");
        }
        setDeferredPrompt(null);
      } else {
        // إذا لم يتوفر prompt، نحاول تسجيل service worker ونعرض تعليمات يدوية
        // لا نكذب على المستخدم أن التطبيق مثبت - نبقيه غير مثبت حتى يثبت يدوياً
        if ("serviceWorker" in navigator && navigator.serviceWorker) {
          try { await navigator.serviceWorker.ready; } catch {}
        }
        // على iOS/Android بدون prompt، التعليمات اليدوية هي الطريقة الصحيحة
        // لا نضع isInstalled true هنا إلا إذا كان standalone فعلاً
        const isStandalone = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true;
        if (isStandalone) {
          setIsInstalled(true);
          localStorage.setItem("hatsally-installed", "true");
        }
      }
      if ("vibrate" in navigator) {
        navigator.vibrate([100, 50, 100, 50, 200]);
      }
      if (isNativeApp) {
        void notifyNative(
          language === "ar" ? "🎉 تم تثبيت هتصلي على هاتفك!" : "🎉 HatSally installed!",
          language === "ar" ? `المنبه الآن مثبت وسيوقظك الساعة ${alarmTime} يا ${userName}` : `Alarm installed and will wake you at ${alarmTime}, ${userName}`
        );
      }
      if ("Notification" in window && Notification.permission === "granted") {
        setTimeout(() => {
          try {
            new Notification(language === "ar" ? "🎉 تم تثبيت هتصلي على هاتفك!" : "🎉 HatSally installed!", {
              body: language === "ar" ? `المنبه الآن مثبت وسيوقظك الساعة ${alarmTime} يا ${userName}` : `Alarm installed and will wake you at ${alarmTime}, ${userName}`,
              icon: "/icons/icon-192x192.png",
              badge: "/icons/icon-192x192.png",
            });
          } catch {}
        }, 1000);
      }
      // إذا كان التثبيت الحقيقي تم، نعرض success
      const standaloneCheck = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true || localStorage.getItem("hatsally-installed") === "true";
      if (standaloneCheck || deferredPrompt === null) {
        // في حالة عدم وجود prompt، نعتبر التعليمات اليدوية كـ success بعد محاولة
        if (!standaloneCheck) {
          // لا نزال غير standalone، لكننا أظهرنا التعليمات
          setInstallStep("idle");
          return;
        }
      }
      setInstallStep("success");
      setShowInstallBanner(false);
      setTimeout(() => {
        setInstallStep("idle");
        setShowDownloadModal(false);
      }, 4000);
    } catch (error) {
      console.error("Install failed:", error);
      setInstallStep("idle");
      alert(language === "ar" ? "حدث خطأ أثناء التثبيت" : "Install failed, try again");
    }
  };

  // إلصاق البث بعنصر الفيديو عند ظهوره (العنصر غير موجود لحظة فتح الكاميرا - بدونه شاشة سوداء!)
  useEffect(() => {
    if (isCameraOpen && streamRef.current && videoRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraOpen]);

  const openCamera = async (taskId?: VerificationId) => {
    const currentTaskId = taskId || verificationTasks[currentVerificationIndex]?.id || "water";
    setCameraPermissionError(false);
    setCameraErrorCode("");
    setAiResult(null);
    // أوقف أي بث قديم أولاً وإلا رفض الهاتف: الكاميرا مشغولة (خصوصاً عند تبديل أمامية/خلفية)
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => { try { tr.stop(); } catch {} });
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    } catch {}
    const fail = (code: string) => {
      setCameraErrorCode(code);
      setCameraPermissionError(true);
      setCameraStreamActive(false);
    };
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        fail("unsupported");
        return;
      }
      // اختيار الكاميرا المناسبة: أمامية للوجه، خلفية للباقي
      const facingMode = currentTaskId === "face" ? "user" : "environment";
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false,
        });
      } catch (firstErr: unknown) {
        const n = (firstErr as { name?: string })?.name || "";
        // رفض الصلاحية: لا فائدة من المحاولة التلقائية - المستخدم يجب أن يسمح
        if (n === "NotAllowedError" || n === "PermissionDeniedError" || n === "SecurityError") throw firstErr;
        // خطأ قيود/جهاز: جرّب بدون شروط
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setCameraStreamActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setIsCameraOpen(true);
      setCapturedImage(null);
      // اهتزاز للتأكيد
      if ("vibrate" in navigator) navigator.vibrate(50);
    } catch (err: unknown) {
      console.error("Camera error:", err);
      const n = (err as { name?: string })?.name || "";
      if (n === "NotAllowedError" || n === "PermissionDeniedError" || n === "SecurityError") fail("denied");
      else if (n === "NotFoundError" || n === "DevicesNotFoundError" || n === "OverconstrainedError") fail("missing");
      else if (n === "NotReadableError" || n === "TrackStartError" || n === "AbortError") fail("busy");
      else fail("unknown");
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const video = videoRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      // للكاميرا الأمامية نحتاج mirror
      if (verificationTasks[currentVerificationIndex]?.id === "face") {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      setCapturedImage(dataUrl);
      // اهتزاز
      if ("vibrate" in navigator) navigator.vibrate([30, 20, 30]);
    }
  };

  // إكمال المهمة الحالية بعد نجاح التحقق فقط — لا مسار تجاوز إطلاقاً
  const completeCurrentTask = () => {
    if ("vibrate" in navigator) navigator.vibrate([50, 30, 50, 30, 100]);
    const updated = [...verificationTasks];
    updated[currentVerificationIndex].completed = true;
    updated[currentVerificationIndex].image = capturedImage;
    setVerificationTasks(updated);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    setIsCameraOpen(false);
    setCameraStreamActive(false);
    setCapturedImage(null);
    setAiResult(null);

    if (currentVerificationIndex < verificationTasks.length - 1) {
      const nextIndex = currentVerificationIndex + 1;
      setCurrentVerificationIndex(nextIndex);
      setVerificationAttempts(0);
      // النداء للخطوة الجديدة يأتي من تأثير «النداء بالاسم»
      const nextTaskId = verificationTasks[nextIndex]?.id || "prayer";
      // فتح الكاميرا تلقائياً للخطوة التالية (بالعدسة المناسبة: أمامية للوجه/خلفية للباقي)
      void openCamera(nextTaskId as VerificationId);
    } else {
      // اكتملت كل المهام - الآن فقط نوقف الصوت
      completedAtRef.current = Date.now();
      silence();
      // إرجاع مستوى الصوت وتحرير قفل الشاشة وإيقاف الرنين الأصلي
      void relaxAfterRinging();
      setAlarmStage("completed");
      if (!isDemo) {
        // يبقى المنبه مسلحاً - الفحص الدوري هو من ينهي المدد المحدودة
        setIsAlarmActive(true);
        localStorage.setItem("hatsally-alarm-active", "true");
        void armNativeEngine({ keepLastFired: true });
      }
      navigator.serviceWorker?.controller?.postMessage({ type: "ALARM_COMPLETED", name: userName });
      if (!muted) {
        const successText = language === "ar" ? `هيا اذهب للمسجد فصلي يا ${userName}! أحسنت الوضوء والاستيقاظ!` : `Come on ${userName}, go to the mosque and pray! Well done waking up and wudu!`;
        if (isNativeApp) {
          void nativeSpeak(successText, { lang: language === "ar" ? "ar-SA" : "en-US", rate: 0.92, pitch: 0.7 });
        } else if ("speechSynthesis" in window) {
          const ut = new SpeechSynthesisUtterance(successText);
          ut.lang = language === "ar" ? "ar-SA" : "en-US";
          ut.pitch = 0.42;
          ut.rate = 0.88;
          const bestMale = getBestMaleVoice(language === "ar" ? "ar" : "en");
          if (bestMale) ut.voice = bestMale;
          window.speechSynthesis.speak(ut);
        }
      }
    }
  };

  const confirmCapture = async () => {
    if (!capturedImage || aiAnalyzing) return;
    const currentTaskId = verificationTasks[currentVerificationIndex]?.id;
    if (!currentTaskId) return;

    // نتيجة سابقة ناجحة: تقدّم فقط (لا يُعاد تحليلها)
    if (aiResult?.valid) {
      completeCurrentTask();
      return;
    }
    // نتيجة سابقة فاشلة: الزر يعني إعادة التصوير — أبداً ليس «مرّر على أي حال»
    if (aiResult && !aiResult.valid) {
      setCapturedImage(null);
      setAiResult(null);
      return;
    }

    // أول ضغطة: تشغيل التحليل (سحابي Groq عند التوفر، وإلا المحرك المحلي)
    setAiAnalyzing(true);
    setAiResult(null);
    try {
      const aiCheck = await analyzeImageWithAI(capturedImage, currentTaskId, verificationAttempts);
      setAiResult(aiCheck);
      setVerificationAttempts((prev) => prev + 1);
      if (!aiCheck.valid) {
        // فشل التحليل - نعرض الفحوصات والنصائح، والمنبه يظل يرن حتى ينجح تصوير صحيح
        if ("vibrate" in navigator) navigator.vibrate([80, 40, 80]);
        return;
      }
      completeCurrentTask();
    } catch (e) {
      console.error("AI analysis error", e);
      // عند الخطأ: فشل آمن مع إمكانية إعادة المحاولة (لا تمرير تلقائي)
      setAiResult({
        valid: false,
        confidence: 10,
        message: language === "ar" ? "تعذر تحليل الصورة - أعد التصوير" : "Analysis failed - retake photo",
        checks: [],
        tips: ["tipFaceRetry"],
      });
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraPermissionError(false);
    setAiResult(null);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target?.result as string;
      setCapturedImage(dataUrl);
      // حتى الصور من المعرض تخضع لـ AI
      // لكن نترك confirmCapture يتولى التحليل
    };
    reader.readAsDataURL(file);
  };

  const resetRingState = () => {
    completedAtRef.current = Date.now();
    silence();
    void relaxAfterRinging();
    stopCamera();
    setAlarmStage("idle");
    setTimeSinceRinging(0);
    setSnoozeCount(0);
    setSnoozeUntil(0);
    setVerificationTasks((prev) => prev.map((task) => ({ ...task, completed: false, image: null })));
    setCurrentVerificationIndex(0);
    setVerificationAttempts(0);
    setAiAnalyzing(false);
    setAiResult(null);
    setCapturedImage(null);
    setCameraPermissionError(false);
  };

  const endDemo = () => {
    resetRingState();
    setIsDemo(false);
  };

  /** إغلاق شاشة النجاح — المنبه يبقى مضبوطاً لموعده القادم. */
  const dismissSuccess = () => {
    setAlarmStage("idle");
    setIsDemo(false);
  };

  /** معاينة نغمة مختارة: تُسمَع كمرحلة «لطيفة» ثم تتوقف وحدها بعد ثوانٍ */
  const stopTonePreview = () => {
    if (tonePreviewTimerRef.current) clearTimeout(tonePreviewTimerRef.current);
    if (!soundLevel) sirenRef.current?.stop();
    if (isNativeApp) void AlarmPower.stopTonePreview().catch(() => {});
    setTonePreviewing(null);
  };

  const previewTone = (id: AlarmToneId) => {
    if (soundLevel) return; // المنبه يرنّ فعلاً — لا نقاطع رنينه بمعاينة
    stopTonePreview();
    if (id === "custom" && isNativeApp) {
      // الملف محفوظ لدى المحرك الأصلي، فيعاينه بنفس مشغّل المنبه
      setTonePreviewing(id);
      void AlarmPower.previewCustomTone()
        .then(({ durationMs }) => {
          tonePreviewTimerRef.current = setTimeout(() => setTonePreviewing(null), durationMs);
        })
        .catch(() => {
          setTonePreviewing(null);
          setCustomToneError("NOT_PLAYABLE");
        });
      return;
    }
    siren().prime();
    siren().setTone(id);
    setAlarmTone(id);
    void siren().play("gentle");
    setTonePreviewing(id);
    if (tonePreviewTimerRef.current) clearTimeout(tonePreviewTimerRef.current);
    tonePreviewTimerRef.current = setTimeout(() => {
      sirenRef.current?.stop();
      setTonePreviewing(null);
    }, id === "custom" ? 10_000 : 2800);
  };

  /** حفظ نغمة جديدة. عند الفشل أو الإلغاء تبقى النغمة السابقة كما هي. */
  const saveCustomTone = async (save: () => Promise<string | null>) => {
    stopTonePreview();
    setCustomToneBusy(true);
    setCustomToneError(null);
    try {
      const name = await save();
      if (name === null) return;
      setCustomToneName(name);
      setAlarmTone("custom");
    } catch (e) {
      console.warn("custom tone failed:", e);
      setCustomToneError(toneError(e));
    } finally {
      setCustomToneBusy(false);
    }
  };

  const removeCustomTone = async () => {
    stopTonePreview();
    setCustomToneError(null);
    try {
      if (isNativeApp) await AlarmPower.removeCustomTone();
      else {
        await removeWebTone();
        siren().setCustomSource(null);
      }
      setCustomToneName(null);
      if (alarmTone === "custom") setAlarmTone("default");
    } catch (e) {
      setCustomToneError(toneError(e));
    }
  };

  const customToneProps = {
    language,
    dark: theme === "dark",
    native: isNativeApp,
    name: customToneName,
    selected: alarmTone === "custom" && customToneName !== null,
    busy: customToneBusy,
    playing: tonePreviewing === "custom",
    error: customToneError,
    onPickNative: (source: ToneSource) => void saveCustomTone(() => pickNativeTone(source)),
    onPickFile: (file: File) =>
      void saveCustomTone(async () => {
        const tone = await saveWebTone(file);
        siren().setCustomSource(tone.blob);
        return tone.name;
      }),
    onSelect: () => setAlarmTone("custom"),
    onPreview: () => (tonePreviewing === "custom" ? stopTonePreview() : previewTone("custom")),
    onRemove: () => void removeCustomTone(),
  };

  /** إغلاق رسالة ما الجديد وتثبيت النسخة المرئية */
  const closeWhatsNew = () => {
    setShowWhatsNew(false);
    try { localStorage.setItem("hatsally-seen-version", APP_VERSION); } catch {}
  };

  /** تأجيل التحديث لهذه النسخة تحديداً (يبقى زر التحديث في الإعدادات ظاهراً دائماً) */
  const dismissRemoteUpdate = () => {
    if (remoteUpdate) {
      try { localStorage.setItem("hatsally-update-dismissed-version", remoteUpdate.version); } catch {}
    }
    setRemoteUpdate(null);
    setUpdateAction("idle");
  };

  /**
   * تنفيذ التحديث بضغطة واحدة:
   *  - الويب/PWA: تحديث الـ SW وإعادة التحميل (الكود الجديد يصلك وحده)
   *  - داخل APK: تنزيل عبر DownloadManager النظام، ثم تثبيت فوق النسخة الحالية
   */
  const handleApplyUpdate = async () => {
    if (!remoteUpdate || updateAction === "downloading") return;
    if (!isNativeApp) {
      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.ready;
          await reg.update().catch(() => {});
          if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      } catch {}
      // layout يعيد التحميل عند controllerchange؛ وهذا احتياط إن لم يحدث
      setTimeout(() => window.location.reload(), 1800);
      return;
    }
    setUpdateAction("downloading");
    const started = await downloadUpdateApk(remoteUpdate.downloadUrl);
    if (started) {
      setUpdateAction("downloaded");
      return;
    }
    // نسخة APK قديمة بلا ميزة التنزيل الداخلي: افتح رابط التنزيل في المتصفح
    setUpdateAction("idle");
    try { window.open(remoteUpdate.downloadUrl, "_blank"); } catch {}
  };

  /** فتح مثبّت النظام لملف التحديث المنزّل داخل APK */
  const handleInstallUpdate = async () => {
    const r = await openUpdateInstaller();
    if (r.needsPermission) {
      alert(t.updateInstallPermission);
      setUpdateAction("downloaded");
      return;
    }
    if (!r.opened) {
      try { window.open(remoteUpdate?.downloadUrl || APK_RELEASE_URL, "_blank"); } catch {}
    }
  };

  const startDemo = () => {
    siren().prime();
    if (!userName) setUserName(language === "ar" ? "أحمد" : "Ahmed");
    triggerAlarm({ demo: true });
  };

  const handleCancelAlarm = () => {
    if (!window.confirm(language === "ar" ? "إلغاء منبه الصلاة؟ لن يرنّ حتى تضبطه من جديد." : "Turn off the prayer alarm? It won't ring until you set it again.")) return;
    resetRingState();
    setIsAlarmActive(false);
    localStorage.setItem("hatsally-alarm-active", "false");
    try { localStorage.removeItem("hatsally-last-fired"); } catch {}
    // إلغاء الجدولة + إيقاف الحارس + إزالة الإشعار المثبت
    void cancelNativeAlarm().then(() => setNativeState(null));
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_ALARM" });
  };

  const handleConfirmCapture = () => {
    void confirmCapture();
  };

  const attachVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  }, []);

  const formatTimeSince = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  // Theme classes
  const bgMain = isDark ? "bg-[#060e0d] text-white" : "bg-[#f8faf9] text-zinc-900";
  const bgSecondary = isDark ? "bg-white/[0.02]" : "bg-zinc-900/[0.02]";
  const borderColor = isDark ? "border-white/[0.06]" : "border-zinc-900/[0.06]";
  const glassClass = isDark ? "glass" : "glass bg-white/60 backdrop-blur-xl border border-zinc-900/5";
  const glassDarkClass = isDark ? "glass-dark" : "bg-white/95 backdrop-blur-xl border border-zinc-900/5 shadow-xl";
  const textMuted = isDark ? "text-white/60" : "text-zinc-600";
  const textFaint = isDark ? "text-white/40" : "text-zinc-500";
  const textFaint2 = isDark ? "text-white/30" : "text-zinc-400";

  return (
    <div className={`app-shell min-h-screen relative overflow-x-clip transition-colors duration-300 ${bgMain} ${isRTL ? "rtl" : "ltr"}`} dir={isRTL ? "rtl" : "ltr"}>
      {/* Background Effects */}
      <div className="fixed inset-0 pointer-events-none">
        <div className={`absolute top-0 ${isRTL ? "right-0 translate-x-1/2" : "left-0 -translate-x-1/2"} w-[800px] h-[800px] ${isDark ? "bg-emerald-900/20" : "bg-emerald-200/30"} rounded-full blur-[120px] -translate-y-1/2`} />
        <div className={`absolute bottom-0 ${isRTL ? "left-0 -translate-x-1/2" : "right-0 translate-x-1/2"} w-[600px] h-[600px] ${isDark ? "bg-teal-900/15" : "bg-teal-200/20"} rounded-full blur-[100px] translate-y-1/2`} />
        <div className="absolute top-1/2 left-1/2 w-[1000px] h-[1000px] bg-gradient-to-r from-emerald-950/10 to-teal-950/10 rounded-full blur-[150px] -translate-x-1/2 -translate-y-1/2" />
      </div>

      {/* خلفية شريط الحالة: المحتوى لا يظهر خلف ساعة الهاتف عند التمرير */}
      <div aria-hidden className={`status-bar-shade ${isDark ? "bg-[#060e0d]" : "bg-[#f8faf9]"}`} />

      {/* Install Banner */}
      {showInstallBanner && !isInstalled && (
        <div className="relative z-[60] bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-4 py-3 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm">{t.installBannerTitle}</p>
              <p className="text-xs opacity-90">{t.installBannerDesc}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => void handleDownloadAPK()} className="px-4 py-2 rounded-full bg-white text-emerald-700 font-bold text-xs hover:bg-white/90 transition flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              {language === "ar" ? "تحميل APK" : "Download APK"}
            </button>
            <button
              onClick={() => {
                setShowInstallBanner(false);
                localStorage.setItem("hatsally-banner-dismissed", "true");
              }}
              className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {isInstalled && (
        <div className={`relative z-50 ${isDark ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300" : "bg-emerald-50 border-emerald-200 text-emerald-700"} border-b px-4 py-2 flex items-center justify-center gap-2 text-xs`}>
          <Check className="w-4 h-4" />
          <span className="font-medium">{t.installedBadge}</span>
          <span className="w-1 h-1 bg-emerald-400 rounded-full animate-pulse" />
        </div>
      )}

      {/* بنر «تحديث جديد متوفر» — يظهر حتى يحدّث المستخدم أو يؤجله لهذه النسخة */}
      {remoteUpdate && (
        <div className="relative z-[66] bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white px-4 py-3 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-white/20 flex items-center justify-center">
              <RefreshCw className={`w-5 h-5 ${updateAction === "downloading" ? "animate-spin" : ""}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm flex flex-wrap items-center gap-2">
                {t.updateAvailableTitle}
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20">v{remoteUpdate.version}</span>
                {remoteUpdate.sizeLabel && <span className="text-[10px] opacity-80">({remoteUpdate.sizeLabel})</span>}
              </p>
              <p className="text-xs opacity-90 leading-relaxed">
                {updateAction === "downloaded" ? t.updateDownloadStarted : t.updateAvailableMsg}
              </p>
              {updateAction !== "downloaded" &&
                (() => {
                  const first = (language === "ar" ? remoteUpdate.notes[0]?.ar : remoteUpdate.notes[0]?.en)?.[0];
                  return first ? <p className="text-[11px] opacity-80 truncate">✨ {first}</p> : null;
                })()}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {updateAction === "downloaded" ? (
                <button
                  onClick={() => void handleInstallUpdate()}
                  className="px-4 py-2 rounded-full bg-white text-emerald-700 font-bold text-xs hover:bg-white/90 transition flex items-center gap-1.5 shadow-lg"
                >
                  <Check className="w-3.5 h-3.5" />
                  {t.updateInstallBtn}
                </button>
              ) : (
                <button
                  onClick={() => void handleApplyUpdate()}
                  disabled={updateAction === "downloading"}
                  className="px-4 py-2 rounded-full bg-white text-emerald-700 font-bold text-xs hover:bg-white/90 transition flex items-center gap-1.5 shadow-lg disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updateAction === "downloading" ? "animate-spin" : ""}`} />
                  {updateAction === "downloading" ? (language === "ar" ? "جارٍ التنزيل…" : "Downloading…") : t.updateNowBtn}
                </button>
              )}
              {updateAction !== "downloaded" && (
                <button
                  onClick={dismissRemoteUpdate}
                  aria-label={t.updateLaterBtn}
                  className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Auto-Update Banner v5 - Shows when app updated for all users */}
      {showUpdateBanner && updateInfo && (
        <div className="relative z-[70] bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white px-4 py-3 flex items-center justify-between shadow-xl animate-slide-down">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center animate-pulse">
              <span className="text-lg">🎉</span>
            </div>
            <div>
              <p className="font-bold text-sm flex items-center gap-2">
                {language === "ar" ? "تم تحديث التطبيق! 🔄" : "App Updated! 🔄"}
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20">v{updateInfo.version}</span>
                {justUpdated && <span className="w-2 h-2 bg-green-400 rounded-full animate-ping" />}
              </p>
              <p className="text-xs opacity-90">
                {updateInfo.message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-full bg-white text-indigo-700 font-bold text-xs hover:bg-white/90 transition flex items-center gap-1.5 shadow-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {language === "ar" ? "تحديث الآن" : "Refresh Now"}
            </button>
            <button
              onClick={() => {
                setShowUpdateBanner(false);
                setJustUpdated(false);
                localStorage.removeItem("hatsally-update-pending");
                localStorage.removeItem("hatsally-just-updated");
              }}
              className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <header className={`relative z-50 border-b ${borderColor} ${isDark ? "bg-black/20" : "bg-white/70"} backdrop-blur-xl sticky top-[env(safe-area-inset-top)]`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Moon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] min-[380px]:text-base sm:text-xl font-black tracking-tight truncate">{t.appName}</p>
              <p className={`hidden sm:block text-[11px] ${textFaint} -mt-1 tracking-widest`}>{t.appSub.toUpperCase()}</p>
            </div>
            {isInstalled && <span className="hidden md:inline-flex ml-2 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 text-[10px] font-bold">{t.installedShort}</span>}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Language Toggle */}
            <button
              onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
              className={`w-9 h-9 rounded-full ${glassClass} flex items-center justify-center hover:bg-white/10 transition font-bold text-xs`}
              title={t.language}
            >
              <Globe className="w-4 h-4" />
            </button>
            {/* Theme Toggle */}
            <button
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className={`w-9 h-9 rounded-full ${glassClass} flex items-center justify-center hover:bg-white/10 transition`}
              title={t.theme}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setIsMuted(!isMuted)}
              aria-pressed={isMuted}
              title={language === "ar" ? "كتم صوت التجربة (لا يكتم المنبه الحقيقي)" : "Mute demo sounds (never mutes the real alarm)"}
              className={`w-9 h-9 rounded-full ${glassClass} flex items-center justify-center hover:bg-white/10 transition`}>
              <Volume2 className={`w-4 h-4 ${isMuted ? "opacity-30" : ""}`} />
            </button>
            {isInstalled ? (
              <div className={`hidden md:flex items-center gap-2 px-4 py-2 rounded-full ${isDark ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-300" : "bg-emerald-100 border-emerald-200 text-emerald-700"} border text-xs font-medium`}>
                <Check className="w-4 h-4" />
                {t.installedOnPhone}
              </div>
            ) : (
              <button
                onClick={() => setShowDownloadModal(true)}
                className="hidden md:flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black font-semibold text-sm hover:bg-white/90 transition shadow-lg animate-pulse-glow"
              >
                <Download className="w-4 h-4" />
                {language === "ar" ? "ثبّت المنبه" : "Install Alarm"}
              </button>
            )}
          </div>
        </div>
        <nav aria-label={language === "ar" ? "صفحات التطبيق" : "App pages"} className={`hidden sm:block border-t ${borderColor}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex justify-center gap-1.5">
            {appTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => goToTab(tab.id)}
                aria-current={activeTab === tab.id ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-bold transition ${activeTab === tab.id ? "bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-lg shadow-emerald-500/25" : `${glassClass} ${textMuted} hover:bg-white/10`}`}
              >
                {tab.icon}
                <span className="whitespace-nowrap">{tab.label}</span>
                {tab.id === "alarm" && isAlarmActive && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {activeTab === "home" && (<>
      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-20 lg:pt-20 lg:pb-32">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-8 items-center">
          <div className="order-1 min-w-0 text-center lg:text-start">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${isDark ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300" : "bg-emerald-50 border-emerald-200 text-emerald-700"} border text-xs font-medium mb-6`}>
              <Sparkles className="w-3.5 h-3.5" />
              {isInstalled ? t.taglineInstalled : t.taglineReady}
              <span className="w-1 h-1 bg-emerald-400 rounded-full animate-pulse" />
            </div>

            <h1 className="text-[2.1rem] sm:text-[2.5rem] lg:text-[3.5rem] font-black leading-[1.15] tracking-tight mb-6">
              {t.heroTitle1}
              <br />
              <span className="bg-gradient-to-l from-emerald-500 via-teal-500 to-emerald-600 bg-clip-text text-transparent">{t.heroTitle2}</span>
            </h1>

            <p className={`text-[17px] leading-relaxed ${textMuted} mb-8 mx-auto lg:mx-0 max-w-[520px]`}>{t.heroDesc}</p>

            <div className="flex flex-wrap justify-center lg:justify-start gap-2.5 mb-10">
              {[
                { icon: <HardDrive className="w-3.5 h-3.5" />, text: t.feature1 },
                { icon: <WifiOff className="w-3.5 h-3.5" />, text: t.feature2 },
                { icon: <Bell className="w-3.5 h-3.5" />, text: t.feature3 },
              ].map((pill, i) => (
                <div key={i} className={`flex items-center gap-2 px-3.5 py-2 rounded-full ${glassClass} text-[13px] ${isDark ? "text-white/80" : "text-zinc-700"}`}>
                  <span className="text-emerald-500">{pill.icon}</span>
                  {pill.text}
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-center lg:justify-start gap-3 whitespace-nowrap">
              <button
                onClick={() => { if (isInstalled) setShowDownloadModal(true); else void handleDownloadAPK(); }}
                className="group relative flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-black font-bold text-[15px] shadow-[0_0_30px_rgba(16,185,129,0.3)] hover:shadow-[0_0_40px_rgba(16,185,129,0.5)] transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Download className="w-5 h-5" />
                {isInstalled ? t.installedSuccess : t.installNow}
                <div className="absolute inset-0 rounded-full bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>

              <button
                onClick={() => {
                  goToTab("alarm");
                }}
                className={`flex items-center justify-center gap-2 px-8 py-4 rounded-full ${glassClass} font-semibold text-[15px] hover:bg-white/10 transition`}
              >
                <Play className="w-5 h-5" />
                {t.tryNow}
              </button>

              <button
                onClick={() => setShowDhikr(true)}
                className={`flex items-center justify-center gap-2 px-6 py-4 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-black font-bold text-[15px] shadow-[0_0_30px_rgba(245,158,11,0.25)] hover:shadow-[0_0_40px_rgba(245,158,11,0.45)] transition-all hover:scale-[1.02] active:scale-[0.98]`}
              >
                <Sparkles className="w-5 h-5" />
                {language === "ar" ? "أذكار الصباح والمساء" : "Adhkar"}
              </button>
            </div>

            <figure className={`mt-10 mx-auto lg:mx-0 max-w-[520px] rounded-3xl border p-5 ${isDark ? "border-emerald-500/20 bg-emerald-500/[0.05]" : "border-emerald-200 bg-emerald-50/70"}`}>
              <blockquote className="quran text-xl leading-[2.3]" dir="rtl" lang="ar">
                ﴿{VERSES.dawnRecitation.ar}﴾
              </blockquote>
              {language === "en" && <p className={`mt-2 text-sm ${textMuted}`}>{VERSES.dawnRecitation.en}</p>}
              <figcaption className={`mt-1 text-xs ${textFaint}`}>{language === "ar" ? "الإسراء: ٧٨" : "Al-Isra 17:78"}</figcaption>
            </figure>
          </div>

          {/* Phone Mockup */}
          <div className="order-2 hidden sm:flex justify-center lg:justify-end relative">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[600px] bg-gradient-to-b from-emerald-500/20 to-teal-500/10 rounded-[3rem] blur-[60px]" />
            <div className="relative animate-float">
              <div className="relative w-[320px] h-[680px] bg-gradient-to-b from-zinc-800 to-black rounded-[3.2rem] p-[10px] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_20px_60px_rgba(0,0,0,0.6),0_0_80px_rgba(16,185,129,0.15)]">
                <div className="w-full h-full bg-[#0a1210] rounded-[2.6rem] overflow-hidden relative border border-white/10 flex flex-col">
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 w-24 h-7 bg-black rounded-full z-20 flex items-center justify-center">
                    <div className="w-16 h-1 bg-white/10 rounded-full" />
                  </div>
                  <div className="h-11 flex items-center justify-between px-7 pt-2 text-[13px] font-medium z-10 text-white">
                    <span className="font-mono">{currentTime?.toLocaleTimeString(language === "ar" ? "ar-EG" : "en-US", { hour: "2-digit", minute: "2-digit" })}</span>
                    <div className="flex items-center gap-1.5">
                      <Signal className="w-4 h-4" />
                      <Wifi className="w-4 h-4" />
                      <div className="flex items-center gap-1 border border-white/20 rounded-[5px] px-1 py-0.5">
                        <div className="w-4 h-2 bg-white rounded-[2px]" />
                        <Battery className="w-3 h-3" />
                      </div>
                    </div>
                  </div>
                  <div className="flex-1 px-5 pb-6 flex flex-col relative overflow-hidden">
                    <div className="flex items-center justify-between mt-2 mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
                          <Moon className="w-4 h-4 text-emerald-400" />
                        </div>
                        <span className="font-bold text-sm text-white">{t.appNameShort}</span>
                        {isInstalled && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500 text-black font-bold">{language === "ar" ? "مثبت" : "ON"}</span>}
                      </div>
                      <Settings className="w-5 h-5 text-white/40" />
                    </div>

                    {/* Dua Sentence under icon - REQUIRED */}
                    <div className="text-center mb-4">
                      <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-emerald-400/20 to-teal-600/20 border border-emerald-500/20 flex items-center justify-center mb-3 animate-pulse-glow">
                        <AlarmClock className="w-10 h-10 text-emerald-400" />
                      </div>
                      <h3 className="font-black text-[16px] text-white mb-1">{t.appName}</h3>
                      <p className="text-[10px] text-white/50 mb-3 px-2 leading-relaxed">{t.duaSentence}</p>
                    </div>

                    <div className="w-full space-y-2.5">
                      <div className="glass rounded-2xl p-3 flex items-center justify-between">
                        <span className="text-xs text-white/60">{language === "ar" ? "الاسم" : "Name"}</span>
                        <span className="text-sm font-bold text-white">{userName || (language === "ar" ? "أحمد" : "Ahmed")}</span>
                      </div>
                      <div className="glass rounded-2xl p-3 flex items-center justify-between">
                        <span className="text-xs text-white/60">{t.wakeTime}</span>
                        <span className="text-sm font-mono font-bold text-white">{alarmTime}</span>
                      </div>
                      <div className="glass rounded-2xl p-3 flex items-center justify-between">
                        <span className="text-xs text-white/60">{t.installStatus}</span>
                        <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center gap-1">
                          <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                          {isInstalled ? t.installedShort : t.readyToInstall}
                        </span>
                      </div>
                    </div>

                    <div className="mt-auto w-full">
                      <div className="h-12 rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 flex items-center justify-center font-bold text-black text-sm shadow-lg shadow-emerald-500/20">
                        {isAlarmActive ? `${t.set} - ${alarmTime}` : isInstalled ? t.setYourTime : t.installFirst}
                      </div>
                      {/* Dua sentence again under button for emphasis */}
                      <div className="mt-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                        <p className="text-[9px] text-emerald-200/80 leading-relaxed text-center flex items-center justify-center gap-1">
                          <Heart className="w-3 h-3 text-emerald-400" />
                          {t.duaSentence}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="h-8 flex items-center justify-center">
                    <div className="w-32 h-1 bg-white rounded-full" />
                  </div>
                </div>
                <div className="absolute -left-[3px] top-28 w-[3px] h-8 bg-zinc-700 rounded-l-md" />
                <div className="absolute -left-[3px] top-40 w-[3px] h-14 bg-zinc-700 rounded-l-md" />
                <div className="absolute -left-[3px] top-56 w-[3px] h-14 bg-zinc-700 rounded-l-md" />
                <div className="absolute -right-[3px] top-36 w-[3px] h-20 bg-zinc-700 rounded-r-md" />
              </div>

              <div className={`absolute -right-6 top-20 ${glassDarkClass} rounded-2xl px-3 py-2.5 flex items-center gap-2.5 shadow-xl animate-float`} style={{ animationDelay: "0.5s" }}>
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <HardDrive className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <p className={`text-[11px] font-bold leading-none ${isDark ? "text-white" : "text-zinc-900"}`}>{t.feature1}</p>
                  <p className={`text-[10px] ${isDark ? "text-white/50" : "text-zinc-500"} mt-1`}>{language === "ar" ? "مثل أي تطبيق أصلي" : "Like native app"}</p>
                </div>
              </div>

              <div className={`absolute -left-8 bottom-32 ${glassDarkClass} rounded-2xl px-3 py-2.5 flex items-center gap-2.5 shadow-xl animate-float`} style={{ animationDelay: "1s" }}>
                <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                  <WifiOff className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <p className={`text-[11px] font-bold leading-none ${isDark ? "text-white" : "text-zinc-900"}`}>{t.feature2}</p>
                  <p className={`text-[10px] ${isDark ? "text-white/50" : "text-zinc-500"} mt-1`}>{language === "ar" ? "المنبه لا يحتاج إنترنت" : "No internet needed"}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      </>)}

      {activeTab === "learn" && (<>
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-4">
        <div className="text-center">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${isDark ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300" : "bg-emerald-50 border-emerald-200 text-emerald-700"} border text-xs font-medium mb-4`}>
            <GraduationCap className="w-3.5 h-3.5" />
            {t.learnTitle}
          </div>
          <h2 className="text-3xl font-black tracking-tight mb-2">{t.learnTitle}</h2>
          <p className={textMuted}>{t.learnDesc}</p>
        </div>
      </section>
      {/* مكتبة: المصحف والأربعون والأذكار */}
      <section id="library" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              key: "quran",
              icon: "📖",
              title: language === "ar" ? "القرآن الكريم" : "The Holy Quran",
              text: language === "ar" ? "مصحف كامل برواية حفص مع ترجمة إنجليزية، ويعمل بدون إنترنت" : "The full Quran (Hafs) with English translation, offline",
              open: () => setReader("quran"),
              tone: isDark ? "from-emerald-500/20 to-teal-500/5 border-emerald-500/25" : "from-emerald-50 to-white border-emerald-200",
            },
            {
              key: "nawawi",
              icon: "📜",
              title: language === "ar" ? "الأربعون النووية" : "An-Nawawi's Forty",
              text: language === "ar" ? "اثنان وأربعون حديثاً جامعاً مع الترجمة" : "Forty-two essential hadiths with translation",
              open: () => setReader("nawawi"),
              tone: isDark ? "from-amber-500/20 to-orange-500/5 border-amber-500/25" : "from-amber-50 to-white border-amber-200",
            },
            {
              key: "dhikr",
              icon: "📿",
              title: language === "ar" ? "أذكار الصباح والمساء" : "Morning & evening adhkar",
              text: language === "ar" ? "مع عدّاد تسبيح يحفظ تقدّمك" : "With a tasbih counter that keeps your progress",
              open: () => setShowDhikr(true),
              tone: isDark ? "from-indigo-500/20 to-violet-500/5 border-indigo-500/25" : "from-indigo-50 to-white border-indigo-200",
            },
          ].map((item) => (
            <button key={item.key} onClick={item.open} className={`group flex items-center gap-4 rounded-3xl border bg-gradient-to-br p-5 text-start transition hover:-translate-y-0.5 sm:flex-col sm:items-start ${item.tone}`}>
              <span className="text-3xl" aria-hidden>{item.icon}</span>
              <span>
                <span className="block text-base font-black">{item.title}</span>
                <span className={`mt-1 block text-xs leading-relaxed ${textMuted}`}>{item.text}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

            {/* بطاقة قناة يوتيوب في خانة تعلم العلوم الشرعية */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <a
          href={YOUTUBE_CHANNEL_URL}
          target="_blank"
          rel="noreferrer"
          className={`group flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-3xl border p-5 transition hover:-translate-y-0.5 ${isDark ? "border-red-500/25 bg-gradient-to-br from-red-500/15 to-transparent" : "border-red-200 bg-gradient-to-br from-red-50 to-white"}`}
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-red-600 text-white shadow-lg shadow-red-500/30">
            <YoutubeIcon className="w-7 h-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-black">{t.youtubeChannelName}</span>
            <span className={`mt-1 block text-xs leading-relaxed ${textMuted}`}>{t.youtubeChannelDesc}</span>
            <span className="mt-2 flex items-center gap-1.5 text-xs font-bold text-red-500">
              {t.youtubeWatch}
              <ExternalLink className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </span>
        </a>
      </section>

      <SeasonCards language={language} dark={isDark} />
      </>)}

      {activeTab === "home" && (<>
      {/* How it works */}
      <section className={`relative z-10 border-y ${borderColor} ${bgSecondary} backdrop-blur`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                title: t.step1Title,
                desc: t.step1Desc,
                icon: <Download className="w-5 h-5" />,
                color: "from-emerald-400 to-teal-400",
                time: t.step1Time,
              },
              {
                step: "02",
                title: t.step2Title,
                desc: t.step2Desc,
                icon: <BellRing className="w-5 h-5" />,
                color: "from-amber-400 to-orange-400",
                time: t.step2Time,
              },
              {
                step: "03",
                title: t.step3Title,
                desc: t.step3Desc,
                icon: <Camera className="w-5 h-5" />,
                color: "from-red-400 to-rose-500",
                time: t.step3Time,
              },
            ].map((item, i) => (
              <div key={i} className={`group relative ${glassClass} rounded-[1.5rem] p-6 hover:bg-white/[0.06] transition`}>
                <div className="flex items-start justify-between mb-4">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.color} flex items-center justify-center text-black shadow-lg`}>{item.icon}</div>
                  <span className={`text-[11px] font-mono px-2.5 py-1 rounded-full ${isDark ? "bg-white/10 border-white/10" : "bg-zinc-900/5 border-zinc-900/10"} border`}>{item.time}</span>
                </div>
                <div className={`text-[11px] font-mono ${textFaint2} mb-2 tracking-widest`}>{item.step}</div>
                <h3 className="font-bold text-[15px] mb-2">{item.title}</h3>
                <p className={`text-[13px] leading-relaxed ${textMuted}`}>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      </>)}

      {activeTab === "alarm" && (<>
      {/* Interactive Demo Section */}
      <section id="demo" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl md:text-4xl font-black tracking-tight mb-4">{t.demoTitle}</h2>
          <p className={textMuted}>{t.demoDesc}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start max-w-6xl mx-auto">
          <div className={`${glassClass} rounded-[2rem] p-5 sm:p-8 border ${isDark ? "border-white/10" : "border-zinc-900/5"}`}>
            <div className="flex items-center justify-between mb-8">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Settings className="w-5 h-5 text-emerald-500" />
                {t.settings}
              </h3>
              <label className="flex items-center gap-2 cursor-pointer group">
                <span className={`text-xs ${textFaint} group-hover:text-white/80 transition`}>{t.fastMode}</span>
                <div className="relative">
                  <input type="checkbox" checked={fastMode} onChange={(e) => setFastMode(e.target.checked)} className="sr-only" />
                  <div className={`w-11 h-6 rounded-full transition ${fastMode ? "bg-emerald-500" : isDark ? "bg-white/20" : "bg-zinc-300"}`}>
                    <div className={`w-5 h-5 bg-white rounded-full shadow mt-0.5 transition-transform ${fastMode ? (isRTL ? "-translate-x-5 mr-0.5" : "translate-x-5 ml-0.5") : "translate-x-0 ml-0.5"}`} />
                  </div>
                </div>
              </label>
            </div>

            <div className="space-y-6">
              <div>
                <label className="text-sm font-medium mb-3 flex items-center gap-2">
                  <User className="w-4 h-4 text-emerald-500" />
                  {t.yourName}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder={t.namePlaceholder}
                    className={`w-full h-14 px-5 ${isRTL ? "pr-12" : "pl-12"} rounded-2xl ${isDark ? "bg-black/40 border-white/10 focus:border-emerald-500/50" : "bg-white border-zinc-200 focus:border-emerald-500/50"} border focus:bg-black/60 outline-none transition text-[15px] placeholder:text-zinc-400`}
                  />
                  <User className={`absolute ${isRTL ? "right-4" : "left-4"} top-1/2 -translate-y-1/2 w-5 h-5 ${textFaint2}`} />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-500" />
                  {t.wakeTime}
                </label>
                <div className="relative">
                  <input
                    type="time"
                    value={alarmTime}
                    onChange={(e) => setAlarmTime(e.target.value)}
                    className={`w-full h-14 px-5 ${isRTL ? "pr-12" : "pl-12"} rounded-2xl ${isDark ? "bg-black/40 border-white/10" : "bg-white border-zinc-200"} border focus:border-emerald-500/50 outline-none transition text-[15px] font-mono`}
                  />
                  <Clock className={`absolute ${isRTL ? "right-4" : "left-4"} top-1/2 -translate-y-1/2 w-5 h-5 ${textFaint2}`} />
                </div>
              </div>

              {/* Days Selection */}
              <div className={`${glassClass} rounded-2xl p-4 border`}>
                <label className="text-sm font-bold mb-3 flex items-center gap-2">
                  <span className="text-base">📅</span>
                  {t.alarmDaysTitle}
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-700"} ms-auto`}>
                    {selectedDays.length === 7 ? t.everyday : `${selectedDays.length} ${selectedDays.length===1? t.daysLabel : t.daysLabelPlural}`}
                  </span>
                </label>
                <p className={`text-[11px] ${textFaint} mb-3`}>{t.alarmDaysDesc}</p>
                <div className="grid grid-cols-7 gap-1.5">
                  {[
                    { id: 0, key: 'sun', shortKey: 'sun' },
                    { id: 1, key: 'mon', shortKey: 'mon' },
                    { id: 2, key: 'tue', shortKey: 'tue' },
                    { id: 3, key: 'wed', shortKey: 'wed' },
                    { id: 4, key: 'thu', shortKey: 'thu' },
                    { id: 5, key: 'fri', shortKey: 'fri' },
                    { id: 6, key: 'sat', shortKey: 'sat' },
                  ].map((d) => {
                    const isSelected = selectedDays.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        onClick={() => {
                          setSelectedDays(prev => isSelected ? prev.filter(x=>x!==d.id) : [...prev, d.id].sort());
                        }}
                        className={`h-12 rounded-xl flex flex-col items-center justify-center text-[10px] font-bold transition-all border ${
                          isSelected 
                            ? "bg-emerald-500 text-black border-emerald-400 shadow-lg shadow-emerald-500/20 scale-105" 
                            : `${isDark ? "bg-white/5 border-white/10 text-white/60 hover:bg-white/10" : "bg-zinc-100 border-zinc-200 text-zinc-600 hover:bg-zinc-200"}`
                        }`}
                      >
                        <span className="text-[11px]">{(t.daysShort as any)[d.shortKey]}</span>
                        <span className="text-[8px] opacity-70 hidden md:block">{(t.days as any)[d.key]}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5 mt-3">
                  <button onClick={() => setSelectedDays([0,1,2,3,4,5,6])} className={`flex-1 h-8 rounded-full text-[10px] font-bold ${isDark ? "bg-white/10 hover:bg-white/15" : "bg-zinc-200 hover:bg-zinc-300"} transition`}>{t.everyday}</button>
                  <button onClick={() => setSelectedDays([1,2,3,4,5])} className={`flex-1 h-8 rounded-full text-[10px] font-bold ${isDark ? "bg-white/10 hover:bg-white/15" : "bg-zinc-200 hover:bg-zinc-300"} transition`}>{t.weekdays}</button>
                  <button onClick={() => setSelectedDays([0,6])} className={`flex-1 h-8 rounded-full text-[10px] font-bold ${isDark ? "bg-white/10 hover:bg-white/15" : "bg-zinc-200 hover:bg-zinc-300"} transition`}>{t.weekend}</button>
                </div>
              </div>

              {/* Duration Selection */}
              <div className={`${glassClass} rounded-2xl p-4 border`}>
                <label className="text-sm font-bold mb-3 flex items-center gap-2">
                  <span className="text-base">⏳</span>
                  {t.durationTitle}
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${isDark ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700"} ms-auto`}>
                    {durationDays === 'forever' ? t.forever : `${durationDays} ${typeof durationDays==='number' && durationDays===1 ? t.daysLabel : t.daysLabelPlural}`}
                  </span>
                </label>
                <p className={`text-[11px] ${textFaint} mb-3`}>{t.durationDesc}</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {[
                    { value: 'forever' as const, label: t.forever },
                    { value: 7 as const, label: t.days7 },
                    { value: 14 as const, label: t.days14 },
                    { value: 30 as const, label: t.days30 },
                  ].map((opt) => {
                    const isSelected = durationDays === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        onClick={() => setDurationDays(opt.value)}
                        className={`h-11 rounded-xl text-xs font-bold border transition-all ${
                          isSelected
                            ? "bg-gradient-to-br from-amber-400 to-orange-500 text-black border-amber-400 shadow-lg"
                            : `${isDark ? "bg-white/5 border-white/10 hover:bg-white/10" : "bg-zinc-100 border-zinc-200 hover:bg-zinc-200"}`
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {typeof durationDays === 'number' && (
                  <div className={`mt-3 p-2.5 rounded-xl ${isDark ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200"} border text-center`}>
                    <p className="text-[11px] font-medium">
                      {t.alarmWillWorkFor} <span className="font-bold">{durationDays}</span> {durationDays===1? t.daysLabel : t.daysLabelPlural}
                    </p>
                  </div>
                )}
              </div>

              {/* Persistent Alarm Info */}
              <div className={`p-3 rounded-2xl ${isDark ? "bg-red-500/10 border-red-500/20" : "bg-red-50 border-red-200"} border`}>
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-red-500/20 flex items-center justify-center shrink-0">🔒</div>
                  <div className="flex-1">
                    <p className="text-xs font-bold flex items-center gap-1.5">
                      {t.alarmPersistentTitle}
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-500 text-white animate-pulse">{t.cannotClose}</span>
                    </p>
                    <p className={`text-[10px] ${textFaint} mt-1 leading-relaxed`}>{t.alarmPersistentDesc}</p>
                    <p className="text-[10px] text-red-500 font-bold mt-1.5 flex items-center gap-1">⚠️ {t.notificationWillReturn}</p>
                    <p className="text-[10px] text-amber-600 font-bold mt-1">🔒 {t.hardToCloseDesc}</p>
                  </div>
                </div>
              </div>

              <div className={`p-3 rounded-2xl ${isDark ? "bg-blue-500/10 border-blue-500/20" : "bg-blue-50 border-blue-200"} border flex items-center justify-between`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/20 flex items-center justify-center">👨</div>
                  <div>
                    <p className="text-xs font-bold">{t.maleVoiceImproved || t.maleVoice}</p>
                    <p className={`text-[10px] ${textFaint}`}>{t.maleVoiceImprovedDesc || t.maleVoiceDesc}</p>
                    <p className="text-[9px] text-blue-500 font-bold mt-0.5">v{appVersion} - {t.autoUpdate || "Auto Update"}</p>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
                  <span className="text-[8px] px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400">MALE</span>
                </div>
              </div>

              <div className={`p-3 rounded-2xl ${isDark ? "bg-indigo-500/10 border-indigo-500/20" : "bg-indigo-50 border-indigo-200"} border flex items-center justify-between`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/20 flex items-center justify-center">🔄</div>
                  <div>
                    <p className="text-xs font-bold">{t.autoUpdate || "تحديث تلقائي"}</p>
                    <p className={`text-[10px] ${textFaint}`}>{t.autoUpdateDesc || "التحديثات تصل لجميع المستخدمين تلقائياً"}</p>
                  </div>
                </div>
                <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              </div>

              {/* نغمة المنبه من خانة إعدادات المنبه */}
              <div className={`${glassClass} rounded-2xl p-4 border`}>
                <label htmlFor="alarm-tone-select" className="text-sm font-bold mb-3 flex items-center gap-2">
                  <Music className="w-4 h-4 text-emerald-500" />
                  {t.toneTitle}
                </label>
                <div className="flex gap-2">
                  <select
                    id="alarm-tone-select"
                    value={alarmTone}
                    onChange={(e) => { const id = e.target.value; if (isAlarmToneId(id)) setAlarmTone(id); }}
                    className={`h-12 min-w-0 flex-1 px-3 rounded-xl ${isDark ? "bg-black/40 border-white/10 text-white" : "bg-white border-zinc-200 text-zinc-900"} border outline-none transition text-[13px] font-bold`}
                  >
                    {ALARM_TONE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{language === "ar" ? opt.arName : opt.enName} — {language === "ar" ? opt.arDesc : opt.enDesc}</option>
                    ))}
                    {customToneName !== null && <option value="custom">🎵 {customToneName || (language === "ar" ? "نغمتي من الهاتف" : "My own tone")}</option>}
                  </select>
                  <button type="button" onClick={() => previewTone(alarmTone)} className="h-12 shrink-0 rounded-xl bg-white text-black px-4 font-bold text-xs flex items-center gap-1.5 hover:bg-white/90 transition">
                    <Play className="w-4 h-4" />
                    {tonePreviewing === alarmTone ? t.tonePlaying : t.tonePreview}
                  </button>
                </div>
                <div className="mt-3"><CustomTonePicker {...customToneProps} /></div>
                <p className={`text-[10px] ${textFaint} mt-2`}>{t.toneSaved}</p>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleInstallApp}
                  disabled={installStep === "installing"}
                  className={`w-full h-14 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all ${
                    isInstalled ? "bg-emerald-500 text-black" : "bg-gradient-to-br from-emerald-400 to-teal-600 text-black hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:scale-[1.02]"
                  } disabled:opacity-50`}
                >
                  {installStep === "installing" ? (
                    <>
                      <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      {t.installing}
                    </>
                  ) : isInstalled ? (
                    <>
                      <Check className="w-5 h-5" />
                      {t.installedSuccess}
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5" />
                      {t.installApp}
                    </>
                  )}
                </button>

                {!isInstalled && (
                  <p className={`text-[11px] ${textFaint} text-center mt-3 flex items-center justify-center gap-1.5`}>
                    <HardDrive className="w-3 h-3" />
                    {language === "ar" ? "سيظهر كتطبيق أصلي على الشاشة الرئيسية - يعمل بدون إنترنت" : "Will appear as native app on home screen - works offline"}
                  </p>
                )}

                {isInstalled && (
                  <div className={`mt-3 p-3 rounded-xl ${isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"} border flex items-center gap-2`}>
                    <Check className="w-4 h-4 text-emerald-500" />
                    <p className={`text-xs ${isDark ? "text-emerald-200" : "text-emerald-700"}`}>{language === "ar" ? `المنبه مثبت ويعمل! ابحث عن أيقونة "${t.appNameShort}"` : `Alarm installed! Find "${t.appNameShort}" icon`}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button onClick={handleSetAlarm} className={`h-12 rounded-2xl ${glassClass} font-bold text-sm hover:bg-white/10 transition flex items-center justify-center gap-2`}>
                  <AlarmClock className="w-4 h-4" />
                  {isAlarmActive ? (language === "ar" ? "تحديث المنبه" : "Update alarm") : t.setOnly}
                </button>
                <button
                  onClick={startDemo}
                  className={`h-12 rounded-2xl ${isDark ? "bg-white/10" : "bg-zinc-900 text-white"} font-bold text-sm hover:bg-white/15 transition flex items-center justify-center gap-2`}
                >
                  <Play className="w-4 h-4" />
                  {t.tryRing}
                </button>
              </div>

              <div className={`p-4 rounded-2xl border ${isDark ? "bg-white/5 border-white/10" : "bg-zinc-50 border-zinc-200"}`}>
                <PermissionsPanel t={t as unknown as Record<string, string>} dark={isDark} rtl={isRTL} compact />
              </div>

              {isAlarmActive && (
                <div className={`p-4 rounded-2xl ${isDark ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-200" : "bg-emerald-50 border-emerald-200 text-emerald-700"} border flex items-center gap-3`}>
                  <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                  <div className="flex-1">
                    <p className="text-sm">
                      {t.alarmSet} <span className="font-mono font-bold">{alarmTime}</span> - {t.willWake} {userName || (language === "ar" ? "أحمد" : "Ahmed")}
                    </p>
                    <p className="text-xs mt-1 opacity-90">⏱ {renderNextRing()}</p>
                  </div>
                  <button onClick={handleCancelAlarm} className="shrink-0 rounded-full border border-red-500/30 px-3 py-1.5 text-[11px] font-bold text-red-500 hover:bg-red-500/10">
                    {language === "ar" ? "إلغاء المنبه" : "Turn off"}
                  </button>
                </div>
              )}

              {/* 🛡 الحارس الأصلي: خدمة أمامية + إشعار مثبت لا يمكن إزالته */}
              {isNativeApp && (
                <div
                  className={`p-4 rounded-2xl border ${
                    nativeState?.serviceRunning && nativeState?.armed
                      ? isDark
                        ? "bg-emerald-500/[0.07] border-emerald-500/25"
                        : "bg-emerald-50/70 border-emerald-200"
                      : isDark
                        ? "bg-amber-500/[0.07] border-amber-500/25"
                        : "bg-amber-50/70 border-amber-200"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {nativeState?.serviceRunning ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    <p className="text-xs font-bold flex-1">
                      {nativeState?.serviceRunning && nativeState?.armed ? t.guardTitle : t.guardTitleOff}
                    </p>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                        nativeState?.serviceRunning ? "bg-emerald-500 text-black" : "bg-amber-500 text-black"
                      }`}
                    >
                      {nativeState?.serviceRunning ? "ON" : "OFF"}
                    </span>
                  </div>

                  <p className={`text-[10px] mt-2 leading-relaxed ${textMuted}`}>
                    {nativeState?.serviceRunning ? t.guardPinned : t.guardPinnedOff}
                  </p>
                  <p className={`text-[10px] mt-1 leading-relaxed ${textMuted}`}>
                    {nativeState?.alarmPendingInSystem
                      ? `${t.guardSystemAlarm}: ${nativeState.nextFireText || ""} ${
                          nativeState.nextFireAt
                            ? "• " +
                              new Date(nativeState.nextFireAt).toLocaleString(
                                language === "ar" ? "ar-EG" : "en-US"
                              )
                            : ""
                        }`
                      : t.guardNoSystemAlarm}
                  </p>
                  {nativeState?.ringing && (
                    <p className="text-[10px] mt-1 font-bold text-red-500 animate-pulse">{t.guardRingingNow}</p>
                  )}
                  {nativeState && (
                    <details className={`mt-3 rounded-xl p-2 ${isDark ? "bg-black/20" : "bg-white/70"}`}>
                      <summary className="text-[10px] font-bold cursor-pointer">{language === "ar" ? "تشخيص المحرك المتقدم" : "Advanced engine diagnostics"}</summary>
                      <div className="mt-2 text-[9px] font-mono leading-relaxed" dir="ltr">
                        <div>Engine v{nativeState.engineVersion} • Native APK ✓</div>
                        <div>Schedule: {nativeState.scheduleStatus}</div>
                        <div>Armed {String(nativeState.armed)} • Ringing {String(nativeState.ringing)}</div>
                        <div>Next: {nativeState.nextFireIso || "—"}</div>
                        <div>System: {nativeState.systemNextAlarmAt ? new Date(nativeState.systemNextAlarmAt).toISOString() : "—"}</div>
                        <div>Last fired: {nativeState.lastFiredKey || "—"}</div>
                        <div>Duration: {nativeState.durationDays === -1 ? "forever" : nativeState.durationDays}</div>
                        <div>Start: {nativeState.startMillis ? new Date(nativeState.startMillis).toISOString() : "—"}</div>
                        <div>Now: {currentTime?.toISOString()}</div>
                        <div>Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</div>
                      </div>
                    </details>
                  )}

                  <p className={`text-[9px] mt-3 mb-1.5 font-bold ${textFaint}`}>{t.guardPermsTitle}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: t.guardPermExact, ok: !!nativeState?.exactAlarmPermission },
                      { label: t.guardPermBattery, ok: !!nativeState?.ignoringBattery },
                      { label: t.guardPermNotifications, ok: !!nativeState?.notificationsEnabled },
                      { label: t.guardPermFullScreen, ok: !!nativeState?.fullScreenIntent },
                    ].map((c) => (
                      <span
                        key={c.label}
                        className={`text-[9px] px-2 py-0.5 rounded-full border font-bold ${
                          c.ok
                            ? isDark
                              ? "border-emerald-500/40 text-emerald-300"
                              : "border-emerald-300 text-emerald-700"
                            : isDark
                              ? "border-red-500/40 text-red-300"
                              : "border-red-300 text-red-600"
                        }`}
                      >
                        {c.ok ? "✓" : "✗"} {c.label}
                      </span>
                    ))}
                  </div>

                  <button
                    onClick={() => void handleTestNativeRing()}
                    disabled={guardTesting}
                    className={`mt-3 w-full h-10 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 disabled:opacity-60 ${
                      isDark ? "bg-white/10 hover:bg-white/15" : "bg-zinc-900 text-white hover:bg-zinc-800"
                    }`}
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    {guardTesting ? t.guardTesting : t.guardTest}
                  </button>
                  <p className={`text-[9px] mt-2 leading-relaxed ${textFaint}`}>{t.guardWorksClosed}</p>
                  {nativeEngineOk === false && (
                    <p className="text-[10px] mt-2 font-bold text-amber-500">{t.guardOldApk}</p>
                  )}
                </div>
              )}

            </div>
          </div>

          {/* Phone Simulator */}
          <div className="hidden lg:flex justify-center">
            <div className={`relative w-[340px] h-[760px] bg-gradient-to-b from-zinc-800 to-black rounded-[3.2rem] p-[10px] shadow-[0_20px_80px_rgba(0,0,0,0.6)]`}>
              <div className="w-full h-full bg-[#080f0e] rounded-[2.6rem] overflow-hidden relative border border-white/10 flex flex-col">
                <div className="absolute top-2 left-1/2 -translate-x-1/2 w-24 h-7 bg-black rounded-full z-30" />
                <div className="h-12 flex items-center justify-between px-7 pt-2 text-[13px] z-20 text-white">
                  <span className="font-mono">{currentTime?.toLocaleTimeString(language === "ar" ? "ar-EG" : "en-US", { hour: "2-digit", minute: "2-digit" })}</span>
                  <div className="flex items-center gap-1">
                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                </div>
                <div className="flex-1 relative overflow-hidden">
                    <div className="absolute inset-0 p-5 flex flex-col">
                      <div className="text-center mt-2">
                        <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-emerald-500/20 to-teal-600/20 border border-emerald-500/20 flex items-center justify-center mb-2">
                          <Moon className="w-8 h-8 text-emerald-400" />
                        </div>
                        <h2 className="text-[15px] font-black text-white">{t.appName}</h2>
                        <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                          <p className="text-[9px] text-emerald-100 leading-relaxed text-center flex items-center justify-center gap-1">
                            <Heart className="w-3 h-3 text-emerald-400 shrink-0" />
                            {t.duaSentence}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 space-y-2.5">
                        <div className="glass rounded-2xl p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-white/50">{t.hello}</span>
                            <span className="text-xs font-bold text-white">{userName || (language === "ar" ? t.heroFajr : t.heroFajr)}</span>
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-xl font-mono font-bold text-white">{alarmTime}</span>
                            <span className="text-[10px] text-white/40">{t.nextAlarm}</span>
                          </div>
                          <div className={`mt-2 h-1 bg-white/10 rounded-full overflow-hidden ${isAlarmActive ? "opacity-100" : "opacity-50"}`}>
                            <div className={`h-full bg-emerald-400 transition-all ${isAlarmActive ? "w-full animate-pulse" : "w-0"}`} />
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { label: t.faucet, icon: <Droplets className="w-3.5 h-3.5" /> },
                            { label: t.prayerMat, icon: <div className="text-sm">🕌</div> },
                            { label: t.face, icon: <Eye className="w-3.5 h-3.5" /> },
                          ].map((item, i) => (
                            <div key={i} className="glass rounded-xl p-2 text-center">
                              <div className="w-6 h-6 mx-auto rounded-full bg-white/5 flex items-center justify-center mb-1 text-white">{item.icon}</div>
                              <span className="text-[8px] text-white/60">{item.label}</span>
                            </div>
                          ))}
                        </div>
                        <div className="glass rounded-xl p-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-[10px] text-white">{t.installStatus}</span>
                          </div>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${isInstalled ? "bg-emerald-500 text-black" : "bg-white/10 text-white/60"}`}>{isInstalled ? t.installedShort : t.notInstalled}</span>
                        </div>
                      </div>
                      <div className="mt-auto">
                        <button onClick={handleInstallApp} className={`w-full h-11 rounded-full flex items-center justify-center font-bold text-xs transition-all ${isInstalled ? "bg-emerald-500 text-black" : "bg-white text-black shadow-lg"}`}>
                          {isInstalled ? `${t.installedShort} ${alarmTime}` : t.installOnPhone}
                        </button>
                        <p className="text-[8px] text-white/30 text-center mt-2 leading-relaxed px-2">{t.duaSentence}</p>
                      </div>
                    </div>
                </div>
                <div className="h-7 flex items-center justify-center">
                  <div className="w-28 h-1 bg-white rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      </>)}

      {activeTab === "home" && (<>
      {/* Verification Explanation */}
      <section className={`relative z-10 border-y ${borderColor} ${bgSecondary}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <h2 className="text-3xl font-black mb-4">{t.neverStops}</h2>
            <p className={textMuted}>{t.neverStopsDesc}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[
              {
                icon: <Droplets className="w-8 h-8" />,
                title: t.waterStepTitle,
                desc: t.waterStepDesc,
                color: "from-blue-400 to-cyan-400",
                step: t.step1,
              },
              {
                icon: <span className="text-3xl">🕌</span>,
                title: t.prayerStepTitle,
                desc: t.prayerStepDesc,
                color: "from-emerald-400 to-teal-400",
                step: t.step2,
              },
              {
                icon: <Eye className="w-8 h-8" />,
                title: t.faceStepTitle,
                desc: t.faceStepDesc,
                color: "from-amber-400 to-orange-400",
                step: t.step3,
              },
            ].map((item, i) => (
              <div key={i} className="group relative">
                <div className="absolute -inset-px bg-gradient-to-br from-white/10 to-transparent rounded-[1.8rem] opacity-0 group-hover:opacity-100 transition" />
                <div className={`relative ${glassClass} rounded-[1.8rem] p-7 h-full border ${isDark ? "border-white/10" : "border-zinc-900/5"} group-hover:border-white/15 transition`}>
                  <div className="flex items-center justify-between mb-5">
                    <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${item.color} flex items-center justify-center text-black shadow-lg`}>{item.icon}</div>
                    <span className={`text-[10px] font-mono px-2.5 py-1 rounded-full ${isDark ? "bg-white/5 border-white/10" : "bg-zinc-900/5 border-zinc-900/10"} border tracking-widest`}>{item.step}</span>
                  </div>
                  <h3 className="font-bold text-[16px] mb-3">{item.title}</h3>
                  <p className={`text-[13px] leading-relaxed ${textMuted}`}>{item.desc}</p>
                  <div className="mt-5 flex items-center gap-2 text-[11px] text-emerald-500">
                    <Camera className="w-3.5 h-3.5" />
                    {t.directOnly}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      </>)}

      {activeTab === "settings" && (<>
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-12" aria-labelledby="settings-title">
        <div className="max-w-5xl mx-auto">
          <h2 id="settings-title" className="text-center text-3xl font-black tracking-tight mb-2">{t.navSettings}</h2>
          <p className={`${textMuted} mb-8 text-center`}>{language === "ar" ? "اضبط لغة التطبيق ومظهره ونغمة المنبه — تُحفظ تلقائياً على هذا الجهاز" : "Set the app language, theme and alarm tone — saved automatically on this device"}</p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className={`${glassClass} rounded-[2rem] p-6 border ${isDark ? "border-white/10" : "border-zinc-900/5"}`}>
              <h3 className="font-bold text-base flex items-center gap-2 mb-5"><Settings className="w-5 h-5 text-emerald-500" />{language === "ar" ? "عام" : "General"}</h3>
              <p className="text-sm font-bold mb-2">{t.language}</p>
              <div className="grid grid-cols-2 gap-2 mb-5">
                {([["ar", "العربية"], ["en", "English"]] as const).map(([code, label]) => (
                  <button key={code} onClick={() => setLanguage(code)} aria-pressed={language === code} className={`h-11 rounded-xl text-sm font-bold border transition ${language === code ? "bg-emerald-500 text-black border-emerald-400" : `${isDark ? "bg-white/5 border-white/10 text-white/60 hover:bg-white/10" : "bg-zinc-100 border-zinc-200 text-zinc-600 hover:bg-zinc-200"}`}`}>{label}</button>
                ))}
              </div>
              <p className="text-sm font-bold mb-2">{t.theme}</p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setTheme("dark")} aria-pressed={isDark} className={`h-11 rounded-xl text-sm font-bold border transition ${isDark ? "bg-emerald-500 text-black border-emerald-400" : `${isDark ? "bg-white/5 border-white/10 text-white/60" : "bg-zinc-100 border-zinc-200 text-zinc-600"}`}`}>{t.dark}</button>
                <button onClick={() => setTheme("light")} aria-pressed={!isDark} className={`h-11 rounded-xl text-sm font-bold border transition ${!isDark ? "bg-emerald-500 text-black border-emerald-400" : `${isDark ? "bg-white/5 border-white/10 text-white/60" : "bg-zinc-100 border-zinc-200 text-zinc-600"}`}`}>{t.light}</button>
              </div>
              <div className={`mt-5 p-3 rounded-xl ${isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"} border flex items-center gap-2`}>
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <p className="text-[11px]">{isInstalled ? t.installedBadge : t.readyToInstall}</p>
              </div>
            </div>
            <div className={`${glassClass} rounded-[2rem] p-6 border ${isDark ? "border-white/10" : "border-zinc-900/5"}`}>
              <h3 className="font-bold text-base flex items-center gap-2 mb-2"><Music className="w-5 h-5 text-emerald-500" />{t.toneTitle}</h3>
              <p className={`text-[11px] leading-relaxed ${textFaint} mb-4`}>{t.toneDesc}</p>
              <div className="mb-2"><CustomTonePicker {...customToneProps} /></div>
              <div className="space-y-2">
                {ALARM_TONE_OPTIONS.map((opt) => {
                  const selected = alarmTone === opt.id;
                  const playing = tonePreviewing === opt.id;
                  return (
                    <div key={opt.id} className={`flex items-center gap-2 rounded-2xl border p-2.5 transition ${selected ? (isDark ? "border-emerald-500/50 bg-emerald-500/10" : "border-emerald-400 bg-emerald-50") : (isDark ? "border-white/10 bg-white/[0.03]" : "border-zinc-200 bg-white/60")}`}>
                      <button onClick={() => setAlarmTone(opt.id)} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${selected ? "bg-emerald-500 text-black" : isDark ? "bg-white/10 text-white/60" : "bg-zinc-200 text-zinc-600"}`}>{selected ? <Check className="w-4 h-4" /> : <Music className="w-4 h-4" />}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold">{language === "ar" ? opt.arName : opt.enName}</span>
                          <span className={`block text-[10px] ${textFaint}`}>{language === "ar" ? opt.arDesc : opt.enDesc}</span>
                        </span>
                      </button>
                      <button onClick={() => previewTone(opt.id)} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-bold transition ${playing ? "bg-red-500 text-white" : "bg-white text-black hover:bg-white/90"}`}>
                        <Play className="w-3.5 h-3.5" />
                        {playing ? t.tonePlaying : t.tonePreview}
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className={`mt-3 flex items-center gap-1.5 text-[11px] ${textFaint}`}><Check className="w-3.5 h-3.5 text-emerald-500" />{t.toneSaved}</p>
            </div>
            {/* تحليل الصور السحابي Groq — مفتاح المستخدم على جهازه فقط */}
            <div className={`${glassClass} rounded-[2rem] p-6 border lg:col-span-2 ${isDark ? "border-white/10" : "border-zinc-900/5"}`}>
              <h3 className="font-bold text-base flex items-center gap-2 mb-2"><KeyRound className="w-5 h-5 text-sky-400" />{t.groqKeyTitle}</h3>
              <p className={`text-[11px] leading-relaxed ${textFaint} mb-3`}>{t.groqKeyDesc}</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="off"
                  value={groqKeyInput}
                  onChange={(e) => setGroqKeyInput(e.target.value)}
                  placeholder={t.groqKeyPlaceholder}
                  className={`flex-1 h-11 rounded-xl px-3 text-left font-mono text-sm outline-none border ${isDark ? "bg-black/30 border-white/10 text-white" : "bg-white border-zinc-200 text-zinc-900"}`}
                />
                <button
                  onClick={handleSaveGroqKey}
                  className="h-11 px-5 rounded-full bg-gradient-to-br from-sky-400 to-teal-500 text-black text-sm font-black shrink-0"
                >
                  {t.groqKeySave}
                </button>
                {groqKeyStatus === "device" && (
                  <button
                    onClick={() => {
                      setGroqKeyInput("");
                      saveDeviceGroqKey(null);
                      setGroqKeyStatus(hasBuildGroqKey() ? "build" : "none");
                    }}
                    className={`h-11 px-4 rounded-full text-sm font-bold shrink-0 border ${isDark ? "border-white/15 bg-white/5 hover:bg-white/10" : "border-zinc-200 bg-zinc-100 hover:bg-zinc-200"}`}
                  >
                    {t.groqKeyClear}
                  </button>
                )}
              </div>
              <p className={`mt-3 text-[11px] font-bold leading-relaxed ${groqKeyStatus === "device" ? "text-emerald-400" : textFaint}`}>
                {groqKeyStatus === "device" ? t.groqKeySaved : groqKeyStatus === "build" ? t.groqKeyBuild : t.groqKeyNone}
              </p>
              <p className={`mt-1 text-[11px] leading-relaxed ${textFaint}`}>{t.groqKeyPrivacy}</p>
            </div>
            {/* تحديثات التطبيق: الحالة الحالية + فحص يدوي + تنفيذ التحديث */}
            <div className={`${glassClass} rounded-[2rem] p-6 border lg:col-span-2 ${isDark ? "border-white/10" : "border-zinc-900/5"}`}>
              <h3 className="font-bold text-base flex items-center gap-2 mb-2"><RefreshCw className="w-5 h-5 text-emerald-500" />{t.updateSectionTitle}</h3>
              <p className={`text-[11px] leading-relaxed ${textFaint} mb-4`}>{t.updateSectionDesc}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                <div className={`rounded-xl p-3 border ${isDark ? "bg-black/30 border-white/10" : "bg-zinc-50 border-zinc-200"}`}>
                  <p className={`text-[10px] font-bold ${textFaint}`}>{t.currentVersionLabel}</p>
                  <p className="font-mono font-black text-base mt-0.5">v{appVersion}</p>
                </div>
                <div className={`rounded-xl p-3 border ${remoteUpdate ? (isDark ? "bg-emerald-500/10 border-emerald-500/40" : "bg-emerald-50 border-emerald-300") : isDark ? "bg-black/30 border-white/10" : "bg-zinc-50 border-zinc-200"}`}>
                  <p className={`text-[10px] font-bold ${textFaint}`}>{t.latestVersionLabel}</p>
                  <p className="font-mono font-black text-base mt-0.5">
                    v{remoteUpdate?.version || appVersion}
                    {updateChecking && <span className="text-xs font-sans font-bold"> …</span>}
                  </p>
                </div>
              </div>
              {remoteUpdate && (
                <div className={`mb-4 max-h-44 overflow-y-auto rounded-xl p-3 border ${isDark ? "bg-black/30 border-white/10" : "bg-white border-zinc-200"}`}>
                  {remoteUpdate.notes.map((note) => (
                    <div key={note.version} className="mb-2 last:mb-0">
                      <p className="text-[11px] font-black text-emerald-500 mb-1">v{note.version}</p>
                      <ul className="space-y-1">
                        {(language === "ar" ? note.ar : note.en).map((item) => (
                          <li key={item} className="flex items-start gap-2 text-[11px] leading-relaxed">
                            <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-500" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              {updateMsg && (
                <p className={`mb-3 flex items-center gap-1.5 text-[11px] font-bold ${updateMsg === t.upToDateMsg ? "text-emerald-500" : "text-amber-500"}`}>
                  <Check className="w-3.5 h-3.5" />
                  {updateMsg}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void checkForRemoteUpdate(true)}
                  disabled={updateChecking}
                  className={`h-11 rounded-full px-5 font-bold text-xs flex items-center gap-2 transition disabled:opacity-60 ${isDark ? "bg-white/10 hover:bg-white/15" : "bg-zinc-900 text-white hover:bg-zinc-800"}`}
                >
                  <RotateCcw className={`w-4 h-4 ${updateChecking ? "animate-spin" : ""}`} />
                  {updateChecking ? t.checkingUpdate : t.checkUpdatesNow}
                </button>
                {remoteUpdate &&
                  (updateAction === "downloaded" ? (
                    <button
                      onClick={() => void handleInstallUpdate()}
                      className="h-11 rounded-full px-5 bg-gradient-to-br from-emerald-400 to-teal-600 text-black font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/25"
                    >
                      <Check className="w-4 h-4" />
                      {t.updateInstallBtn}
                    </button>
                  ) : (
                    <button
                      onClick={() => void handleApplyUpdate()}
                      disabled={updateAction === "downloading"}
                      className="h-11 rounded-full px-5 bg-gradient-to-br from-emerald-400 to-teal-600 text-black font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/25 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-4 h-4 ${updateAction === "downloading" ? "animate-spin" : ""}`} />
                      {updateAction === "downloading" ? (language === "ar" ? "جارٍ التنزيل…" : "Downloading…") : `${t.updateNowBtn} (v${remoteUpdate.version})`}
                    </button>
                  ))}
              </div>
              {updateAction === "downloaded" && (
                <p className={`mt-3 text-[11px] leading-relaxed ${textFaint}`}>{t.updateDownloadStarted}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Download Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className={`relative rounded-[2.5rem] overflow-hidden border ${isDark ? "border-white/10 bg-gradient-to-br from-emerald-950/40 via-teal-950/30 to-[#0a1210]" : "border-zinc-900/5 bg-gradient-to-br from-emerald-50 via-teal-50 to-white"} p-5 sm:p-8 md:p-12`}>
          <div className="absolute inset-0 opacity-20">
            <div className="absolute inset-0" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, ${isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.08)"} 1px, transparent 0)`, backgroundSize: "40px 40px" }} />
          </div>
          <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div className="min-w-0 text-center lg:text-start">
              <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${isDark ? "bg-white/10 border-white/10" : "bg-zinc-900/5 border-zinc-900/10"} border text-xs mb-6`}>
                <Smartphone className="w-3.5 h-3.5" />
                {isInstalled ? `${t.installedShort}` : language === "ar" ? "جاهز للتثبيت كتطبيق أصلي" : "Ready to install as native app"}
              </div>
              <h2 className="text-3xl md:text-4xl font-black leading-tight mb-4">
                {isInstalled ? t.downloadSectionInstalledTitle : t.downloadSectionTitle}
                <br />
                <span className={isDark ? "text-white/60" : "text-zinc-500"}>{isInstalled ? t.downloadSectionInstalledSub : t.downloadSectionSub}</span>
              </h2>
              <p className={`${textMuted} leading-relaxed mb-8 mx-auto lg:mx-0 max-w-[480px]`}>{isInstalled ? `${t.downloadSectionInstalledDesc} ${t.duaSentence}` : t.downloadSectionDesc}</p>

              <div className="flex flex-col sm:flex-row sm:justify-center lg:justify-start gap-3">
                {isInstalled ? (
                  <div className="flex items-center justify-center gap-3 px-6 py-4 rounded-full bg-emerald-500 text-black font-bold shadow-xl">
                    <Check className="w-5 h-5" />
                    {t.installedBtn}
                    <span className="text-xs px-2 py-0.5 rounded-full bg-black/10">{alarmTime}</span>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button onClick={handleInstallApp} className="group flex items-center justify-center gap-3 px-7 py-4 rounded-full bg-white text-black font-bold shadow-xl hover:bg-white/90 transition border border-zinc-200">
                      <Download className="w-5 h-5" />
                      {language === "ar" ? "تثبيت كتطبيق PWA" : "Install as PWA"}
                    </button>
                    {device.android && (
                      <button onClick={() => void handleDownloadAPK()} className="flex items-center justify-center gap-2 px-7 py-4 rounded-full bg-emerald-500 text-black font-bold">
                        <Smartphone className="w-5 h-5" />
                        {language === "ar" ? "تحميل APK مباشر" : "Direct APK download"}
                      </button>
                    )}
                  </div>
                )}
                <button onClick={() => setShowDownloadModal(true)} className={`flex items-center justify-center gap-2 px-7 py-4 rounded-full ${glassClass} font-semibold hover:bg-white/10 transition`}>
                  <MoreVertical className="w-5 h-5" />
                  {isInstalled ? t.manageAlarm : t.installOptions}
                </button>
              </div>

              {/* فتح التطبيق المثبت من الموقع - أو تحميل APK إن لم يكن مثبتاً */}
              {!isNativeApp && device.android && (
                <button
                  onClick={() => openNativeAppOr(() => void handleDownloadAPK())}
                  className={`mt-4 w-full flex items-center justify-center gap-2 px-6 py-3 rounded-full ${glassClass} font-semibold text-sm hover:bg-white/10 transition`}
                >
                  <Smartphone className="w-4 h-4 text-emerald-500" />
                  {t.openAppBtn}
                </button>
              )}

              <div className="mt-6 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex gap-2">
                <Heart className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs text-emerald-700 dark:text-emerald-200 leading-relaxed">{t.duaSentence}</p>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-4">
                {[
                  { icon: <HardDrive className="w-4 h-4" />, title: t.lightOnly, desc: t.veryLight },
                  { icon: <WifiOff className="w-4 h-4" />, title: t.offline, desc: t.worksOffline },
                  { icon: <Bell className="w-4 h-4" />, title: t.evenClosed, desc: t.alwaysNotify },
                ].map((f, i) => (
                  <div key={i} className={`${glassClass} rounded-xl p-3 text-center`}>
                    <div className="w-8 h-8 mx-auto rounded-full bg-emerald-500/20 flex items-center justify-center mb-1.5 text-emerald-500">{f.icon}</div>
                    <p className="text-xs font-bold">{f.title}</p>
                    <p className={`text-[10px] ${textFaint}`}>{f.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative flex justify-center lg:justify-end">
              <div className="relative">
                <div className="w-[200px] h-[200px] rounded-[1.5rem] bg-white p-4 shadow-2xl border border-zinc-200">
                  <div className="w-full h-full rounded-xl bg-black flex items-center justify-center relative overflow-hidden">
                    <div className="w-full h-full p-2 bg-white flex items-center justify-center">
                      {device.pageUrl && (
                        <QRCode
                          value={device.pageUrl}
                          size={168}
                          bgColor="#ffffff"
                          fgColor="#000000"
                          style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                        />
                      )}
                    </div>
                  </div>
                </div>
                <div className={`absolute -bottom-3 -right-3 ${glassDarkClass} rounded-full px-3 py-1.5 flex items-center gap-2 shadow-xl border`}>
                  <div className={`w-2 h-2 rounded-full ${isInstalled ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`} />
                  <span className="text-[11px] font-bold">{isInstalled ? (language === "ar" ? "مثبت ✓" : "Installed ✓") : t.scanToDownload}</span>
                </div>
                {isInstalled && (
                  <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg animate-pulse">
                    <Check className="w-5 h-5 text-black" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      </>)}

      {/* Footer */}
      <footer className={`relative z-10 border-t ${borderColor} pt-10 pb-24 sm:pb-10`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center">
              <Moon className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-sm">
                {t.appName} {isInstalled && `✓ ${language === "ar" ? "مثبت" : "Installed"}`}
              </p>
              <p className={`text-[11px] ${textFaint} flex items-center gap-1`}>
                <Heart className="w-3 h-3 text-red-400" />
                {t.duaSentence}
              </p>
            </div>
          </div>
          <div className={`flex items-center gap-6 text-xs ${textFaint}`}>
            <span>{t.footerRights}</span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3 h-3" />
              {isInstalled ? t.footerInstalled : t.footerWorld}
            </span>
          </div>
        </div>
      </footer>

      {/* Download & Install Modal */}
      {/* Permissions wizard - المستخدم يمنح الموافقات قبل تفعيل المنبه */}
      {showPermWizard && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
          <div className={`relative w-full max-w-md ${isDark ? "glass-dark" : "bg-white border border-zinc-200 shadow-2xl"} rounded-[2rem] p-7 max-h-[90vh] overflow-y-auto`}>
            <button onClick={() => setShowPermWizard(false)} className={`absolute top-5 ${isRTL ? "left-5" : "right-5"} w-8 h-8 rounded-full ${isDark ? "bg-white/10" : "bg-zinc-100"} flex items-center justify-center hover:bg-white/20 transition`}>
              <X className="w-4 h-4" />
            </button>
            <div className="text-center mb-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
                <ShieldCheck className="w-8 h-8 text-black" />
              </div>
              <h3 className="text-xl font-bold mb-2">{t.permWizardTitle}</h3>
              <p className={`text-sm ${textMuted} leading-relaxed`}>{t.permWizardDesc}</p>
            </div>
            <PermissionsPanel t={t as unknown as Record<string, string>} dark={isDark} rtl={isRTL} />
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                onClick={() => setShowPermWizard(false)}
                className={`h-12 rounded-full ${glassClass} font-semibold text-sm hover:bg-white/10 transition`}
              >
                {t.permWizardLater}
              </button>
              <button
                disabled={permChecking}
                onClick={async () => {
                  setPermChecking(true);
                  try {
                    const crit = await checkCritical();
                    if (crit.ok) {
                      setShowPermWizard(false);
                      await handleSetAlarm();
                    }
                  } finally {
                    setPermChecking(false);
                  }
                }}
                className="h-12 rounded-full bg-emerald-500 text-black font-bold text-sm hover:bg-emerald-400 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {permChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {t.permWizardActivate}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDownloadModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
          <div className={`relative w-full max-w-md ${isDark ? "glass-dark" : "bg-white border border-zinc-200 shadow-2xl"} rounded-[2rem] p-7 max-h-[90vh] overflow-y-auto`}>
            <button onClick={closeDownloadModal} aria-label={language === "ar" ? "إغلاق" : "Close"} className={`absolute top-5 ${isRTL ? "left-5" : "right-5"} w-8 h-8 rounded-full ${isDark ? "bg-white/10" : "bg-zinc-100"} flex items-center justify-center hover:bg-white/20 transition`}>
              <X className="w-4 h-4" />
            </button>

            <div className="text-center">
              {apkDownloading || apkDownloaded || apkError ? (
                <>
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center mb-5 shadow-lg shadow-emerald-500/20">
                    {apkDownloaded ? <Check className="w-8 h-8 text-black" /> : apkError ? <X className="w-8 h-8 text-black" /> : <div className="w-8 h-8 border-[3px] border-black/30 border-t-black rounded-full animate-spin" />}
                  </div>
                  <h3 className="text-xl font-bold mb-2">{apkDownloaded ? t.apkDownloadedTitle : apkError ? t.apkError : t.apkDownloading}</h3>
                  {apkDownloading && !apkDownloaded && !apkError && (
                    <div className="space-y-3 mt-4">
                      {apkInfo?.available && (
                        <p className={`text-[11px] ${textFaint}`}>
                          {t.apkVersion}: {apkInfo.version} • {t.apkSize}: {apkInfo.sizeLabel}
                        </p>
                      )}
                    </div>
                  )}
                  {apkDownloaded && (
                    <div className="mt-4 space-y-3">
                      <p className={`text-sm ${textMuted} leading-relaxed`}>{t.apkDownloadedDesc}</p>
                      <div className={`${glassClass} rounded-2xl p-4 space-y-3 ${isRTL ? "text-right" : "text-left"}`}>
                        {[
                          { n: "1", title: t.apkStep1Title, desc: t.apkStep1Desc },
                          { n: "2", title: t.apkStep2Title, desc: t.apkStep2Desc },
                          { n: "3", title: t.apkStep3Title, desc: t.apkStep3Desc },
                        ].map((s) => (
                          <div key={s.n} className="flex items-start gap-3">
                            <div className="w-7 h-7 rounded-full bg-emerald-500 text-black font-black text-xs flex items-center justify-center shrink-0">{s.n}</div>
                            <div>
                              <p className="text-xs font-bold">{s.title}</p>
                              <p className={`text-[11px] ${textFaint}`}>{s.desc}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                      <a href="/downloads/hatsally.apk" download="hatsally.apk" className="block text-xs text-emerald-500 underline">
                        {language === "ar" ? "لم يبدأ التنزيل؟ اضغط هنا" : "Download didn't start? Tap here"}
                      </a>
                      <button onClick={closeDownloadModal} className="w-full h-12 rounded-full bg-white text-black font-bold border border-zinc-200">
                        {language === "ar" ? "حسناً" : "OK"}
                      </button>
                    </div>
                  )}
                  {apkError && !apkDownloading && (
                    <div className="mt-4 space-y-3">
                      {(!apkInfo || !apkInfo.available) && <p className={`text-[11px] ${textFaint}`}>{t.apkPreparing}</p>}
                      <button onClick={() => void handleDownloadAPK()} className="w-full h-12 rounded-full bg-emerald-500 text-black font-bold">
                        {t.apkRetry}
                      </button>
                      <a
                        href={APK_RELEASE_URL}
                        className={`w-full h-12 rounded-full ${glassClass} font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/10 transition`}
                      >
                        <Download className="w-4 h-4" />
                        {t.apkReleaseLink}
                      </a>
                      <button
                        onClick={() => {
                          setApkError(null);
                          setApkDownloaded(false);
                        }}
                        className="text-xs underline opacity-60"
                      >
                        {t.installOptions}
                      </button>
                    </div>
                  )}
                </>
              ) : installStep === "success" ? (
                <>
                  <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500 flex items-center justify-center mb-5 shadow-lg shadow-emerald-500/30 animate-pulse">
                    <Check className="w-10 h-10 text-black" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">{t.successTitle}</h3>
                  <p className={`text-sm ${textMuted} mb-6 leading-relaxed`}>
                    {t.successDesc1}
                    <br />
                    <span className="text-emerald-600 font-bold">
                      {t.successDesc2} {alarmTime} {language === "ar" ? `يا ${userName || "بطل الفجر"}` : userName || "Fajr Hero"}
                    </span>
                  </p>
                  <div className={`${glassClass} rounded-2xl p-4 text-right space-y-3 mb-4`}>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
                        <Smartphone className="w-4 h-4 text-emerald-500" />
                      </div>
                      <div className={isRTL ? "text-right" : "text-left"}>
                        <p className="text-xs font-bold">{t.findIcon}</p>
                        <p className={`text-[11px] ${textFaint}`}>{t.onHomeScreen}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <WifiOff className="w-4 h-4 text-blue-500" />
                      </div>
                      <div className={isRTL ? "text-right" : "text-left"}>
                        <p className="text-xs font-bold">{t.worksWithoutNet}</p>
                        <p className={`text-[11px] ${textFaint}`}>{t.alarmWorksOffline}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center">
                        <Bell className="w-4 h-4 text-amber-500" />
                      </div>
                      <div className={isRTL ? "text-right" : "text-left"}>
                        <p className="text-xs font-bold">{t.notifyEvenClosed}</p>
                        <p className={`text-[11px] ${textFaint}`}>{t.notifyDesc}</p>
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 mt-2">
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-200 leading-relaxed text-center flex items-center justify-center gap-1">
                        <Heart className="w-3 h-3" />
                        {t.duaSentence}
                      </p>
                    </div>
                  </div>
                  <button onClick={() => setShowDownloadModal(false)} className="w-full h-12 rounded-full bg-white text-black font-bold border border-zinc-200">
                    {t.excellentOpen}
                  </button>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center mb-5 shadow-lg shadow-emerald-500/20">
                    {installStep === "installing" ? <div className="w-8 h-8 border-3 border-black/30 border-t-black rounded-full animate-spin" /> : <Download className="w-8 h-8 text-black" />}
                  </div>
                  <h3 className="text-xl font-bold mb-2">{installStep === "installing" ? t.installingTitle : t.downloadModalTitle}</h3>
                  <p className={`text-sm ${textMuted} mb-2`}>{installStep === "installing" ? t.installingDesc : `${t.downloadModalDesc} ${alarmTime}`}</p>
                  <p className="text-[11px] text-emerald-600 mb-6 flex items-center justify-center gap-1">
                    <Heart className="w-3 h-3" />
                    {t.duaSentence}
                  </p>

                  {installStep === "idle" && (
                    <div className="space-y-3">
                      {!isNativeApp && device.android && (
                        <button
                          onClick={() => openNativeAppOr(() => void handleDownloadAPK())}
                          className={`w-full h-12 rounded-2xl ${isDark ? "bg-white/10 hover:bg-white/15 border border-white/15" : "bg-zinc-100 hover:bg-zinc-200 border border-zinc-200"} font-bold text-sm flex items-center justify-center gap-2 transition`}
                        >
                          <Smartphone className="w-4 h-4 text-emerald-500" />
                          {t.openAppBtn}
                        </button>
                      )}
                      {isNativeApp ? (
                        <div className={`w-full p-4 rounded-2xl ${isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"} border text-center`}>
                          <div className="flex items-center justify-center gap-2 mb-2">
                            <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center">
                              <Check className="w-4 h-4 text-black" />
                            </div>
                            <p className="text-xs font-bold">{t.nativeRunningTitle}</p>
                          </div>
                          <p className="text-[10px] opacity-70 leading-relaxed">{t.nativeRunningDesc}</p>
                        </div>
                      ) : !device.ios ? (
                        <>
                          <button onClick={() => void handleDownloadAPK()} className="w-full rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-black font-bold p-4 hover:shadow-[0_0_25px_rgba(16,185,129,0.4)] transition shadow-lg">
                            <div className="flex items-center justify-center gap-2">
                              <Download className="w-5 h-5" />
                              {t.apkOptionTitle}
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/15">APK</span>
                            </div>
                            <p className="text-[11px] font-semibold opacity-80 mt-1">{t.apkOptionDesc}</p>
                            <p className="text-[10px] opacity-70 mt-1">
                              {apkInfo?.available ? `${t.apkVersion}: ${apkInfo.version} • ${t.apkSize}: ${apkInfo.sizeLabel}` : t.apkBuildStatus}
                            </p>
                          </button>
                          <div className="flex items-center gap-3 opacity-60">
                            <div className={`flex-1 h-px ${isDark ? "bg-white/15" : "bg-zinc-300"}`} />
                            <span className="text-[11px]">{t.orDivider}</span>
                            <div className={`flex-1 h-px ${isDark ? "bg-white/15" : "bg-zinc-300"}`} />
                          </div>
                        </>
                      ) : null}

                      {!isNativeApp && (
                        <>
                          <button onClick={handleInstallApp} className={`w-full h-14 rounded-2xl ${isDark ? "bg-white/10 hover:bg-white/15 border border-white/15" : "bg-zinc-100 hover:bg-zinc-200 border border-zinc-200"} font-bold flex items-center justify-center gap-3 transition shadow`}>
                            <Smartphone className="w-5 h-5" />
                            {t.pwaOptionTitle}
                          </button>
                          <p className={`text-[10px] ${textFaint} -mt-1`}>{t.pwaOptionDesc}</p>
                        </>
                      )}

                      <div className="pt-2">
                        <p className={`text-[11px] ${textFaint} mb-3`}>{t.manualMethod}</p>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className={`${glassClass} rounded-xl p-3 ${isRTL ? "text-right" : "text-left"}`}>
                            <p className="font-bold flex items-center gap-1">
                              <span>🤖</span> {t.android}
                            </p>
                            <p className={`${textFaint} mt-1 leading-relaxed`}>{t.androidDesc}</p>
                          </div>
                          <div className={`${glassClass} rounded-xl p-3 ${isRTL ? "text-right" : "text-left"}`}>
                            <p className="font-bold flex items-center gap-1">
                              <span>🍎</span> {t.iphone}
                            </p>
                            <p className={`${textFaint} mt-1 leading-relaxed`}>{t.iphoneDesc}</p>
                          </div>
                        </div>
                      </div>

                      <div className={`pt-3 flex items-center justify-center gap-2 text-[11px] ${textFaint}`}>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {t.safe}
                      </div>
                    </div>
                  )}

                  {installStep === "installing" && (
                    <div className="space-y-4">
                      <div className={`w-full h-2 ${isDark ? "bg-white/10" : "bg-zinc-200"} rounded-full overflow-hidden`}>
                        <div className="h-full bg-emerald-400 rounded-full animate-pulse" style={{ width: "70%" }} />
                      </div>
                      <div className={`${glassClass} rounded-xl p-3 ${isRTL ? "text-right" : "text-left"}`}>
                        <p className="text-xs font-bold flex items-center gap-2">
                          <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                          {t.installingProgress}
                        </p>
                        <p className={`text-[11px] ${textFaint} mt-2`}>{t.willAppearSoon}</p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}


      {/* شريط تنقل سفلي للجوال — نفس صفحات التطبيق */}
      <nav aria-label={language === "ar" ? "صفحات التطبيق" : "App pages"} className={`fixed bottom-0 inset-x-0 z-40 sm:hidden border-t ${borderColor} ${isDark ? "bg-black/85" : "bg-white/90"} backdrop-blur-xl`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid grid-cols-4">
          {appTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => goToTab(tab.id)}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-bold transition ${activeTab === tab.id ? "text-emerald-500" : textFaint}`}
            >
              {tab.icon}
              <span className="whitespace-nowrap">{tab.label}</span>
              {tab.id === "alarm" && isAlarmActive && <span className="absolute top-1.5 end-1/2 translate-x-3 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
            </button>
          ))}
        </div>
      </nav>

      <canvas ref={canvasRef} className="hidden" />
      {alarmStage !== "idle" && (
        <AlarmOverlay
          stage={alarmStage as OverlayStage}
          language={language}
          tr={tr}
          name={userName}
          demo={isDemo}
          native={isNativeApp}
          now={currentTime}
          ringSeconds={timeSinceRinging}
          snoozeUntil={snoozeUntil}
          snoozeMs={snoozeDurationMs(isDemo && fastMode)}
          canSnooze={snoozeCount < MAX_SNOOZES}
          soundBlocked={soundBlocked && !!soundLevel && webSound && !muted}
          onEnableSound={() => {
            if (soundLevel) void siren().play(soundLevel).then((ok) => setSoundBlocked(!ok));
          }}
          onWakeUp={handleWakeUp}
          onSnooze={handleSnooze}
          onEndDemo={endDemo}
          onDone={dismissSuccess}
          tasks={verificationTasks}
          taskIndex={currentVerificationIndex}
          attachVideo={attachVideo}
          cameraOpen={isCameraOpen}
          cameraError={cameraPermissionError ? cameraErrorCode : null}
          capturedImage={capturedImage}
          analyzing={aiAnalyzing}
          result={aiResult}
          onOpenCamera={() => void openCamera(verificationTasks[currentVerificationIndex]?.id)}
          onCloseCamera={stopCamera}
          onCapture={capturePhoto}
          onConfirm={handleConfirmCapture}
          onRetake={() => {
            setCapturedImage(null);
            setAiResult(null);
            setAiAnalyzing(false);
          }}
          onFileUpload={handleFileUpload}
        />
      )}

      {/* لوحة الأذكار الأربعون — عدّاد تسبيح دائري حتى ١٠٠ مع رسائل تحفيزية */}
      {reader === "quran" && <QuranReader language={language} onClose={closeReader} />}
      {reader === "nawawi" && <NawawiReader language={language} onClose={closeReader} />}
      <NewYearOpening
        language={language}
        onSetAlarm={() => goToTab("alarm")}
        onReadQuran={() => setReader("quran")}
      />
            <FatwaOnEntry language={language} dark={isDark} />

      {/* رسالة «ما الجديد» بعد أي تحديث — تظهر مرة واحدة لكل نسخة */}
      {showWhatsNew && whatsNewNotes.length > 0 && (
        <div className="fixed inset-0 z-[115] flex items-end justify-center p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="whatsnew-title" dir={isRTL ? "rtl" : "ltr"}>
          <button aria-label={t.whatsNewClose} onClick={closeWhatsNew} className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
          <div className={`relative w-full max-w-md ${isDark ? "glass-dark" : "bg-white border border-zinc-200 shadow-2xl"} rounded-[2rem] p-6 animate-dhikr-in`}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-xl shadow-lg shadow-emerald-500/25">🎉</div>
              <div>
                <h2 id="whatsnew-title" className="text-lg font-black leading-tight">{t.whatsNewTitle}</h2>
                <p className={`text-[11px] ${textFaint}`}>{t.appUpdatedDesc} • v{appVersion}</p>
              </div>
            </div>
            <div className="max-h-[45vh] space-y-4 overflow-y-auto pe-1">
              {whatsNewNotes.map((note) => (
                <div key={note.version}>
                  <p className="text-xs font-black text-emerald-500 mb-1.5">v{note.version}</p>
                  <ul className="space-y-1.5">
                    {(language === "ar" ? note.ar : note.en).map((item) => (
                      <li key={item} className="flex items-start gap-2 text-[13px] leading-relaxed">
                        <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <button onClick={closeWhatsNew} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 font-black text-sm text-black shadow-lg shadow-emerald-500/25 hover:scale-[1.01] transition">
              <Check className="w-4 h-4" />
              {t.whatsNewClose}
            </button>
          </div>
        </div>
      )}

      <DhikrPanel open={showDhikr} onClose={() => setShowDhikr(false)} language={language} />
    </div>
  );
}
