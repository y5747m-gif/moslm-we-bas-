/**
 * جلسة الرنين (نسخة المتصفح)
 * ------------------------------------------------------------------
 * تُحفظ في localStorage أثناء الرنين/التحقق، حتى لا يُسكت المنبه
 * بإعادة تحميل الصفحة أو إغلاقها ثم فتحها من جديد.
 * لا غفوة في التطبيق إطلاقاً: الرنين لا يتوقف إلا بإكمال الصور الثلاث.
 * دوال خالصة قابلة للاختبار: scripts/session-test.ts
 */

export type RingStage = "ringing" | "annoying" | "extreme";
export type SessionStage = RingStage | "verification";

export interface AlarmSession {
  stage: SessionStage;
  /** بداية الرنين الحالي */
  startedAt: number;
  /** أول رنين لهذا الموعد */
  firstRingAt: number;
  verificationIndex: number;
}

export const SESSION_KEY = "hatsally-session";
/** بعد 3 ساعات من أول رنين لا نعيد إحياء الجلسة (نفس حد المحرك الأصلي) */
export const SESSION_MAX_AGE_MS = 3 * 60 * 60 * 1000;

const STAGES: SessionStage[] = ["ringing", "annoying", "extreme", "verification"];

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

function isCount(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/** يقرأ الجلسة المحفوظة ويرفض الفاسدة أو القديمة. */
export function parseSession(raw: string | null | undefined, now: number): AlarmSession | null {
  if (!raw) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const rawStage = parsed.stage as string | undefined;

  // ترحيل من نسخ أقدم (قبل 5.9.0): جلسة غفوة محفوظة تتحول فوراً إلى رنين.
  // الغفوة أُلغيت نهائياً فلا يجوز أن تُبقي جلسة قديمة الهاتفَ صامتاً أبداً.
  if (rawStage === "snoozed") {
    if (![parsed.startedAt, parsed.firstRingAt, parsed.verificationIndex].every(isCount)) return null;
    const firstRingAt = parsed.firstRingAt as number;
    if (now - firstRingAt > SESSION_MAX_AGE_MS) return null;
    return {
      stage: "ringing",
      startedAt: now,
      firstRingAt,
      verificationIndex: parsed.verificationIndex as number,
    };
  }

  if (!STAGES.includes(rawStage as SessionStage)) return null;
  if (![parsed.startedAt, parsed.firstRingAt, parsed.verificationIndex].every(isCount)) return null;
  const session: AlarmSession = {
    stage: rawStage as SessionStage,
    startedAt: parsed.startedAt as number,
    firstRingAt: parsed.firstRingAt as number,
    verificationIndex: parsed.verificationIndex as number,
  };
  if (now - session.firstRingAt > SESSION_MAX_AGE_MS) return null;
  return session;
}

/** الحالة التي يجب أن نكون عليها الآن (استئناف التصعيد من وقت الرنين). */
export function resumeSession(s: AlarmSession, now: number): AlarmSession {
  if (s.stage === "ringing" || s.stage === "annoying" || s.stage === "extreme") {
    const elapsed = (now - s.startedAt) / 1000;
    return { ...s, stage: stageForElapsed(elapsed, false) };
  }
  return s;
}
