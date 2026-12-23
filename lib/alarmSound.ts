/**
 * صفارة المنبه (نسخة المتصفح) 🔊
 * ------------------------------------------------------------------
 * نولّد نغمات حلقية (WAV) ونشغّلها بعنصر <audio> واحد بخاصية loop:
 *  - لا تعتمد على مؤقتات JavaScript (لا تتوقف في التبويب الخلفي)
 *  - تعمل في آيفون حتى مع مفتاح الصامت (بعكس Web Audio)
 *  - لو أوقفها شيء (مكالمة، سماعة، زر الإيقاف) تعود للتشغيل
 * المتصفح لا يسمح بالصوت قبل أول لمسة، لذلك prime() تُستدعى داخل لمسة
 * و play() تُبلغ الواجهة إن حُجب الصوت لتطلب لمسة.
 */

export type SirenLevel = "gentle" | "annoying" | "extreme" | "verify";

/** نغمات المنبه التي يختارها المستخدم من الإعدادات (نفس المعرّفات في تطبيق أندرويد). */
export type AlarmToneId = "default" | "bells" | "classic" | "warm" | "urgent" | "custom";

export const ALARM_TONE_IDS: AlarmToneId[] = ["default", "bells", "classic", "warm", "urgent", "custom"];

export function isAlarmToneId(v: unknown): v is AlarmToneId {
  return typeof v === "string" && (ALARM_TONE_IDS as string[]).includes(v);
}

const RATE = 22050;

type Wave = "sine" | "square" | "bell";

function addTone(
  out: Float32Array,
  start: number,
  duration: number,
  freq: number | ((t: number) => number),
  wave: Wave,
  decay = 0,
) {
  const from = Math.floor(start * RATE);
  const length = Math.floor(duration * RATE);
  let phase = 0;
  for (let i = 0; i < length && from + i < out.length; i += 1) {
    const t = i / RATE;
    phase += (2 * Math.PI * (typeof freq === "function" ? freq(t) : freq)) / RATE;
    let v = Math.sin(phase);
    if (wave === "square") v = v >= 0 ? 0.85 : -0.85;
    else if (wave === "bell") v = 0.7 * v + 0.2 * Math.sin(phase * 2.76) + 0.1 * Math.sin(phase * 5.4);
    // تنعيم الأطراف لمنع «الطقطقة»
    const edge = Math.max(0, Math.min(1, t / 0.004, (duration - t) / 0.012));
    out[from + i] += v * edge * (decay ? Math.exp(-t * decay) : 1);
  }
}

/** طول كل حلقة ونغماتها وأقصى شدة لها. النغمة المختارة تلوّن المرحلة الهادئة الأولى، ثم يتصاعد الإزعاج بنفسه. */
function renderLoop(level: SirenLevel, tone: AlarmToneId = "default"): Float32Array {
  const seconds = { gentle: 2.4, annoying: 1.6, extreme: 1.2, verify: 1.5 }[level];
  const peak = tone === "urgent" && level === "gentle" ? 1 : { gentle: 0.95, annoying: 0.98, extreme: 1, verify: 0.6 }[level];
  const out = new Float32Array(Math.round(seconds * RATE));
  if (level === "gentle") {
    if (tone === "bells") {
      // أجراس فجر عالية متتابعة
      for (const base of [0, 1.2]) {
        [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) => addTone(out, base + i * 0.16, 0.55, f, "bell", 3));
      }
    } else if (tone === "classic") {
      // نبضات منبه كلاسيكية منتظمة
      for (let i = 0; i < 8; i += 1) addTone(out, i * 0.3, 0.14, 880, "square");
    } else if (tone === "warm") {
      // نغمة دافئة منخفضة: أوتار ساين طويلة متداخلة
      for (const base of [0, 1.2]) {
        [392, 523.25, 659.25].forEach((f) => addTone(out, base, 1.05, f, "sine", 1.2));
      }
    } else if (tone === "urgent") {
      // نبضات سريعة قوية منذ البداية
      for (let i = 0; i < 12; i += 1) addTone(out, i * 0.2, 0.1, 1567.98, "square");
    } else {
      for (const base of [0, 1.1]) {
        [783.99, 987.77, 1318.51].forEach((f, i) => addTone(out, base + i * 0.22, 0.6, f, "bell", 4));
      }
    }
  } else if (level === "annoying") {
    for (let i = 0; i < 4; i += 1) addTone(out, i * 0.2, 0.12, 1760, "square");
    for (let i = 0; i < 4; i += 1) addTone(out, 0.88 + i * 0.17, 0.11, 2093, "square");
  } else if (level === "extreme") {
    addTone(out, 0, 0.6, (t) => 700 + (2000 * t) / 0.6, "square");
    addTone(out, 0.6, 0.6, (t) => 2700 - (2000 * t) / 0.6, "square");
  } else {
    addTone(out, 0, 0.14, 987.77, "sine");
    addTone(out, 0.2, 0.14, 1318.51, "sine");
    addTone(out, 0.75, 0.14, 987.77, "sine");
    addTone(out, 0.95, 0.14, 1318.51, "sine");
  }
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < out.length; i += 1) out[i] *= peak / (max || 1);
  return out;
}

function toWav(samples: Float32Array): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) view.setInt16(44 + i * 2, Math.round(samples[i] * 32767), true);
  return new Blob([buffer], { type: "audio/wav" });
}

export class Siren {
  private el: HTMLAudioElement | null = null;
  private urls = new Map<string, string>();
  private level: SirenLevel | null = null;
  private tone: AlarmToneId = "default";
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private primed = false;
  private customUrl: string | null = null;

  /** ملف نغمة المستخدم (نسخة المتصفح). null = لا توجد نغمة، فيُستخدم الصوت الافتراضي. */
  setCustomSource(file: Blob | null): void {
    const old = this.customUrl;
    this.customUrl = file ? URL.createObjectURL(file) : null;
    if (this.tone === "custom" && this.level && this.el) {
      this.el.src = this.url(this.level);
      this.ensure();
    }
    if (old) URL.revokeObjectURL(old);
  }

  /** اختر نغمة المنبه من الإعدادات. إن كان المنبه يرنّ الآن تُعاد النغمة فوراً. */
  setTone(tone: AlarmToneId): void {
    if (!isAlarmToneId(tone) || tone === this.tone) {
      if (isAlarmToneId(tone)) this.tone = tone;
      return;
    }
    this.tone = tone;
    // حرّر الحلقات القديمة حتى تُولَّد بنغماتها الجديدة عند الحاجة
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    if (this.level && this.el) this.el.src = this.url(this.level);
  }

  getTone(): AlarmToneId {
    return this.tone;
  }

  private element(): HTMLAudioElement {
    if (!this.el) {
      const el = new Audio();
      el.loop = true;
      el.preload = "auto";
      el.addEventListener("pause", () => {
        // أوقفه شيء خارجي والرنين ما زال مطلوباً؟ أعده
        if (this.level) setTimeout(() => this.ensure(), 400);
      });
      this.el = el;
    }
    return this.el;
  }

  private url(level: SirenLevel): string {
    // نغمة المستخدم تبقى طوال الرنين. التحقق بالتصوير له نغمته الهادئة ليُسمع النداء.
    if (this.tone === "custom" && this.customUrl && level !== "verify") return this.customUrl;
    const key = `${this.tone}:${level}`;
    let url = this.urls.get(key);
    if (!url) {
      url = URL.createObjectURL(toWav(renderLoop(level, this.tone)));
      this.urls.set(key, url);
    }
    return url;
  }

  /** استدعِها داخل لمسة المستخدم ليُسمح بالتشغيل لاحقاً (خصوصاً في آيفون). */
  prime(): void {
    if (this.primed || this.level) return;
    const el = this.element();
    el.src = this.url("gentle");
    el.muted = true;
    el.play()
      .then(() => {
        this.primed = true;
        if (!this.level) el.pause();
        el.muted = false;
      })
      .catch(() => {
        el.muted = false;
      });
  }

  /** يُرجع false فقط إذا حجب المتصفح الصوت (يلزم لمسة). */
  async play(level: SirenLevel): Promise<boolean> {
    const el = this.element();
    const url = this.url(level);
    this.level = level;
    el.muted = false;
    if (el.src !== url) el.src = url;
    else if (!el.paused) return true;
    try {
      await el.play();
      this.primed = true;
      try {
        navigator.mediaSession?.setActionHandler("pause", () => {});
        navigator.mediaSession?.setActionHandler("stop", () => {});
      } catch {
        /* اختياري */
      }
      return true;
    } catch (error) {
      const name = (error as DOMException)?.name;
      // ملف المستخدم لا يعمل؟ لا نصمت: نكمل بالصوت الافتراضي
      if (name === "NotSupportedError" && el.src === this.customUrl && this.level === level) {
        this.setCustomSource(null);
        return this.play(level);
      }
      return name !== "NotAllowedError";
    }
  }

  /** أعد التشغيل إن توقف وهو مطلوب (بعد العودة للتطبيق مثلاً). */
  ensure(): void {
    if (this.level && this.el?.paused) void this.el.play().catch(() => {});
  }

  /** خفض مؤقت ليُسمع النداء بالاسم (آيفون يتجاهل volume). */
  duck(ms = 4500): void {
    if (!this.el || !this.level) return;
    this.el.volume = 0.35;
    if (this.duckTimer) clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => {
      if (this.el) this.el.volume = 1;
    }, ms);
  }

  stop(): void {
    this.level = null;
    if (this.duckTimer) clearTimeout(this.duckTimer);
    if (this.el) {
      this.el.pause();
      this.el.volume = 1;
    }
    try {
      navigator.mediaSession?.setActionHandler("pause", null);
      navigator.mediaSession?.setActionHandler("stop", null);
    } catch {
      /* اختياري */
    }
  }
}

export const VIBRATION: Record<SirenLevel, number[]> = {
  gentle: [900, 500, 900, 500, 1200],
  annoying: [500, 200, 500, 200, 1000, 200, 500],
  extreme: [1000, 150, 1000, 150, 1000, 150],
  verify: [300, 300, 300],
};
