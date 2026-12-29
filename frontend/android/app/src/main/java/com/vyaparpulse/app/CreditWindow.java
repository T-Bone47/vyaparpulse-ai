package com.vyaparpulse.app;

import com.vyaparpulse.app.CreditParser.Credit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Shared by the Android service and the bridge in one process. No notification data on disk. */
final class CreditWindow {
    static final long TTL = 15 * 60 * 1000L;
    private final Map<String, Credit> latest = new LinkedHashMap<>();

    synchronized boolean observe(String source, String body, long posted, long now) {
        if (source == null || posted <= now - TTL || posted > now) return false;
        String revoked = CreditParser.revokedReference(body);
        if (revoked != null) {
            add(new Credit(revoked, 0, posted, source), now);
            return true;
        }
        Credit credit = CreditParser.parse(source, body, posted);
        if (credit == null) return false;
        add(credit, now);
        return true;
    }

    synchronized void add(Credit credit, long now) {
        prune(now);
        if (credit.time <= now - TTL || credit.time > now) return;
        Credit first = latest.get(credit.reference);
        if (first == null) {
            latest.put(credit.reference, credit);
        } else if (credit.paise == 0 || (first.paise != 0 && first.paise != credit.paise)) {
            // A reversal or conflict blocks the reference for its own full window.
            // Reposting a positive alert cannot undo a veto or extend a match.
            latest.put(first.reference, new Credit(first.reference, 0,
                Math.max(first.time, credit.time), first.source));
        }
    }

    synchronized List<Credit> snapshot(long now) {
        prune(now);
        List<Credit> result = new ArrayList<>();
        for (Credit credit : latest.values()) if (credit.paise > 0) result.add(credit);
        return result;
    }

    synchronized void prune(long now) {
        latest.values().removeIf(c -> c.time <= now - TTL || c.time > now);
    }

    synchronized void clear() {
        latest.clear();
    }
}
