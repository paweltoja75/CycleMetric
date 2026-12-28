package com.saz.cyclemetric.jarvis;

import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Co jest teraz na ekranie. Tylko w pamięci, nigdy w pliku. Zbierane wyłącznie, gdy JARVIS pyta, a aplikacja jest na wierzchu. */
public final class JarvisView {
    private static final long ASKED_MS = 5_000;
    private static final long FRESH_MS = 1_500;
    private static final long FIRST_WAIT_MS = 700;

    interface Watcher { void watch(boolean on); }

    private static String json;
    private static long at;
    private static long askedAt;
    private static boolean front;
    private static boolean shut;
    private static Watcher watcher;

    private JarvisView() {}

    static synchronized void setWatcher(Watcher w) { watcher = w; }

    static synchronized void setFront(boolean on) {
        front = on;
        if (!on) json = null;
    }

    /** true = otwarta jest Kula Śnieżna, kopia zapasowa albo ekran PIN-u. */
    public static synchronized void setShut(boolean on) {
        shut = on;
        json = null;
        JarvisView.class.notifyAll();
    }

    static synchronized boolean isShut() { return shut; }

    /** Czy zbierać dalej. Fałsz także wtedy, gdy ekran jest zamknięty. */
    static synchronized boolean wanted() {
        return front && !shut && askedAt > 0 && SystemClock.elapsedRealtime() - askedAt < ASKED_MS;
    }

    static synchronized void put(String s) {
        if (!wanted()) return;
        json = s;
        at = SystemClock.elapsedRealtime();
        JarvisView.class.notifyAll();
    }

    static synchronized void clear() {
        json = null;
        askedAt = 0;
    }

    /** Odpowiedź dla JARVISA. Pierwsze pytanie czeka chwilę, aż strona zmierzy ekran. */
    static synchronized String answer() {
        if (shut) return "{\"screen\":\"closed\"}";
        if (!front) return "{\"screen\":\"background\"}";
        askedAt = SystemClock.elapsedRealtime();
        if (watcher != null) watcher.watch(true);
        long end = askedAt + FIRST_WAIT_MS;
        while (json == null || SystemClock.elapsedRealtime() - at > FRESH_MS) {
            long left = end - SystemClock.elapsedRealtime();
            if (left <= 0 || shut || !front) break;
            try {
                JarvisView.class.wait(left);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        if (shut) return "{\"screen\":\"closed\"}";
        if (!front) return "{\"screen\":\"background\"}";
        return json != null && SystemClock.elapsedRealtime() - at <= FRESH_MS ? json : "{\"screen\":\"loading\"}";
    }

    /** Strona mierzy względem siebie; tu dochodzi położenie WebView na całym ekranie. */
    static String shift(JSONObject o, int dx, int dy) throws JSONException {
        for (String list : new String[] { "elements", "charts" }) {
            JSONArray a = o.optJSONArray(list);
            for (int i = 0; a != null && i < a.length(); i++) for (String k : new String[] { "box", "plot" }) {
                JSONArray b = a.getJSONObject(i).optJSONArray(k);
                for (int j = 0; b != null && j < 4; j++) b.put(j, (int) Math.round(b.getDouble(j)) + (j % 2 == 0 ? dx : dy));
            }
        }
        JSONObject t = o.optJSONObject("touch");
        if (t != null) t.put("x", (int) Math.round(t.getDouble("x")) + dx).put("y", (int) Math.round(t.getDouble("y")) + dy);
        return o.toString();
    }
}
