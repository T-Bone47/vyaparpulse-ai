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

    synchronized void add(Credit credit, long now) {
        prune(now);
        if (credit.time <= now - TTL || credit.time > now) return;
        Credit first = latest.get(credit.reference);
        if (first == null) {
            latest.put(credit.reference, credit);
        } else if (first.paise != credit.paise) {
            // Ambiguous references stay ineligible. Reposts never refresh the first timestamp.
            latest.put(first.reference, new Credit(first.reference, 0, first.time, first.source));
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
