package com.hatsally.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * مستقبِل الإقلاع وتغيّر الوقت 🔄
 * ------------------------------------------------------------------
 * أندرويد يلغي كل المنبهات المجدولة عند إعادة تشغيل الهاتف أو تغيير
 * الوقت/المنطقة الزمنية، وهذا هو السبب الأشهر لـ«المنبه لم يرنّ».
 * هنا نعيد بناء الجدولة فوراً ونُعيد تشغيل الحارس (الإشعار المثبت).
 *
 * يستقبل أيضاً إشعار تغيّر إذن «المنبهات الدقيقة» (أندرويد 12+)
 * فيعيد الجدولة بدقة كاملة لحظة سماح المستخدم.
 */
public class BootReceiver extends BroadcastReceiver {

    public static final String TAG = "HatSallyBoot";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) return;
        Log.i(TAG, "onReceive: " + action);
        AlarmReceiver.holdWakeLock(context, 20000L);
        try {
            AlarmStore.Config cfg = AlarmStore.load(context);
            if (!cfg.armed) {
                Log.i(TAG, "nothing to restore - alarm is not armed");
                return;
            }

            long now = System.currentTimeMillis();
            long snooze = AlarmStore.snoozeUntil(context);
            long due = AlarmScheduler.dueRingMillis(cfg, now);
            if (snooze > now) {
                // غفوة قطعتها إعادة التشغيل: أعد جدولتها
                AlarmScheduler.scheduleSnooze(context, snooze);
                AlarmScheduler.startGuardService(context, AlarmGuardService.ACTION_GUARD);
            } else if (snooze > 0L && now - snooze <= cfg.graceMinutes * 60000L) {
                AlarmScheduler.startGuardService(context, AlarmGuardService.ACTION_RING_SNOOZED);
            } else if (due > 0L) {
                // فات الموعد ضمن المهلة (إعادة تشغيل/تغيير وقت) → اللحاق فوراً
                Log.i(TAG, "catch-up ring after " + action);
                // الخدمة وحدها تثبت lastFired بعد نجاح بدء الصوت.
                AlarmScheduler.startGuardService(context, AlarmGuardService.ACTION_RING);
            } else {
                AlarmScheduler.startGuardService(context, AlarmGuardService.ACTION_GUARD);
            }

            long next = AlarmScheduler.scheduleNext(context);
            Log.i(TAG, "restored after " + action + " - next ring " + AlarmScheduler.describeNext(next));
        } catch (Throwable t) {
            Log.e(TAG, "restore failed", t);
        }
    }
}
