package com.saz.cyclemetric.jarvis;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * To, co aplikacja odkłada dla JARVISA: zgody, migawka i serie wykresów. Kuli Śnieżnej tu nie ma.
 * Id serii nigdy nie jest nazwą pliku: spis łączy id z plikiem o kolejnym numerze.
 */
@SuppressLint("ApplySharedPref") // zgoda i kasowanie mają być zapisane, zanim odpowiemy
public final class JarvisStore {
    static final int MAX_JSON = 64 * 1024;
    static final int MAX_SERIES = 500;
    private static final Pattern ID = Pattern.compile("[a-z0-9_]{2,60}");
    private static JarvisStore one;

    private final SharedPreferences prefs;
    private final SharedPreferences list;
    private final File dir;

    public static synchronized JarvisStore of(Context c) {
        if (one == null) one = new JarvisStore(c.getApplicationContext());
        return one;
    }

    private JarvisStore(Context c) {
        prefs = c.getSharedPreferences("cm_jarvis", Context.MODE_PRIVATE);
        list = c.getSharedPreferences("cm_jarvis_series", Context.MODE_PRIVATE);
        dir = new File(c.getNoBackupFilesDir(), "jarvis_series");
    }

    public synchronized boolean read() { return prefs.getBoolean("read", false); }
    public synchronized boolean show() { return prefs.getBoolean("show", false); }

    public synchronized void setShow(boolean on) { prefs.edit().putBoolean("show", on).commit(); }

    /** Wyłączenie od razu kasuje migawkę i wszystkie serie. */
    public synchronized void setRead(boolean on) {
        SharedPreferences.Editor e = prefs.edit().putBoolean("read", on);
        if (!on) e.remove("snapshot");
        e.commit();
        if (!on) wipeSeries();
    }

    private void wipeSeries() {
        list.edit().clear().commit();
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) //noinspection ResultOfMethodCallIgnored
            f.delete();
    }

    public synchronized void putSnapshot(String json) throws JSONException {
        if (!read()) return;
        check(json);
        prefs.edit().putString("snapshot", json).apply();
    }

    synchronized String snapshot() { return prefs.getString("snapshot", null); }

    public synchronized void putSeries(String id, String json) throws JSONException, IOException {
        if (!read()) return;
        if (id == null || !ID.matcher(id).matches()) throw new IllegalArgumentException("zła nazwa serii");
        if (json == null || json.isEmpty()) { drop(id); return; }
        JSONObject o = check(json);
        if (!id.equals(o.optString("id"))) throw new IllegalArgumentException("id w serii się nie zgadza");
        JSONArray pts = o.getJSONArray("points");
        if (pts.length() == 0 || pts.length() > 400) throw new IllegalArgumentException("zła liczba punktów");
        JSONObject meta = entry(id);
        if (meta == null) {
            if (list.getAll().size() > MAX_SERIES) throw new IllegalArgumentException("za dużo serii");
            int n = list.getInt("#", 0) + 1;
            list.edit().putInt("#", n).apply();
            meta = new JSONObject().put("file", "s" + n + ".json");
        }
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("brak folderu serii");
        AtomicFile f = new AtomicFile(new File(dir, meta.getString("file")));
        FileOutputStream out = f.startWrite();
        try {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            f.finishWrite(out);
        } catch (IOException e) {
            f.failWrite(out);
            throw e;
        }
        for (String k : new String[] { "name", "unit", "updated" }) meta.put(k, o.optString(k));
        meta.put("from", pts.getJSONArray(0).getString(0)).put("to", pts.getJSONArray(pts.length() - 1).getString(0));
        list.edit().putString(id, meta.toString()).apply();
    }

    /** Usuwa serie, których nowa wersja aplikacji już nie zna. */
    public synchronized void keepSeries(Set<String> ids) {
        for (String k : new HashSet<>(list.getAll().keySet())) if (!k.equals("#") && !ids.contains(k)) drop(k);
    }

    private void drop(String id) {
        JSONObject m = entry(id);
        if (m != null) new AtomicFile(new File(dir, m.optString("file"))).delete();
        list.edit().remove(id).apply();
    }

    private JSONObject entry(String id) {
        try {
            String s = list.getString(id, null);
            return s == null ? null : new JSONObject(s);
        } catch (JSONException | ClassCastException e) {
            return null;
        }
    }

    /** Spis serii: id, nazwa, jednostka, czas danych, od i do kiedy. Bez nazw plików. */
    synchronized String charts(String now) throws JSONException {
        JSONArray a = new JSONArray();
        Iterator<String> ids = new java.util.TreeSet<>(list.getAll().keySet()).iterator();
        while (ids.hasNext()) {
            String id = ids.next();
            JSONObject m = id.equals("#") ? null : entry(id);
            if (m == null) continue;
            a.put(new JSONObject().put("id", id).put("name", m.optString("name")).put("unit", m.optString("unit"))
                .put("updated", m.optString("updated")).put("from", m.optString("from")).put("to", m.optString("to")));
        }
        return new JSONObject().put("schema", 1).put("app", "CycleMetric").put("updated", now).put("charts", a).toString();
    }

    /** Jedna seria albo null, gdy id nie ma na spisie. */
    synchronized String chart(String id) {
        if (id == null || !ID.matcher(id).matches()) return null;
        JSONObject m = entry(id);
        if (m == null) return null;
        try {
            return new String(new AtomicFile(new File(dir, m.getString("file"))).readFully(), StandardCharsets.UTF_8);
        } catch (IOException | JSONException e) {
            return null;
        }
    }

    private static JSONObject check(String json) throws JSONException {
        if (json == null || json.getBytes(StandardCharsets.UTF_8).length > MAX_JSON) throw new IllegalArgumentException("za duże dane");
        JSONObject o = new JSONObject(json);
        if (o.optInt("schema") != 1 || !"CycleMetric".equals(o.optString("app"))) throw new IllegalArgumentException("zły format");
        return o;
    }
}
