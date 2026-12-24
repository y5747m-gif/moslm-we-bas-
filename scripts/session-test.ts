/**
 * اختبار جلسة الرنين (الاستئناف بعد إعادة التحميل، التصعيد، ترحيل جلسات الغفوة القديمة)
 * تشغيل: npx tsx scripts/session-test.ts
 */
import {
  parseSession,
  resumeSession,
  stageForElapsed,
  SESSION_MAX_AGE_MS,
  type AlarmSession,
} from "../lib/alarmSession";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name} ${extra}`);
  }
}

const NOW = new Date("2026-12-21T05:00:00").getTime();
const session = (over: Partial<AlarmSession> = {}): AlarmSession => ({
  stage: "ringing",
  startedAt: NOW,
  firstRingAt: NOW,
  verificationIndex: 0,
  ...over,
});

console.log("🧪 alarm session tests:");

check("التصعيد الحقيقي: لطيف ثم مزعج بعد 5 دقائق", stageForElapsed(299, false) === "ringing" && stageForElapsed(300, false) === "annoying");
check("التصعيد الحقيقي: كابوس بعد 10 دقائق", stageForElapsed(600, false) === "extreme");
check("التجربة السريعة: 15 و30 ثانية", stageForElapsed(15, true) === "annoying" && stageForElapsed(30, true) === "extreme");
// لا غفوة بعد اليوم: جلسة غفوة محفوظة من نسخة قديمة تتحول فوراً إلى رنين
{
  const legacy = { stage: "snoozed", startedAt: NOW, firstRingAt: NOW, snoozeCount: 1, snoozeUntil: NOW + 300_000, verificationIndex: 0 };
  const migrated = parseSession(JSON.stringify(legacy), NOW + 60_000);
  check("ترحيل: جلسة غفوة قديمة (غير منتهية) تتحول لرنين فوراً", migrated?.stage === "ringing" && migrated.startedAt === NOW + 60_000);
  check("ترحيل: جلسة غفوة قديمة منتهية العمر تُهمل", parseSession(JSON.stringify(legacy), NOW + SESSION_MAX_AGE_MS + 1) === null);
}

check("جلسة صالحة تُقرأ", parseSession(JSON.stringify(session()), NOW + 1000)?.stage === "ringing");
check("جلسة أقدم من 3 ساعات تُهمل", parseSession(JSON.stringify(session()), NOW + SESSION_MAX_AGE_MS + 1) === null);
check("JSON فاسد يُهمل", parseSession("{oops", NOW) === null);
check("مرحلة غير معروفة تُهمل", parseSession(JSON.stringify(session({ stage: "idle" as never })), NOW) === null);
check("قيم ناقصة تُهمل", parseSession(JSON.stringify({ stage: "ringing" }), NOW) === null);

check(
  "إعادة التحميل أثناء الرنين تُكمل التصعيد",
  resumeSession(session(), NOW + 11 * 60_000).stage === "extreme",
);
check(
  "التحقق يبقى تحققاً بعد إعادة التحميل",
  resumeSession(session({ stage: "verification", verificationIndex: 2 }), NOW + 60_000).verificationIndex === 2,
);

console.log(`\n📊 ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
