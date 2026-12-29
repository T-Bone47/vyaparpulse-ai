package com.vyaparpulse.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Locale;
import java.util.regex.Pattern;

/** Never put the incoming notification, amount, identity or payment URI in a warning. */
final class RequestWarning {
    static final String ACTION = "com.vigil.merchant.REVIEW_REQUEST";
    static final String CHANNEL = "payment_requests";
    static final int ID = 19301;
    private static final Pattern CLOSED = Pattern.compile(
        "\\b(received|credited|paid|debited|declined|expired|cancelled|canceled|accepted|rejected|completed|successful|approved|failed|you requested|you have requested)\\b");
    private static final Pattern REQUEST = Pattern.compile(
        "\\b(?:collect|payment|money|upi) request\\b|\\brequested (?:money|payment|₹|rs|inr)|"
        + "\\brequests? (?:you to pay|money|₹)|\\bapprove (?:the |this )?(?:upi )?(?:mandate|request|payment)\\b");

    static boolean isRequest(String body) {
        if (body == null || body.length() > 4096) return false;
        String text = body.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        return REQUEST.matcher(text).find() && !CLOSED.matcher(text).find();
    }

    static boolean enabled(Context ctx) {
        return ctx.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE).getBoolean("enabled", false);
    }

    static void setEnabled(Context ctx, boolean enabled) {
        ctx.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE).edit().putBoolean("enabled", enabled).apply();
        if (!enabled) ctx.getSystemService(NotificationManager.class).cancel(ID);
    }

    static boolean allowed(Context ctx) {
        if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < 26) return true;
        NotificationChannel channel = ctx.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL);
        return channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static boolean inspect(Context ctx, String body) {
        if (!isRequest(body)) return false;
        post(ctx);
        return true;
    }

    private static void post(Context ctx) {
        if (!enabled(ctx) || !allowed(ctx)) return;
        if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = ctx.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Payment request warnings",
                NotificationManager.IMPORTANCE_HIGH));
        }
        PendingIntent open = PendingIntent.getActivity(ctx, 0, new Intent(ctx, MainActivity.class)
            .setAction(ACTION), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String warning = "Approving can send money out. Decline if you expected to receive money.";
        manager.notify(ID, new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.vigil_mark)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentTitle("Pause before approving a payment request")
            .setContentText(warning)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(warning))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setTimeoutAfter(900000L)
            .setContentIntent(open).setAutoCancel(true).build());
    }
}
