package local.jilian.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

/** One replaceable, local reminder. No boot service, network or exact-alarm access. */
public final class RestReminder extends BroadcastReceiver {
  private static final String CHANNEL = "rest";
  private static final String DEADLINE = "endsAt";
  private static final int ID = 614;
  private static AlarmManager.OnAlarmListener listener;
  static boolean foreground;

  private static SharedPreferences preferences(Context context) {
    return context.getSharedPreferences("rest-reminder", Context.MODE_PRIVATE);
  }

  static boolean permissionMissing(Context context) {
    return Build.VERSION.SDK_INT >= 33 &&
      context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
      PackageManager.PERMISSION_GRANTED;
  }

  private static PendingIntent alarm(Context context, long deadline) {
    return PendingIntent.getBroadcast(context, ID,
      new Intent(context, RestReminder.class).putExtra(DEADLINE, deadline),
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static void cancel(Context context) {
    AlarmManager alarms = context.getSystemService(AlarmManager.class);
    if (listener != null) alarms.cancel(listener);
    listener = null;
    alarms.cancel(alarm(context, 0));
    preferences(context).edit().remove(DEADLINE).apply();
    context.getSystemService(NotificationManager.class).cancel(ID);
  }

  static boolean schedule(Context owner, long deadline) {
    Context context = owner.getApplicationContext();
    if (deadline <= System.currentTimeMillis()) return true;
    NotificationManager notifications = context.getSystemService(NotificationManager.class);
    if (permissionMissing(context) || !notifications.areNotificationsEnabled()) return false;
    notifications.createNotificationChannel(new NotificationChannel(
      CHANNEL, "组间休息", NotificationManager.IMPORTANCE_DEFAULT));
    if (notifications.getNotificationChannel(CHANNEL).getImportance() ==
        NotificationManager.IMPORTANCE_NONE) return false;
    preferences(context).edit().putLong(DEADLINE, deadline).apply();
    AlarmManager alarms = context.getSystemService(AlarmManager.class);
    // The listener is precise while the process lives. Keep a wakeup fallback
    // for idle mode or process death. Both deliveries consume the same deadline.
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, alarm(context, deadline));
    listener = () -> deliver(context, deadline);
    try {
      alarms.setExact(AlarmManager.RTC_WAKEUP, deadline, CHANNEL, listener,
        new Handler(Looper.getMainLooper()));
    } catch (SecurityException unavailable) {
      listener = null;
    }
    return true;
  }

  @Override public void onReceive(Context context, Intent intent) {
    deliver(context, intent.getLongExtra(DEADLINE, 0));
  }

  private static void deliver(Context context, long deadline) {
    long now = System.currentTimeMillis();
    if (deadline <= 0 || now < deadline ||
        preferences(context).getLong(DEADLINE, 0) != deadline) return;
    cancel(context);
    // No stale pings after a long sleep. The page handles foreground feedback.
    if (foreground || now - deadline > 120_000 || permissionMissing(context)) return;
    PendingIntent open = PendingIntent.getActivity(context, ID,
      new Intent(context, MainActivity.class).addFlags(
        Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
      PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification notification = new Notification.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_brand)
      .setContentTitle("组间休息结束")
      .setContentText("轻触返回日跻")
      .setCategory(Notification.CATEGORY_REMINDER)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setTimeoutAfter(120_000)
      .setContentIntent(open)
      .setAutoCancel(true)
      .build();
    try {
      context.getSystemService(NotificationManager.class).notify(ID, notification);
    } catch (SecurityException ignored) {
      // The user can revoke notifications while an alarm is pending.
    }
  }
}
