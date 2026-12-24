package com.hatsally.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.UserManager;

import java.io.File;
import java.util.Calendar;

/**
 * مخزن المنبه الأصلي 🗄 (SharedPreferences)
 * ------------------------------------------------------------------
 * لماذا هذا الملف؟
 * إعدادات المنبه كانت تعيش داخل localStorage الخاص بالـ WebView فقط،
 * فإذا أُغلق التطبيق أو قُتل العملية لا يبقى لدى النظام أي شيء يوقظ
 * المستخدم. هنا نحفظ نفس الإعدادات في مكان أصلي (native) يقرأه
 * AlarmManager + الخدمة الأمامية + مستقبل الإقلاع، فيعمل المنبه
 * حتى لو:
 *   - أُغلق التطبيق من التطبيقات الأخيرة
 *   - أُعيد تشغيل الهاتف (BootReceiver)
 *   - تغيّر الوقت/المنطقة الزمنية
 *   - ماتت عملية الـ WebView بالكامل
 */
public final class AlarmStore {

    public static final String PREFS_NAME = "hatsally_alarm_engine";

    /** مدة بلا نهاية */
    public static final int FOREVER = -1;
    /** ثابت توافق؛ المصدر الوحيد هو config/alarm-engine.json → AlarmConstants. */
    public static final int DEFAULT_GRACE_MINUTES = AlarmConstants.DEFAULT_GRACE_MINUTES;

    private static final String K_ARMED = "armed";
    private static final String K_TIME = "time";
    private static final String K_DAYS = "days";
    private static final String K_NAME = "name";
    private static final String K_LANG = "lang";
    private static final String K_START = "startMillis";
    private static final String K_DURATION = "durationDays";
    private static final String K_TONE = "tone";
    private static final String K_CUSTOM_TONE_NAME = "customToneName";
    /** نسخة نغمة المستخدم داخل التطبيق */
    private static final String CUSTOM_TONE_FILE = "custom_alarm_tone";
    private static final String K_LAST_FIRED = "lastFiredKey";
    private static final String K_LAST_MISSED = "lastMissedKey";
    private static final String K_RINGING = "ringing";
    private static final String K_RING_STARTED = "ringStartedAt";
    private static final String K_VERIFICATION_REQUIRED = "verificationRequired";
    private static final String K_SCHEDULED_AT = "scheduledAt";
    private static final String K_SCHEDULE_STATUS = "scheduleStatus";
    private static final String K_VOLUME_SAVED = "originalVolumeSaved";
    private static final String K_ORIGINAL_ALARM_VOLUME = "originalAlarmVolume";
    private static final String K_ORIGINAL_MUSIC_VOLUME = "originalMusicVolume";
    private static final String K_SNOOZE_UNTIL = "snoozeUntil";
    private static final String K_SNOOZE_COUNT = "snoozeCount";
    private static final String K_FIRST_RING = "firstRingAt";
    private static final String K_CAPPED = "ringCapped";
    private static final String K_UPDATE_DOWNLOAD_ID = "updateDownloadId";

    /** مرة واحدة لكل عملية: نقل الإعدادات القديمة إلى تخزين الإقلاع المباشر */
    private static volatile boolean migrated = false;

    private AlarmStore() {}

    /** إعدادات المنبه كما يفهمها المحرك الأصلي */
    public static final class Config {
        public boolean armed = false;
        /** "HH:MM" بصيغة 24 ساعة */
        public String time = "05:00";
        /** أيام الأسبوع 0=الأحد ... 6=السبت (نفس ترتيب JavaScript) */
        public int[] days = new int[] { 0, 1, 2, 3, 4, 5, 6 };
        public String name = "";
        public String lang = "ar";
        /** تاريخ بدء المدة المحدودة (0 = غير محدد) */
        public long startMillis = 0L;
        /** عدد الأيام أو FOREVER */
        public int durationDays = FOREVER;
        /** نغمة المنبه المختارة من الإعدادات: default | bells | classic | warm | urgent | custom */
        public String tone = "default";
        /** آخر يوم بدأ فيه الرنين فعلياً "yyyy-MM-dd" */
        public String lastFiredKey = null;
        /** آخر يوم اعتُبر فائتاً بعد انتهاء المهلة، لمنع catch-up متكرر. */
        public String lastMissedKey = null;
        public int graceMinutes = DEFAULT_GRACE_MINUTES;
    }

    /**
     * تخزين «محمي بالجهاز»: متاح بعد إعادة تشغيل الهاتف وقبل فتح قفله، حتى
     * يرنّ الفجر لو أُعيد التشغيل ليلاً (تحديث نظام مثلاً).
     */
    private static SharedPreferences prefs(Context ctx) {
        Context app = ctx.getApplicationContext();
        Context device = app.createDeviceProtectedStorageContext();
        if (!migrated) {
            UserManager users = (UserManager) app.getSystemService(Context.USER_SERVICE);
            if (users == null || users.isUserUnlocked()) {
                device.moveSharedPreferencesFrom(app, PREFS_NAME);
                migrated = true;
            }
        }
        return device.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static Config load(Context ctx) {
        SharedPreferences p = prefs(ctx);
        Config c = new Config();
        c.armed = p.getBoolean(K_ARMED, false);
        c.time = p.getString(K_TIME, "05:00");
        c.days = parseDays(p.getString(K_DAYS, "0,1,2,3,4,5,6"));
        c.name = p.getString(K_NAME, "");
        c.lang = p.getString(K_LANG, "ar");
        c.startMillis = p.getLong(K_START, 0L);
        c.durationDays = p.getInt(K_DURATION, FOREVER);
        c.tone = normalizeTone(p.getString(K_TONE, "default"));
        c.lastFiredKey = p.getString(K_LAST_FIRED, null);
        c.lastMissedKey = p.getString(K_LAST_MISSED, null);
        c.graceMinutes = DEFAULT_GRACE_MINUTES;
        return c;
    }

    /** حفظ الإعدادات كاملة (التسليح) */
    public static void save(Context ctx, Config c) {
        prefs(ctx)
            .edit()
            .putBoolean(K_ARMED, c.armed)
            .putString(K_TIME, c.time == null ? "05:00" : c.time)
            .putString(K_DAYS, joinDays(c.days))
            .putString(K_NAME, c.name == null ? "" : c.name)
            .putString(K_LANG, c.lang == null ? "ar" : c.lang)
            .putLong(K_START, c.startMillis)
            .putInt(K_DURATION, c.durationDays)
            .putString(K_TONE, normalizeTone(c.tone))
            .putString(K_LAST_FIRED, c.lastFiredKey)
            .putString(K_LAST_MISSED, c.lastMissedKey)
            .commit();
    }

    /** إلغاء التسليح نهائياً (يبقى الاسم والوقت للراحة) */
    public static void disarm(Context ctx) {
        prefs(ctx)
            .edit()
            .putBoolean(K_ARMED, false)
            .putBoolean(K_RINGING, false)
            .putLong(K_RING_STARTED, 0L)
            .putLong(K_SCHEDULED_AT, 0L)
            .putBoolean(K_VERIFICATION_REQUIRED, false)
            .putString(K_SCHEDULE_STATUS, "FAILED")
            .remove(K_LAST_FIRED)
            .remove(K_LAST_MISSED)
            .remove(K_SNOOZE_UNTIL)
            .remove(K_FIRST_RING)
            .remove(K_CAPPED)
            .commit();
    }

    /** مسح كل شيء */
    public static void clear(Context ctx) {
        prefs(ctx).edit().clear().apply();
    }

    public static boolean isArmed(Context ctx) {
        return prefs(ctx).getBoolean(K_ARMED, false);
    }

    /** علّم أن اليوم رنّ (يمنع التكرار في نفس اليوم) */
    public static void markFired(Context ctx, String dayKey) {
        prefs(ctx).edit().putString(K_LAST_FIRED, dayKey).commit();
    }

    public static void markFiredNow(Context ctx) {
        markFired(ctx, dayKey(System.currentTimeMillis()));
    }

    public static void markMissedNow(Context ctx) {
        prefs(ctx).edit().putString(K_LAST_MISSED, dayKey(System.currentTimeMillis())).commit();
    }

    public static void setVerificationRequired(Context ctx, boolean required) {
        prefs(ctx).edit().putBoolean(K_VERIFICATION_REQUIRED, required).commit();
    }

    public static boolean isVerificationRequired(Context ctx) {
        return prefs(ctx).getBoolean(K_VERIFICATION_REQUIRED, false);
    }

    /** حفظ الصوت مرة واحدة في تخزين دائم حتى يمكن استعادته بعد قتل العملية. */
    public static synchronized void saveOriginalVolumes(Context ctx, int alarm, int music) {
        SharedPreferences p = prefs(ctx);
        if (p.getBoolean(K_VOLUME_SAVED, false)) return;
        p.edit()
            .putInt(K_ORIGINAL_ALARM_VOLUME, alarm)
            .putInt(K_ORIGINAL_MUSIC_VOLUME, music)
            .putBoolean(K_VOLUME_SAVED, true)
            .commit();
    }

    public static boolean hasOriginalVolumes(Context ctx) {
        return prefs(ctx).getBoolean(K_VOLUME_SAVED, false);
    }

    public static int originalAlarmVolume(Context ctx, int fallback) {
        return prefs(ctx).getInt(K_ORIGINAL_ALARM_VOLUME, fallback);
    }

    public static int originalMusicVolume(Context ctx, int fallback) {
        return prefs(ctx).getInt(K_ORIGINAL_MUSIC_VOLUME, fallback);
    }

    public static void clearOriginalVolumes(Context ctx) {
        prefs(ctx).edit()
            .remove(K_ORIGINAL_ALARM_VOLUME)
            .remove(K_ORIGINAL_MUSIC_VOLUME)
            .putBoolean(K_VOLUME_SAVED, false)
            .commit();
    }

    public static void setScheduleStatus(Context ctx, String status) {
        prefs(ctx).edit().putString(K_SCHEDULE_STATUS, status == null ? "FAILED" : status).commit();
    }

    public static String scheduleStatus(Context ctx) {
        return prefs(ctx).getString(K_SCHEDULE_STATUS, "FAILED");
    }

    public static void setRinging(Context ctx, boolean ringing) {
        SharedPreferences.Editor e = prefs(ctx).edit().putBoolean(K_RINGING, ringing);
        if (ringing) {
            long now = System.currentTimeMillis();
            long started = prefs(ctx).getLong(K_RING_STARTED, 0L);
            if (started <= 0L) e.putLong(K_RING_STARTED, now);
            if (prefs(ctx).getLong(K_FIRST_RING, 0L) <= 0L) e.putLong(K_FIRST_RING, now);
        } else {
            e.putLong(K_RING_STARTED, 0L);
        }
        e.commit();
    }

    public static boolean isRinging(Context ctx) {
        return prefs(ctx).getBoolean(K_RINGING, false);
    }

    public static long ringStartedAt(Context ctx) {
        return prefs(ctx).getLong(K_RING_STARTED, 0L);
    }

    /** أول رنين لهذا الموعد (يبقى عبر الغفوة والاستراحات) */
    public static long firstRingAt(Context ctx) {
        return prefs(ctx).getLong(K_FIRST_RING, 0L);
    }

    public static void setSnoozeUntil(Context ctx, long millis) {
        prefs(ctx).edit().putLong(K_SNOOZE_UNTIL, millis).commit();
    }

    public static long snoozeUntil(Context ctx) {
        return prefs(ctx).getLong(K_SNOOZE_UNTIL, 0L);
    }

    /** عدد الغفوات المستعملة في جلسة الرنين الحالية — حد أصلي: غفوة واحدة فقط */
    public static int snoozeCount(Context ctx) {
        return prefs(ctx).getInt(K_SNOOZE_COUNT, 0);
    }

    public static void setSnoozeCount(Context ctx, int count) {
        prefs(ctx).edit().putInt(K_SNOOZE_COUNT, count).commit();
    }

    /** بعد حد الأمان: رنّات قصيرة متكررة بدل الرنين المتواصل */
    public static void setCapped(Context ctx, boolean capped) {
        prefs(ctx).edit().putBoolean(K_CAPPED, capped).commit();
    }

    public static boolean isCapped(Context ctx) {
        return prefs(ctx).getBoolean(K_CAPPED, false);
    }

    /** انتهت جلسة الرنين (تحقّق ناجح أو رنين جديد) */
    public static void clearRingSession(Context ctx) {
        prefs(ctx).edit().remove(K_FIRST_RING).remove(K_CAPPED).remove(K_SNOOZE_UNTIL).commit();
    }

    /** معرّف تنزيل تحديث التطبيق الأحدث عبر DownloadManager (0 = لا شيء) */
    public static void setUpdateDownloadId(Context ctx, long id) {
        prefs(ctx).edit().putLong(K_UPDATE_DOWNLOAD_ID, id).commit();
    }

    public static long updateDownloadId(Context ctx) {
        return prefs(ctx).getLong(K_UPDATE_DOWNLOAD_ID, 0L);
    }

    public static void setScheduledAt(Context ctx, long millis) {
        prefs(ctx).edit().putLong(K_SCHEDULED_AT, millis).apply();
    }

    public static long scheduledAt(Context ctx) {
        return prefs(ctx).getLong(K_SCHEDULED_AT, 0L);
    }

    // ------------------------------------------------------------------
    // أدوات
    // ------------------------------------------------------------------

    /** تطبيع معرّف النغمة القادم من الواجهة (أي قيمة غريبة ← الافتراضية) */
    public static String normalizeTone(String tone) {
        if (tone == null) return "default";
        switch (tone.trim().toLowerCase(java.util.Locale.US)) {
            case "bells":
            case "classic":
            case "warm":
            case "urgent":
            case "custom":
                return tone.trim().toLowerCase(java.util.Locale.US);
            default:
                return "default";
        }
    }

    // ------------------------------------------------------------------
    // نغمة المستخدم من هاتفه 🎵
    // ------------------------------------------------------------------

    /**
     * ملف نغمة المستخدم. نحفظ نسخة كاملة داخل التخزين المحمي بالجهاز لا رابطها،
     * فتعمل بعد حذف الملف الأصلي أو إعادة تشغيل الهاتف، وقبل فتح القفل.
     */
    public static File customToneFile(Context ctx) {
        Context device = ctx.getApplicationContext().createDeviceProtectedStorageContext();
        return new File(device.getNoBackupFilesDir(), CUSTOM_TONE_FILE);
    }

    public static boolean hasCustomTone(Context ctx) {
        File f = customToneFile(ctx);
        return f.isFile() && f.length() > 0L;
    }

    /** اسم النغمة كما يظهر للمستخدم، أو نص فارغ إن لم توجد نغمة */
    public static String customToneName(Context ctx) {
        return hasCustomTone(ctx) ? prefs(ctx).getString(K_CUSTOM_TONE_NAME, "") : "";
    }

    /** النغمة الفعلية: custom بلا ملف ← الافتراضية */
    public static String effectiveTone(Context ctx, String tone) {
        String t = normalizeTone(tone);
        return "custom".equals(t) && !hasCustomTone(ctx) ? "default" : t;
    }

    public static void setTone(Context ctx, String tone) {
        prefs(ctx).edit().putString(K_TONE, normalizeTone(tone)).commit();
    }

    public static void setCustomTone(Context ctx, String name) {
        prefs(ctx).edit()
            .putString(K_CUSTOM_TONE_NAME, name == null ? "" : name)
            .putString(K_TONE, "custom")
            .commit();
    }

    /** يُرجع false إن تعذر حذف الملف */
    public static boolean removeCustomTone(Context ctx) {
        File f = customToneFile(ctx);
        if (f.exists() && !f.delete()) return false;
        SharedPreferences p = prefs(ctx);
        SharedPreferences.Editor e = p.edit().remove(K_CUSTOM_TONE_NAME);
        if ("custom".equals(normalizeTone(p.getString(K_TONE, "default")))) e.putString(K_TONE, "default");
        e.commit();
        return true;
    }

    /** مفتاح اليوم المحلي "yyyy-MM-dd" - مطابق لـ getTodayKey في lib/schedule.ts */
    public static String dayKey(long millis) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(millis);
        int y = c.get(Calendar.YEAR);
        int m = c.get(Calendar.MONTH) + 1;
        int d = c.get(Calendar.DAY_OF_MONTH);
        StringBuilder sb = new StringBuilder(10);
        sb.append(y).append('-');
        if (m < 10) sb.append('0');
        sb.append(m).append('-');
        if (d < 10) sb.append('0');
        sb.append(d);
        return sb.toString();
    }

    public static int[] parseDays(String csv) {
        int[] all = new int[] { 0, 1, 2, 3, 4, 5, 6 };
        if (csv == null) return all;
        if (csv.trim().length() == 0) return new int[0];
        String[] parts = csv.split(",");
        int[] out = new int[parts.length];
        int n = 0;
        for (String part : parts) {
            try {
                int v = Integer.parseInt(part.trim());
                if (v >= 0 && v <= 6) out[n++] = v;
            } catch (NumberFormatException ignored) {
                // تجاهل قيمة فاسدة
            }
        }
        if (n == 0) return new int[0];
        int[] res = new int[n];
        System.arraycopy(out, 0, res, 0, n);
        return res;
    }

    public static String joinDays(int[] days) {
        if (days == null) return "0,1,2,3,4,5,6";
        if (days.length == 0) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < days.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(days[i]);
        }
        return sb.toString();
    }

    public static boolean containsDay(int[] days, int jsDay) {
        if (days == null) return false;
        for (int d : days) {
            if (d == jsDay) return true;
        }
        return false;
    }

    /** تحويل Calendar.DAY_OF_WEEK (1=الأحد) إلى يوم JavaScript (0=الأحد) */
    public static int calendarDayToJs(int calendarDayOfWeek) {
        return calendarDayOfWeek - 1;
    }
}
