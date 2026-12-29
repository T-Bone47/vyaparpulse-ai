package com.vyaparpulse.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat.MessagingStyle;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import java.util.List;

public final class CreditListener extends NotificationListenerService {
    static final CreditWindow credits = new CreditWindow();
    private final Handler expiry = new Handler(Looper.getMainLooper());

    static boolean enabled(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            return context.getSystemService(NotificationManager.class)
                .isNotificationListenerAccessGranted(new ComponentName(context, CreditListener.class));
        }
        return NotificationManagerCompat.getEnabledListenerPackages(context)
            .contains(context.getPackageName());
    }

    @Override
    public void onListenerConnected() {
        // Restore only still-visible recent alerts. Never replay outgoing warnings.
        try {
            StatusBarNotification[] active = getActiveNotifications();
            if (active != null) for (StatusBarNotification entry : active) inspect(entry, true);
        } catch (RuntimeException unavailable) {
            credits.clear();
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification entry) {
        inspect(entry, false);
    }

    private void inspect(StatusBarNotification entry, boolean restored) {
        try {
            String pkg = entry.getPackageName();
            boolean sms = CreditParser.isSms(pkg);
            if (!sms && CreditParser.appSource(pkg) == null) return;
            if (Build.VERSION.SDK_INT >= 29 && !pkg.equals(entry.getOpPkg())) return;
            if (!entry.getUser().equals(android.os.Process.myUserHandle())) return;
            if (sms && !pkg.equals(Telephony.Sms.getDefaultSmsPackage(this))) return;
            long posted = entry.getPostTime();
            long now = System.currentTimeMillis();
            if (posted <= now - CreditWindow.TTL || posted > now) return;
            if (extract(entry.getNotification(), pkg, posted, now, restored ? null : this)) {
                expiry.postDelayed(() -> credits.prune(System.currentTimeMillis()),
                    posted + CreditWindow.TTL - now);
            }
        } catch (RuntimeException malformedNotification) {
            // Never log untrusted notification data or exception messages.
        }
    }

    static boolean extract(Notification note, String pkg, long posted, long now, Context warnings) {
        if ((note.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || note.extras == null) return false;
        String source = CreditParser.appSource(pkg);
        boolean sms = CreditParser.isSms(pkg);
        if (!sms && source == null) return false;
        String title = note.extras.getCharSequence(Notification.EXTRA_TITLE, "").toString();
        if (sms) {
            if (CreditParser.bankSender(title) == null) return false;
            MessagingStyle style = MessagingStyle.extractMessagingStyleFromNotification(note);
            if (style == null || style.isGroupConversation()) return false;
            List<MessagingStyle.Message> messages = style.getMessages();
            if (messages.isEmpty()) return false;
            MessagingStyle.Message latest = messages.get(messages.size() - 1);
            Person author = latest.getPerson();
            if (author == null || author.getName() == null || latest.getText() == null
                || latest.getTimestamp() > now) return false;
            source = CreditParser.smsOrigin(title, author.getName().toString(), author.getUri());
            if (source == null) return false;
            return credits.observe(source, latest.getText().toString(),
                Math.min(posted, latest.getTimestamp()), now);
        }
        CharSequence text = note.extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (text == null) text = note.extras.getCharSequence(Notification.EXTRA_TEXT, "");
        String body = title + " " + text;
        if (warnings != null && RequestWarning.inspect(warnings, body)) return false;
        return credits.observe(source, body, posted, now);
    }

    @Override
    public void onListenerDisconnected() {
        expiry.removeCallbacksAndMessages(null);
        credits.clear();
    }
}
