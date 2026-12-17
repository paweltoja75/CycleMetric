package com.saz.cyclemetric.widgets;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;

/** Dane widgetów: migawka z aplikacji + cena i Fear & Greed pobierane przez sam widget. */
public final class WidgetData {
    static final String PREFS = "cm_widgets";
    static final String KEY_SNAP = "snapshot";
    static final String KEY_LIVE = "live";
    static final long LIVE_TTL = 10 * 60_000L;

    static final int BG = 0xFF111B2B;
    static final int TEXT = 0xFFF2F5FA;
    static final int TEXT2 = 0xFFA7B2C3;
    static final int UP = 0xFF24C58A;
    static final int DOWN = 0xFFE45D68;
    static final int BLUE = 0xFF318CE7;
    static final int AMBER = 0xFFE5A33B;

    private WidgetData() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject snapshot(Context c) {
        return parse(prefs(c).getString(KEY_SNAP, null));
    }

    static JSONObject live(Context c) {
        return parse(prefs(c).getString(KEY_LIVE, null));
    }

    static void saveSnapshot(Context c, String json) {
        prefs(c).edit().putString(KEY_SNAP, json).apply();
    }

    private static JSONObject parse(String s) {
        if (s == null) return null;
        try {
            return new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    static boolean liveIsStale(Context c) {
        JSONObject l = live(c);
        return l == null || System.currentTimeMillis() - l.optLong("at", 0) > LIVE_TTL;
    }

    private static String get(String url) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(8000);
        con.setReadTimeout(8000);
        con.setRequestProperty("Accept", "application/json");
        try (BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), "UTF-8"))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
            return sb.toString();
        } finally {
            con.disconnect();
        }
    }

    /** Pobiera cenę BTC (24h), świece godzinowe z 7 dni i Fear & Greed. Wywoływać poza wątkiem UI. */
    static void fetchLive(Context c) {
        JSONObject out = live(c);
        if (out == null) out = new JSONObject();
        try {
            JSONObject t = new JSONObject(get("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT"));
            out.put("price", t.getDouble("lastPrice"));
            out.put("chg", t.getDouble("priceChangePercent"));
            JSONArray k = new JSONArray(get("https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=168"));
            JSONArray closes = new JSONArray();
            for (int i = 0; i < k.length(); i++) closes.put(k.getJSONArray(i).getDouble(4));
            out.put("spark", closes);
            out.put("at", System.currentTimeMillis());
        } catch (Exception ignored) {
            // zostaje poprzedni odczyt
        }
        try {
            JSONObject f = new JSONObject(get("https://api.alternative.me/fng/?limit=1"));
            JSONObject d = f.getJSONArray("data").getJSONObject(0);
            out.put("fng", d.getInt("value"));
        } catch (Exception ignored) {
            // bez F&G
        }
        prefs(c).edit().putString(KEY_LIVE, out.toString()).apply();
    }

    /** Odświeża wszystkie widgety aplikacji. */
    static void updateAll(Context c) {
        Class<?>[] all = {PulseWidget.class, CompassWidget.class, DcaWidget.class, MacroWidget.class, MorningWidget.class};
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> cls : all) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, cls));
            if (ids.length == 0) continue;
            Intent i = new Intent(c, cls);
            i.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            i.putExtra(BaseWidget.EXTRA_NO_FETCH, true);
            c.sendBroadcast(i);
        }
    }

    // ------------------------------------------------------------- format

    private static final DecimalFormatSymbols PL = new DecimalFormatSymbols(new Locale("pl", "PL"));

    static String usd(double v) {
        DecimalFormat f = new DecimalFormat(v >= 1000 ? "#,##0" : "#,##0.00", PL);
        return f.format(v).replace(' ', ' ') + " $";
    }

    static String pct(double v, int dec) {
        DecimalFormat f = new DecimalFormat(dec == 0 ? "0" : dec == 1 ? "0.0" : "0.00", PL);
        return (v >= 0 ? "+" : "−") + f.format(Math.abs(v)) + "%";
    }

    static String dec(double v, int dec) {
        DecimalFormat f = new DecimalFormat(dec == 0 ? "0" : dec == 1 ? "0.0" : "0.00", PL);
        return f.format(v);
    }

    static String ago(long at) {
        long m = Math.max(0, (System.currentTimeMillis() - at) / 60_000);
        if (m < 1) return "przed chwilą";
        if (m < 60) return m + " min temu";
        long h = m / 60;
        if (h < 24) return h + " godz. temu";
        return (h / 24) + " dni temu";
    }

    static String fngLabel(int v) {
        if (v < 25) return "Skrajny strach";
        if (v < 45) return "Strach";
        if (v <= 55) return "Neutralnie";
        if (v <= 75) return "Chciwość";
        return "Skrajna chciwość";
    }

    static int riskColor(double r) {
        if (r < 0.3) return UP;
        if (r < 0.55) return BLUE;
        if (r < 0.75) return AMBER;
        return DOWN;
    }
}
