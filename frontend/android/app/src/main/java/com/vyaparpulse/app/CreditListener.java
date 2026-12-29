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
import com.vyaparpulse.app.CreditParser.Credit;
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
    public void onNotificationPosted(StatusBarNotification entry) {
        String pkg = entry.getPackageName();
        boolean sms = CreditParser.isSms(pkg);
        String source = CreditParser.appSource(pkg);
        if (!sms && source == null) return;
        if (Build.VERSION.SDK_INT >= 29 && !pkg.equals(entry.getOpPkg())) return;
        if (!entry.getUser().equals(android.os.Process.myUserHandle())) return;
        Notification note = entry.getNotification();
        if ((note.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

        try {
            if (sms && !pkg.equals(Telephony.Sms.getDefaultSmsPackage(this))) return;
            String title = note.extras.getCharSequence(Notification.EXTRA_TITLE, "").toString();
            String body;
            if (sms) {
                source = CreditParser.bankSender(title);
                if (source == null) return;
                body = latestSms(note, source);
                source += " SMS";
            } else {
                body = title + " " + content(note);
                if (RequestWarning.inspect(this, body)) return;
            }
            Credit credit = CreditParser.parse(source, body, entry.getPostTime());
            if (credit == null) return;
            long now = System.currentTimeMillis();
            credits.add(credit, now);
            expiry.postDelayed(() -> credits.prune(System.currentTimeMillis()),
                Math.max(0, credit.time + CreditWindow.TTL - now));
        } catch (RuntimeException malformedNotification) {
            // Notification extras are untrusted. Never log their contents or exception messages.
        }
    }

    private static String content(Notification note) {
        CharSequence text = note.extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (text == null) text = note.extras.getCharSequence(Notification.EXTRA_TEXT, "");
        return text.toString();
    }

    private static String latestSms(Notification note, String bank) {
        MessagingStyle style = MessagingStyle.extractMessagingStyleFromNotification(note);
        if (style == null) return content(note);
        List<MessagingStyle.Message> messages = style.getMessages();
        if (style.isGroupConversation() || messages.isEmpty()) return null;
        MessagingStyle.Message latest = messages.get(messages.size() - 1);
        long age = System.currentTimeMillis() - latest.getTimestamp();
        if (age < 0 || age >= CreditWindow.TTL) return null;
        Person sender = latest.getPerson();
        if (sender == null || sender.getName() == null || latest.getText() == null) return null;
        if (!bank.equals(CreditParser.bankSender(sender.getName().toString()))) return null;
        // A contact display name can look like a bank header. Reject numeric tel: senders.
        String uri = sender.getUri();
        if (uri != null && uri.regionMatches(true, 0, "tel:", 0, 4) &&
            !bank.equals(CreditParser.bankSender(uri.substring(4)))) return null;
        return latest.getText().toString();
    }

    @Override
    public void onListenerDisconnected() {
        expiry.removeCallbacksAndMessages(null);
        credits.clear();
    }
}
