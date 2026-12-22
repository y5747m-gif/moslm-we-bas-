/**
 * جلسة الرنين (نسخة المتصفح)
 * ------------------------------------------------------------------
 * تُحفظ في localStorage أثناء الرنين/الغفوة/التحقق، حتى لا يُسكت المنبه
 * بإعادة تحميل الصفحة أو إغلاقها ثم فتحها من جديد.
 * دوال خالصة قابلة للاختبار: scripts/session-test.ts
 */

export type RingStage = "ringing" | "annoying" | "extreme";
export type SessionStage = RingStage | "verification" | "snoozed";

export interface AlarmSession {
  stage: SessionStage;
  /** بداية الرنين الحالي (تُضبط من جديد بعد الغفوة) */
  startedAt: number;
  /** أول رنين لهذا الموعد */
  firstRingAt: number;
  snoozeCount: number;
  /** 0 إن لم تكن في غفوة */
  snoozeUntil: number;
  verificationIndex: number;
}

export const SESSION_KEY = "hatsally-session";
/** بعد 3 ساعات من أول رنين لا نعيد إحياء الجلسة (نفس حد المحرك الأصلي) */
export const SESSION_MAX_AGE_MS = 3 * 60 * 60 * 1000;
export const MAX_SNOOZES = 1;

const STAGES: SessionStage[] = ["ringing", "annoying", "extreme", "verification", "snoozed"];

/** توقيت التصعيد بالثواني. «التجربة السريعة» للعرض فقط، لا للمنبه الحقيقي. */
export function escalationTimes(fast: boolean): { annoying: number; extreme: number } {
  return fast ? { annoying: 15, extreme: 30 } : { annoying: 5 * 60, extreme: 10 * 60 };
}

export function stageForElapsed(elapsedSeconds: number, fast: boolean): RingStage {
  const { annoying, extreme } = escalationTimes(fast);
  if (elapsedSeconds >= extreme) return "extreme";
  if (elapsedSeconds >= annoying) return "annoying";
  return "ringing";
}

export function snoozeDurationMs(fast: boolean): number {
  return fast ? 10_000 : 5 * 60_000;
}

function isCount(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/** يقرأ الجلسة المحفوظة ويرفض الفاسدة أو القديمة. */
export function parseSession(raw: string | null | undefined, now: number): AlarmSession | null {
  if (!raw) return null;
  let s: Partial<AlarmSession>;
  try {
    s = JSON.parse(raw) as Partial<AlarmSession>;
  } catch {
    return null;
  }
  if (!s || !STAGES.includes(s.stage as SessionStage)) return null;
  if (![s.startedAt, s.firstRingAt, s.snoozeCount, s.snoozeUntil, s.verificationIndex].every(isCount)) return null;
  const session = s as AlarmSession;
  if (now - session.firstRingAt > SESSION_MAX_AGE_MS) return null;
  return session;
}

/** الحالة التي يجب أن نكون عليها الآن (غفوة انتهت ← رنين من جديد). */
export function resumeSession(s: AlarmSession, now: number): AlarmSession {
  if (s.stage === "snoozed" && now >= s.snoozeUntil) {
    return { ...s, stage: "ringing", startedAt: now, snoozeUntil: 0 };
  }
  if (s.stage === "ringing" || s.stage === "annoying" || s.stage === "extreme") {
    const elapsed = (now - s.startedAt) / 1000;
    return { ...s, stage: stageForElapsed(elapsed, false) };
  }
  return s;
}
